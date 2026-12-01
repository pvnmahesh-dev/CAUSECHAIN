import { OAuth2Client } from 'google-auth-library';
import { UserRole, Prisma } from '../../lib/prisma';
import prisma from '../../config/database';
import { config } from '../../config/env';
import { logger } from '../../utils/logger';
import {
  generatePkcePair,
  generateOAuthState,
  hashOAuthState,
  generateOAuthNonce,
  encryptCodeVerifier,
  decryptCodeVerifier,
  validateFrontendRedirect,
  verifyOAuthLinkBindingToken,
} from '../../utils/oauthCrypto.util';
import {
  OAuthStateMismatchError,
  OAuthExpiredTransactionError,
  OAuthReplayedTransactionError,
  OAuthInvalidTokenError,
  OAuthUnverifiedEmailError,
  OAuthAccountLinkRequiredError,
  OAuthIdentityConflictError,
  OAuthUnlinkSafeguardError,
  OAuthConfigurationError,
  OAuthReauthenticationRequiredError,
} from '../../errors/oauth.errors';
import { UserInactiveError, NotFoundError, AuthenticationRequiredError } from '../../errors/auth.errors';

export interface GoogleIdTokenPayload {
  sub: string;
  email: string;
  email_verified: boolean;
  name?: string;
  picture?: string;
  iss: string;
  aud: string;
  exp: number;
  nonce?: string;
}

export interface IGoogleTokenVerifier {
  exchangeCode(
    code: string,
    codeVerifier: string,
    redirectUri: string
  ): Promise<{ idToken: string; accessToken?: string }>;
  verifyIdToken(idToken: string, expectedNonce: string): Promise<GoogleIdTokenPayload>;
}

/**
 * Standard Production Google Token Verifier using official google-auth-library.
 */
export class ProductionGoogleTokenVerifier implements IGoogleTokenVerifier {
  private clientId: string;
  private clientSecret: string;

  constructor(clientId = config.oauth.googleClientId, clientSecret = config.oauth.googleClientSecret) {
    this.clientId = clientId;
    this.clientSecret = clientSecret;
  }

  async exchangeCode(
    code: string,
    codeVerifier: string,
    redirectUri: string
  ): Promise<{ idToken: string; accessToken?: string }> {
    if (!this.clientId || !this.clientSecret) {
      throw new OAuthConfigurationError('GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be configured.');
    }

    const client = new OAuth2Client({
      clientId: this.clientId,
      clientSecret: this.clientSecret,
      redirectUri,
    });

    const { tokens } = await client.getToken({
      code,
      codeVerifier,
    });

    if (!tokens.id_token) {
      throw new OAuthInvalidTokenError('Google token response did not include an ID token.');
    }

    return {
      idToken: tokens.id_token,
      accessToken: tokens.access_token || undefined,
    };
  }

  async verifyIdToken(idToken: string, expectedNonce: string): Promise<GoogleIdTokenPayload> {
    if (!this.clientId) {
      throw new OAuthConfigurationError('GOOGLE_CLIENT_ID must be configured.');
    }

    const client = new OAuth2Client({ clientId: this.clientId });

    const ticket = await client.verifyIdToken({
      idToken,
      audience: this.clientId,
    });

    const payload = ticket.getPayload();
    if (!payload) {
      throw new OAuthInvalidTokenError('ID token payload could not be decoded.');
    }

    // Issuer validation
    const validIssuers = ['accounts.google.com', 'https://accounts.google.com'];
    if (!validIssuers.includes(payload.iss)) {
      throw new OAuthInvalidTokenError(`Untrusted ID token issuer: ${payload.iss}`);
    }

    // Expiration validation
    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.exp < nowSec) {
      throw new OAuthInvalidTokenError('Google ID token has expired.');
    }

    // Nonce validation - FAIL CLOSED
    if (!expectedNonce || typeof expectedNonce !== 'string' || expectedNonce.trim() === '') {
      throw new OAuthInvalidTokenError('Missing expected transaction nonce for validation.');
    }
    if (!payload.nonce || typeof payload.nonce !== 'string' || payload.nonce.trim() === '') {
      throw new OAuthInvalidTokenError('ID token missing mandatory nonce claim.');
    }
    if (payload.nonce !== expectedNonce) {
      throw new OAuthInvalidTokenError('ID token nonce does not match transaction nonce.');
    }

    // Email verification
    if (!payload.email_verified) {
      throw new OAuthUnverifiedEmailError('Google account email is unverified.');
    }

    if (!payload.email || !payload.sub) {
      throw new OAuthInvalidTokenError('ID token missing mandatory email or sub claims.');
    }

    return {
      sub: payload.sub,
      email: payload.email,
      email_verified: payload.email_verified,
      name: payload.name,
      picture: payload.picture,
      iss: payload.iss,
      aud: payload.aud,
      exp: payload.exp,
      nonce: payload.nonce,
    };
  }
}

export interface InitiateAuthOptions {
  targetUserId?: string | null;
  appRedirectUrl?: string | null;
}

export interface HandleCallbackOptions {
  code: string;
  state: string;
  currentUserId?: string | null;
  currentUserAuthTime?: number | null;
  linkBindingToken?: string | null;
}

export interface OAuthResult {
  user: {
    id: string;
    email: string;
    name: string;
    role: UserRole;
    isActive: boolean;
  };
  isNewLink: boolean;
  appRedirectUrl: string;
}

export class GoogleOAuthService {
  private tokenVerifier: IGoogleTokenVerifier;

  constructor(tokenVerifier?: IGoogleTokenVerifier) {
    this.tokenVerifier = tokenVerifier || new ProductionGoogleTokenVerifier();
  }

  /**
   * Sets custom token verifier for testing/mocking without live network requests.
   */
  public setTokenVerifier(verifier: IGoogleTokenVerifier): void {
    this.tokenVerifier = verifier;
  }

  /**
   * Generates authorization URL, PKCE pair, state, nonce, and creates
   * a short-lived PostgreSQL transaction.
   */
  async generateAuthUrl(options: InitiateAuthOptions = {}): Promise<{ authUrl: string; state: string }> {
    if (
      process.env.NODE_ENV === 'production' &&
      (!config.oauth.googleClientId || !config.oauth.googleClientSecret)
    ) {
      throw new OAuthConfigurationError(
        'GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be configured in production.'
      );
    }

    const clientId = config.oauth.googleClientId || 'mock-google-client-id';
    const redirectUri = config.oauth.googleRedirectUri;

    // 1. Generate cryptographic primitives
    const pkce = generatePkcePair();
    const state = generateOAuthState();
    const stateHash = hashOAuthState(state);
    const nonce = generateOAuthNonce();

    // 2. Encrypt PKCE code verifier at rest
    const codeVerifierEncrypted = encryptCodeVerifier(pkce.codeVerifier, config.oauth.transactionSecret);

    // 3. Validate frontend destination redirect
    const appRedirectUrl = validateFrontendRedirect(
      options.appRedirectUrl,
      config.oauth.allowedFrontendOrigins
    );

    // 4. Persist OAuth transaction in PostgreSQL (10-minute expiration)
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

    await prisma.oAuthTransaction.create({
      data: {
        stateHash,
        nonce,
        codeVerifierEncrypted,
        provider: 'GOOGLE',
        targetUserId: options.targetUserId || null,
        redirectUri,
        appRedirectUrl,
        consumed: false,
        expiresAt,
      },
    });

    // 5. Build Google authorization URL
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      nonce,
      code_challenge: pkce.codeChallenge,
      code_challenge_method: pkce.codeChallengeMethod,
      access_type: 'offline',
      prompt: 'select_account',
    });

    const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;

    return { authUrl, state };
  }

  /**
   * Processes Google OAuth callback atomically:
   * - Validates state and retrieves transaction from PostgreSQL.
   * - Marks transaction as consumed (single-use compare-and-set).
   * - Decrypts PKCE verifier and exchanges code with Google.
   * - Verifies ID token signature, issuer, audience, nonce, and email_verified.
   * - Resolves Google subject (`sub`) against `FederatedIdentity`.
   * - Handles account linking or login/registration without auto-linking collisions.
   */
  async handleCallback({
    code,
    state,
    currentUserId,
    currentUserAuthTime,
    linkBindingToken,
  }: HandleCallbackOptions): Promise<OAuthResult> {
    if (!code || typeof code !== 'string' || code.trim() === '') {
      throw new OAuthInvalidTokenError('Missing authorization code.');
    }
    if (!state || typeof state !== 'string' || state.trim() === '') {
      throw new OAuthStateMismatchError('Missing state parameter.');
    }

    const stateHash = hashOAuthState(state.trim());

    // 1. Atomic Compare-And-Set (CAS) Consume in PostgreSQL via Single-Statement Row Lock
    const updatedRows = await prisma.$queryRaw<
      Array<{
        id: string;
        state_hash: string;
        nonce: string;
        code_verifier_encrypted: string;
        provider: string;
        target_user_id: string | null;
        redirect_uri: string;
        app_redirect_url: string | null;
        consumed: boolean;
        expires_at: Date;
        created_at: Date;
        updated_at: Date;
      }>
    >`
      UPDATE oauth_transactions
      SET consumed = true,
          updated_at = NOW()
      WHERE state_hash = ${stateHash}
        AND consumed = false
      RETURNING id, state_hash, nonce, code_verifier_encrypted, provider, target_user_id, redirect_uri, app_redirect_url, consumed, expires_at, created_at, updated_at;
    `;

    let tx;
    if (updatedRows.length === 1) {
      const row = updatedRows[0];
      if (row.expires_at < new Date()) {
        throw new OAuthExpiredTransactionError('OAuth transaction has expired.');
      }
      if (row.provider !== 'GOOGLE') {
        throw new OAuthStateMismatchError('Provider mismatch for transaction.');
      }
      tx = {
        id: row.id,
        stateHash: row.state_hash,
        nonce: row.nonce,
        codeVerifierEncrypted: row.code_verifier_encrypted,
        provider: row.provider,
        targetUserId: row.target_user_id,
        redirectUri: row.redirect_uri,
        appRedirectUrl: row.app_redirect_url,
        consumed: true,
        expiresAt: row.expires_at,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    } else {
      // CAS failed: Determine root cause
      const existing = await prisma.oAuthTransaction.findUnique({
        where: { stateHash },
      });

      if (!existing) {
        throw new OAuthStateMismatchError('OAuth transaction not found or state mismatched.');
      }
      if (existing.consumed) {
        throw new OAuthReplayedTransactionError('OAuth transaction has already been consumed.');
      }
      if (existing.expiresAt < new Date()) {
        throw new OAuthExpiredTransactionError('OAuth transaction has expired.');
      }
      throw new OAuthStateMismatchError('OAuth transaction invalid.');
    }

    // 2. For account-linking transactions, validate browser binding cookie and/or bearer session BEFORE token exchange
    let effectiveUserId = currentUserId || null;
    let effectiveUserAuthTime = currentUserAuthTime ?? null;

    if (tx.targetUserId) {
      if (linkBindingToken) {
        const binding = verifyOAuthLinkBindingToken(
          linkBindingToken,
          state.trim(),
          config.oauth.transactionSecret
        );
        if (effectiveUserId && effectiveUserId !== binding.uid) {
          throw new OAuthIdentityConflictError(
            'Active session user conflicts with OAuth account-linking binding. Linking aborted.'
          );
        }
        effectiveUserId = effectiveUserId || binding.uid;
        // Use the most conservative (oldest) authTime when both sources exist
        effectiveUserAuthTime =
          typeof effectiveUserAuthTime === 'number'
            ? Math.min(effectiveUserAuthTime, binding.authTime)
            : binding.authTime;
      }

      if (!effectiveUserId) {
        throw new AuthenticationRequiredError(
          'Active authenticated session is required to complete identity linking.'
        );
      }
      if (effectiveUserId !== tx.targetUserId) {
        throw new OAuthIdentityConflictError(
          'Transaction was initiated by a different user. Account linking aborted.'
        );
      }

      const MAX_REAUTH_AGE_SECONDS = 300;
      const nowPreSec = Math.floor(Date.now() / 1000);
      if (
        typeof effectiveUserAuthTime !== 'number' ||
        Number.isNaN(effectiveUserAuthTime) ||
        effectiveUserAuthTime > nowPreSec + 60 ||
        nowPreSec - effectiveUserAuthTime > MAX_REAUTH_AGE_SECONDS
      ) {
        throw new OAuthReauthenticationRequiredError(
          'Recent reauthentication is required to complete identity linking. Please log in again.'
        );
      }
    }

    // 3. Decrypt PKCE code verifier
    const codeVerifier = decryptCodeVerifier(tx.codeVerifierEncrypted, config.oauth.transactionSecret);

    // 4. Exchange authorization code for tokens
    const { idToken } = await this.tokenVerifier.exchangeCode(code.trim(), codeVerifier, tx.redirectUri);

    // 5. Verify ID Token signature, claims, and nonce (Fail-Closed)
    if (!tx.nonce || typeof tx.nonce !== 'string' || tx.nonce.trim() === '') {
      throw new OAuthInvalidTokenError('OAuth transaction is missing mandatory nonce.');
    }
    const payload = await this.tokenVerifier.verifyIdToken(idToken, tx.nonce);

    const normalizedEmail = payload.email.trim().toLowerCase();
    const providerSubject = payload.sub;

    // 6. Branch: Account Linking vs Login / Registration
    if (tx.targetUserId) {
      // FLOW B: Account Linking
      // 1. Mandatory authenticated session: An identity-linking callback MUST require an active session
      if (!effectiveUserId) {
        throw new AuthenticationRequiredError(
          'Active authenticated session is required to complete identity linking.'
        );
      }

      // 2. Bound user verification: The session user must strictly match the targetUserId bound to the transaction
      if (effectiveUserId !== tx.targetUserId) {
        throw new OAuthIdentityConflictError(
          'Transaction was initiated by a different user. Account linking aborted.'
        );
      }

      // 3. Freshness window verification on callback execution
      const MAX_REAUTH_AGE_SECONDS = 300;
      const nowSec = Math.floor(Date.now() / 1000);
      if (
        typeof effectiveUserAuthTime !== 'number' ||
        Number.isNaN(effectiveUserAuthTime) ||
        effectiveUserAuthTime > nowSec + 60 ||
        nowSec - effectiveUserAuthTime > MAX_REAUTH_AGE_SECONDS
      ) {
        throw new OAuthReauthenticationRequiredError(
          'Recent reauthentication is required to complete identity linking. Please log in again.'
        );
      }

      const user = await prisma.user.findUnique({
        where: { id: tx.targetUserId },
      });

      if (!user) {
        throw new NotFoundError('Target user for account linking was not found.');
      }
      if (!user.isActive) {
        throw new UserInactiveError('User account is deactivated.');
      }

      // Check if this Google identity is already linked to ANY user
      const existingIdentity = await prisma.federatedIdentity.findUnique({
        where: {
          provider_providerSubject: {
            provider: 'GOOGLE',
            providerSubject,
          },
        },
      });

      if (existingIdentity) {
        if (existingIdentity.userId !== tx.targetUserId) {
          throw new OAuthIdentityConflictError(
            'This Google account is already linked to another CAUSECHAIN user.'
          );
        }
        // Already linked to this exact user: idempotent refresh
        await prisma.federatedIdentity.update({
          where: { id: existingIdentity.id },
          data: { lastAuthenticatedAt: new Date() },
        });

        return {
          user: {
            id: user.id,
            email: user.email,
            name: user.name,
            role: user.role,
            isActive: user.isActive,
          },
          isNewLink: false,
          appRedirectUrl: tx.appRedirectUrl || '/settings',
        };
      }

      // Create new linked identity
      try {
        await prisma.federatedIdentity.create({
          data: {
            userId: user.id,
            provider: 'GOOGLE',
            providerSubject,
            providerEmail: normalizedEmail,
            emailVerified: payload.email_verified,
            lastAuthenticatedAt: new Date(),
          },
        });
      } catch (err: any) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
          throw new OAuthIdentityConflictError(
            'This Google account is already linked to another CAUSECHAIN user.'
          );
        }
        throw err;
      }

      logger.info('Successfully linked Google identity to user', {
        userId: user.id,
        provider: 'GOOGLE',
      });

      return {
        user: {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          isActive: user.isActive,
        },
        isNewLink: true,
        appRedirectUrl: tx.appRedirectUrl || '/settings',
      };
    } else {
      // FLOW A: Google Login or Registration
      // Check existing federated identity by provider + subject
      const existingIdentity = await prisma.federatedIdentity.findUnique({
        where: {
          provider_providerSubject: {
            provider: 'GOOGLE',
            providerSubject,
          },
        },
        include: { user: true },
      });

      if (existingIdentity) {
        const user = existingIdentity.user;
        if (!user.isActive) {
          throw new UserInactiveError('User account is deactivated.');
        }

        // Update last authentication timestamp
        await prisma.federatedIdentity.update({
          where: { id: existingIdentity.id },
          data: { lastAuthenticatedAt: new Date() },
        });

        return {
          user: {
            id: user.id,
            email: user.email,
            name: user.name,
            role: user.role,
            isActive: user.isActive,
          },
          isNewLink: false,
          appRedirectUrl: tx.appRedirectUrl || '/dashboard',
        };
      }

      // No federated identity exists. Check if an account with this email already exists
      const existingUser = await prisma.user.findUnique({
        where: { email: normalizedEmail },
      });

      if (existingUser) {
        // SECURITY INVARIANT: Do not silently auto-link by email!
        // Require explicit authentication via existing method and link in Settings.
        logger.warn('OAuth authentication rejected: unlinked account with matching email', {
          email: normalizedEmail,
          userId: existingUser.id,
          provider: 'GOOGLE',
        });
        throw new OAuthAccountLinkRequiredError();
      }

      // First-time Registration via Google
      const newUser = await prisma.user.create({
        data: {
          email: normalizedEmail,
          name: payload.name?.trim() || 'Google Architect',
          passwordHash: null,
          avatarUrl: payload.picture || null,
          role: UserRole.ARCHITECT,
          isActive: true,
          federatedIdentities: {
            create: {
              provider: 'GOOGLE',
              providerSubject,
              providerEmail: normalizedEmail,
              emailVerified: payload.email_verified,
              lastAuthenticatedAt: new Date(),
            },
          },
        },
      });

      logger.info('Registered new user via Google identity federation', {
        userId: newUser.id,
        provider: 'GOOGLE',
      });

      return {
        user: {
          id: newUser.id,
          email: newUser.email,
          name: newUser.name,
          role: newUser.role,
          isActive: newUser.isActive,
        },
        isNewLink: true,
        appRedirectUrl: tx.appRedirectUrl || '/dashboard',
      };
    }
  }

  /**
   * Returns all linked identities for an authenticated user.
   */
  async getIdentities(userId: string) {
    const identities = await prisma.federatedIdentity.findMany({
      where: { userId },
      select: {
        id: true,
        provider: true,
        providerEmail: true,
        emailVerified: true,
        createdAt: true,
        lastAuthenticatedAt: true,
      },
      orderBy: { createdAt: 'asc' },
    });

    return identities;
  }

  /**
   * Unlinks an identity, strictly enforcing the unlinking safeguard:
   * A user must never be allowed to unlink their only usable authentication method.
   */
  async unlinkIdentity(userId: string, identityId: string): Promise<void> {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        federatedIdentities: true,
      },
    });

    if (!user) {
      throw new NotFoundError('User not found.');
    }

    const identityToUnlink = user.federatedIdentities.find((i) => i.id === identityId);
    if (!identityToUnlink) {
      throw new NotFoundError('Identity not found or does not belong to user.');
    }

    // SAFEGUARD: Does the user have a password OR other federated identities?
    const hasPassword = Boolean(user.passwordHash && user.passwordHash.trim() !== '');
    const otherIdentitiesCount = user.federatedIdentities.filter((i) => i.id !== identityId).length;

    if (!hasPassword && otherIdentitiesCount === 0) {
      throw new OAuthUnlinkSafeguardError();
    }

    // Safe to unlink
    await prisma.federatedIdentity.delete({
      where: { id: identityId },
    });

    logger.info('Unlinked federated identity', {
      userId,
      identityId,
      provider: identityToUnlink.provider,
    });
  }
}

export const googleOAuthService = new GoogleOAuthService();
