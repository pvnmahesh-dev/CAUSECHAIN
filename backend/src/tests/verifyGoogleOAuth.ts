import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });
process.env.NODE_ENV = 'test';

import crypto from 'crypto';
import http from 'http';
import { AddressInfo } from 'net';
import prisma from '../config/database';
import { connectMongo, disconnectMongo } from '../config/mongo';
import { config } from '../config/env';
import {
  generatePkcePair,
  generateOAuthState,
  hashOAuthState,
  generateOAuthNonce,
  encryptCodeVerifier,
  decryptCodeVerifier,
  validateFrontendRedirect,
  createOAuthLinkBindingToken,
  verifyOAuthLinkBindingToken,
} from '../utils/oauthCrypto.util';
import {
  googleOAuthService,
  IGoogleTokenVerifier,
  GoogleIdTokenPayload,
} from '../services/auth/googleOAuth.service';
import {
  OAuthStateMismatchError,
  OAuthExpiredTransactionError,
  OAuthReplayedTransactionError,
  OAuthInvalidTokenError,
  OAuthUnverifiedEmailError,
  OAuthAccountLinkRequiredError,
  OAuthIdentityConflictError,
  OAuthUnlinkSafeguardError,
  OAuthReauthenticationRequiredError,
} from '../errors/oauth.errors';
import { authController } from '../controllers/auth.controller';
import { AuthenticationRequiredError } from '../errors/auth.errors';
import { createApp } from '../server';
import { signAccessToken } from '../utils/jwt';
import { hashPassword } from '../utils/password';
import { redactSensitiveData } from '../utils/logger';
import { refreshTokenRepository } from '../repositories/refreshToken.repository';
import { generateRefreshTokenPair } from '../utils/refreshToken.util';

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function assert(condition: boolean, testName: string, detail?: string): void {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`  [PASS] ${testName}${detail ? ` (${detail})` : ''}`);
  } else {
    failedTests++;
    console.error(`  [FAIL] ${testName}${detail ? ` (${detail})` : ''}`);
  }
}

/**
 * Deterministic Mock Google Token Verifier for comprehensive automated testing
 * without requiring live Google Cloud network connectivity or live credentials.
 */
class MockGoogleTokenVerifier implements IGoogleTokenVerifier {
  public mockPayloads = new Map<string, Partial<GoogleIdTokenPayload>>();
  public exchangeFailures = new Set<string>();

  public setMockToken(code: string, payload: Partial<GoogleIdTokenPayload>): void {
    this.mockPayloads.set(code, payload);
  }

  async exchangeCode(
    code: string,
    _codeVerifier: string,
    _redirectUri: string
  ): Promise<{ idToken: string; accessToken?: string }> {
    if (this.exchangeFailures.has(code)) {
      throw new OAuthInvalidTokenError('Mock code exchange failed.');
    }
    return {
      idToken: `mock-id-token-for-${code}`,
      accessToken: `ya29.mock-access-token-${code}`,
    };
  }

  async verifyIdToken(idToken: string, expectedNonce: string): Promise<GoogleIdTokenPayload> {
    const code = idToken.replace('mock-id-token-for-', '');
    const override = this.mockPayloads.get(code) || {};

    const payload: GoogleIdTokenPayload = {
      sub: override.sub || 'google-sub-default-1001',
      email: override.email || 'architect@causechain.org',
      email_verified: override.email_verified !== undefined ? override.email_verified : true,
      name: override.name || 'Test Google Architect',
      picture: override.picture || 'https://lh3.googleusercontent.com/photo.jpg',
      iss: override.iss || 'https://accounts.google.com',
      aud: override.aud || (config.oauth.googleClientId || 'test-google-client-id'),
      exp: override.exp || Math.floor(Date.now() / 1000) + 3600,
      nonce: override.nonce !== undefined ? override.nonce : expectedNonce,
    };

    // 1. Signature / Integrity mock check
    if (override.sub === 'INVALID_SIGNATURE') {
      throw new OAuthInvalidTokenError('Google ID token signature invalid.');
    }

    // 2. Issuer check
    const validIssuers = ['accounts.google.com', 'https://accounts.google.com'];
    if (!validIssuers.includes(payload.iss)) {
      throw new OAuthInvalidTokenError(`Untrusted ID token issuer: ${payload.iss}`);
    }

    // 3. Audience check
    const expectedAud = config.oauth.googleClientId || 'test-google-client-id';
    if (payload.aud !== expectedAud) {
      throw new OAuthInvalidTokenError(`Audience mismatch. Expected: ${expectedAud}, got: ${payload.aud}`);
    }

    // 4. Expiration check
    if (payload.exp < Math.floor(Date.now() / 1000)) {
      throw new OAuthInvalidTokenError('Google ID token has expired.');
    }

    // 5. Nonce check - FAIL CLOSED
    if (!expectedNonce || typeof expectedNonce !== 'string' || expectedNonce.trim() === '') {
      throw new OAuthInvalidTokenError('Missing expected transaction nonce for validation.');
    }
    if (!payload.nonce || typeof payload.nonce !== 'string' || payload.nonce.trim() === '') {
      throw new OAuthInvalidTokenError('ID token missing mandatory nonce claim.');
    }
    if (payload.nonce !== expectedNonce) {
      throw new OAuthInvalidTokenError('ID token nonce does not match transaction nonce.');
    }

    // 6. Email verification check
    if (!payload.email_verified) {
      throw new OAuthUnverifiedEmailError('Google account email is unverified.');
    }

    return payload;
  }
}

export async function runGoogleOAuthVerificationSuite(): Promise<boolean> {
  console.log('\n====================================================================');
  console.log('  CAUSECHAIN PHASE 5.3.6 — GOOGLE OAUTH 2.0 & IDENTITY FEDERATION  ');
  console.log('====================================================================\n');

  await connectMongo();
  const mockVerifier = new MockGoogleTokenVerifier();
  googleOAuthService.setTokenVerifier(mockVerifier);

  const testSecret = 'test-oauth-transaction-encryption-secret-key-32-chars!';

  // Clean slate for test-isolated users and transactions
  const testEmailPrefix = `oauth_test_${Date.now()}`;

  try {
    // =========================================================================
    // SECTION 1: PKCE & CRYPTOGRAPHIC INVARIANTS
    // =========================================================================
    console.log('--- Section 1: PKCE & Cryptographic Invariants ---');

    const pkce1 = generatePkcePair();
    const pkce2 = generatePkcePair();

    assert(
      pkce1.codeVerifier.length >= 43 && pkce1.codeVerifier.length <= 128,
      'PKCE code_verifier length is strictly compliant with RFC 7636 (43-128 chars)',
      `Actual: ${pkce1.codeVerifier.length} chars`
    );

    assert(
      pkce1.codeChallengeMethod === 'S256',
      'PKCE code_challenge_method is S256'
    );

    // Verify S256 calculation
    const expectedChallenge = crypto
      .createHash('sha256')
      .update(pkce1.codeVerifier, 'utf8')
      .digest('base64url');
    assert(
      pkce1.codeChallenge === expectedChallenge,
      'PKCE code_challenge precisely matches SHA-256 base64url of code_verifier'
    );

    assert(
      pkce1.codeVerifier !== pkce2.codeVerifier,
      'PKCE pair generation exhibits high entropy (successive verifiers are distinct)'
    );

    const state1 = generateOAuthState();
    const state2 = generateOAuthState();
    assert(
      state1.length === 64 && state1 !== state2,
      'CSPRNG generates 256-bit hex state tokens with unique entropy'
    );

    const stateHash1 = hashOAuthState(state1);
    const stateHash2 = hashOAuthState(state1);
    assert(
      stateHash1 === stateHash2 && stateHash1.length === 64,
      'hashOAuthState is deterministic SHA-256 hex digest for fast DB indexing'
    );

    const nonce1 = generateOAuthNonce();
    const nonce2 = generateOAuthNonce();
    assert(
      nonce1.length === 64 && nonce1 !== nonce2,
      'CSPRNG generates 256-bit hex nonce tokens with unique entropy'
    );

    // =========================================================================
    // SECTION 2: PKCE ENCRYPTION AT REST IN POSTGRESQL
    // =========================================================================
    console.log('\n--- Section 2: PKCE Verifier AES-256-GCM Encryption at Rest ---');

    const rawVerifier = pkce1.codeVerifier;
    const encryptedVerifier = encryptCodeVerifier(rawVerifier, testSecret);

    assert(
      !encryptedVerifier.includes(rawVerifier),
      'Encrypted PKCE verifier does not leak plaintext verifier'
    );

    const decryptedVerifier = decryptCodeVerifier(encryptedVerifier, testSecret);
    assert(
      decryptedVerifier === rawVerifier,
      'AES-256-GCM decrypts PKCE code_verifier accurately'
    );

    // OAuth Account-Linking Binding Token Cryptographic Tests
    const linkBindState = generateOAuthState();
    const linkBindStateHash = hashOAuthState(linkBindState);
    const nowBindSec = Math.floor(Date.now() / 1000);
    const bindingToken = createOAuthLinkBindingToken(
      {
        uid: 'user-bind-123',
        authTime: nowBindSec,
        txStateHash: linkBindStateHash,
        exp: nowBindSec + 300,
      },
      testSecret
    );
    const verifiedBinding = verifyOAuthLinkBindingToken(bindingToken, linkBindState, testSecret, nowBindSec);
    assert(
      verifiedBinding.uid === 'user-bind-123' && verifiedBinding.txStateHash === linkBindStateHash,
      'OAuth link binding token verifies UID and state hash cleanly via AES-256-GCM'
    );

    let expiredBindingRejected = false;
    try {
      verifyOAuthLinkBindingToken(bindingToken, linkBindState, testSecret, nowBindSec + 301);
    } catch (err: any) {
      expiredBindingRejected = err instanceof OAuthExpiredTransactionError;
    }
    assert(expiredBindingRejected, 'Expired OAuth link binding token is rejected fail-closed');

    let stateSwapBindingRejected = false;
    try {
      verifyOAuthLinkBindingToken(bindingToken, generateOAuthState(), testSecret, nowBindSec);
    } catch (err: any) {
      stateSwapBindingRejected = err instanceof OAuthStateMismatchError;
    }
    assert(stateSwapBindingRejected, 'Mismatched OAuth state on link binding token is rejected fail-closed');

    let tamperedBindingRejected = false;
    try {
      verifyOAuthLinkBindingToken(`${bindingToken.slice(0, -4)}ffff`, linkBindState, testSecret, nowBindSec);
    } catch (err: any) {
      tamperedBindingRejected = err instanceof OAuthStateMismatchError;
    }
    assert(tamperedBindingRejected, 'Tampered OAuth link binding token fails AES-256-GCM authentication tag');
    assert(
      decryptedVerifier === rawVerifier,
      'AES-256-GCM decryption cleanly round-trips original PKCE code_verifier'
    );

    // Tampering Detection
    const parts = encryptedVerifier.split(':');
    const tamperedParts = `${parts[0]}:${parts[1]}:${parts[2].slice(0, -2)}ff`;
    let tamperDetected = false;
    try {
      decryptCodeVerifier(tamperedParts, testSecret);
    } catch {
      tamperDetected = true;
    }
    assert(
      tamperDetected,
      'AES-256-GCM authentication tag verifies integrity; tampered ciphertext fails closed'
    );

    // Wrong Key Detection
    let wrongKeyDetected = false;
    try {
      decryptCodeVerifier(encryptedVerifier, 'different-secret-key-32-chars-long-here!!');
    } catch {
      wrongKeyDetected = true;
    }
    assert(
      wrongKeyDetected,
      'Decryption with incorrect secret key fails authentication tag validation'
    );

    // =========================================================================
    // SECTION 3: OPEN REDIRECT DEFENSE & URL SANITIZATION
    // =========================================================================
    console.log('\n--- Section 3: Open-Redirect Defense & Destination Allowlisting ---');

    assert(
      validateFrontendRedirect('/dashboard') === '/dashboard',
      'Relative path /dashboard is accepted'
    );

    assert(
      validateFrontendRedirect('/settings?tab=identities') === '/settings?tab=identities',
      'Relative path with query string is preserved'
    );

    assert(
      validateFrontendRedirect('//evil.attacker.com/steal') === '/dashboard',
      'Protocol-relative URL (//evil.com) is rejected and defaulted to /dashboard'
    );

    assert(
      validateFrontendRedirect('/\\evil.attacker.com') === '/dashboard',
      'Backslash evasion (/\\evil.com) is rejected and defaulted to /dashboard'
    );

    assert(
      validateFrontendRedirect('https://causechain.org/projects/adr-1') === '/projects/adr-1',
      'Approved frontend origin URL is accepted and normalized to application path'
    );

    assert(
      validateFrontendRedirect('https://malicious-phishing.com/steal') === '/dashboard',
      'Unapproved third-party origin is rejected and defaulted to /dashboard'
    );

    assert(
      validateFrontendRedirect(null) === '/dashboard',
      'Null or omitted destination safely defaults to /dashboard'
    );

    // =========================================================================
    // SECTION 4: POSTGRESQL OAUTH TRANSACTION LIFECYCLE & ATOMICITY
    // =========================================================================
    console.log('\n--- Section 4: PostgreSQL OAuth Transaction Lifecycle & Atomicity ---');

    const authInit = await googleOAuthService.generateAuthUrl({
      appRedirectUrl: '/dashboard',
    });

    assert(
      authInit.authUrl.includes('https://accounts.google.com/o/oauth2/v2/auth'),
      'generateAuthUrl targets official Google authorization endpoint'
    );
    assert(
      authInit.authUrl.includes('response_type=code'),
      'generateAuthUrl specifies response_type=code'
    );
    assert(
      authInit.authUrl.includes('scope=openid+email+profile') ||
      authInit.authUrl.includes('scope=openid%20email%20profile'),
      'generateAuthUrl requests minimum scopes: openid email profile'
    );
    assert(
      authInit.authUrl.includes('code_challenge_method=S256'),
      'generateAuthUrl enforces code_challenge_method=S256'
    );

    const initHash = hashOAuthState(authInit.state);
    const txInDb = await prisma.oAuthTransaction.findUnique({
      where: { stateHash: initHash },
    });

    assert(
      txInDb !== null && txInDb.consumed === false,
      'OAuthTransaction record is persisted in PostgreSQL with consumed=false'
    );
    assert(
      txInDb!.provider === 'GOOGLE',
      'OAuthTransaction records provider as GOOGLE'
    );
    assert(
      txInDb!.expiresAt.getTime() > Date.now(),
      'OAuthTransaction sets future expiration timestamp'
    );

    // Expired Transaction Test
    const expiredState = generateOAuthState();
    await prisma.oAuthTransaction.create({
      data: {
        stateHash: hashOAuthState(expiredState),
        nonce: generateOAuthNonce(),
        codeVerifierEncrypted: encryptCodeVerifier('verifier-exp', config.oauth.transactionSecret),
        provider: 'GOOGLE',
        redirectUri: config.oauth.googleRedirectUri,
        consumed: false,
        expiresAt: new Date(Date.now() - 5000), // 5s in past
      },
    });

    let expiredThrown = false;
    try {
      await googleOAuthService.handleCallback({
        code: 'any-code',
        state: expiredState,
      });
    } catch (err: any) {
      expiredThrown = err instanceof OAuthExpiredTransactionError;
    }
    assert(
      expiredThrown,
      'Expired OAuth transaction is strictly rejected fail-closed with OAuthExpiredTransactionError'
    );

    // State Mismatch Test
    let mismatchThrown = false;
    try {
      await googleOAuthService.handleCallback({
        code: 'any-code',
        state: 'non-existent-state-token-value-1234567890',
      });
    } catch (err: any) {
      mismatchThrown = err instanceof OAuthStateMismatchError;
    }
    assert(
      mismatchThrown,
      'Unrecognized or forged state token is rejected with OAuthStateMismatchError'
    );

    // Concurrent CAS Race Condition Test: Two simultaneous callback calls with identical state
    const raceInit = await googleOAuthService.generateAuthUrl();
    mockVerifier.setMockToken('race_code_cas', {
      email: `${testEmailPrefix}_race_cas@causechain.network`,
      sub: `google_sub_race_cas_${Date.now()}`,
      email_verified: true,
    });

    const [raceRes1, raceRes2] = await Promise.allSettled([
      googleOAuthService.handleCallback({ code: 'race_code_cas', state: raceInit.state }),
      googleOAuthService.handleCallback({ code: 'race_code_cas', state: raceInit.state }),
    ]);

    const raceSucceeded = [raceRes1, raceRes2].filter((r) => r.status === 'fulfilled');
    const raceReplayed = [raceRes1, raceRes2].filter(
      (r) => r.status === 'rejected' && (r as PromiseRejectedResult).reason instanceof OAuthReplayedTransactionError
    );

    assert(
      raceSucceeded.length === 1 && raceReplayed.length === 1,
      'CAS Race Condition: Concurrent callback requests mutually exclude; exactly one consumes transaction'
    );

    // =========================================================================
    // SECTION 5: GOOGLE LOGIN & NEW USER REGISTRATION FLOW
    // =========================================================================
    console.log('\n--- Section 5: Google Login & New User Registration Flow ---');

    const regEmail = `${testEmailPrefix}_reg@causechain.network`;
    const regSub = `google_sub_${Date.now()}_01`;
    mockVerifier.setMockToken('reg_code_1', {
      email: regEmail,
      sub: regSub,
      name: 'Dr. Evelyn Reed',
      email_verified: true,
    });

    const regInit = await googleOAuthService.generateAuthUrl({
      appRedirectUrl: '/dashboard',
    });

    const regResult = await googleOAuthService.handleCallback({
      code: 'reg_code_1',
      state: regInit.state,
    });

    assert(
      regResult.isNewLink === true,
      'First-time Google authentication marks isNewLink = true'
    );
    assert(
      regResult.user.email === regEmail,
      'Created user account matches Google verified email'
    );

    const createdUser = await prisma.user.findUnique({
      where: { email: regEmail },
      include: { federatedIdentities: true },
    });

    assert(
      createdUser !== null && createdUser.passwordHash === null,
      'New user registered via Google has null passwordHash (zero dummy password)'
    );
    assert(
      createdUser!.federatedIdentities.length === 1 &&
      createdUser!.federatedIdentities[0].providerSubject === regSub,
      'FederatedIdentity record linked to user with matching Google subject'
    );

    // Replay Prevention on Same Transaction
    let replayThrown = false;
    try {
      await googleOAuthService.handleCallback({
        code: 'reg_code_1',
        state: regInit.state,
      });
    } catch (err: any) {
      replayThrown = err instanceof OAuthReplayedTransactionError;
    }
    assert(
      replayThrown,
      'Replay of already consumed transaction is blocked with OAuthReplayedTransactionError'
    );

    // Login with Existing Federated Identity
    mockVerifier.setMockToken('login_code_1', {
      email: regEmail,
      sub: regSub,
      name: 'Dr. Evelyn Reed',
      email_verified: true,
    });

    const loginInit = await googleOAuthService.generateAuthUrl({
      appRedirectUrl: '/dashboard',
    });

    const loginResult = await googleOAuthService.handleCallback({
      code: 'login_code_1',
      state: loginInit.state,
    });

    assert(
      loginResult.isNewLink === false,
      'Existing federated identity login marks isNewLink = false'
    );
    assert(
      loginResult.user.id === createdUser!.id,
      'Existing federated identity authenticates the exact existing user'
    );

    // =========================================================================
    // SECTION 6: EXISTING ACCOUNT COLLISION & ANTI-AUTO-LINK DEFENSE
    // =========================================================================
    console.log('\n--- Section 6: Existing Account Collision & Anti-Auto-Link Defense ---');

    // Create an existing user with an Argon2id password
    const existingPasswordEmail = `${testEmailPrefix}_pwd@causechain.network`;
    const passwordUser = await prisma.user.create({
      data: {
        email: existingPasswordEmail,
        name: 'Local Architect',
        passwordHash: await hashPassword('HyperSecurePassword2026!'),
        role: 'ARCHITECT',
        isActive: true,
      },
    });

    // Attempt to log in via Google with the matching email without a linked identity
    const collisionSub = `google_sub_collision_${Date.now()}`;
    mockVerifier.setMockToken('collision_code_1', {
      email: existingPasswordEmail,
      sub: collisionSub,
      email_verified: true,
    });

    const collisionInit = await googleOAuthService.generateAuthUrl();

    let collisionBlocked = false;
    let collisionStatusCode = 0;
    let collisionErrorCode = '';
    let collisionMessage = '';
    try {
      await googleOAuthService.handleCallback({
        code: 'collision_code_1',
        state: collisionInit.state,
      });
    } catch (err: any) {
      collisionBlocked = err instanceof OAuthAccountLinkRequiredError;
      collisionStatusCode = err.statusCode;
      collisionErrorCode = err.code;
      collisionMessage = err.message;
    }

    assert(
      collisionBlocked && collisionStatusCode === 401 && collisionErrorCode === 'OAUTH_AUTH_FAILED',
      'Anti-Auto-Link: Google sign-in with email of existing password user rejected with 401 OAUTH_AUTH_FAILED'
    );
    assert(
      !collisionMessage.toLowerCase().includes('already exists') &&
      !collisionMessage.toLowerCase().includes('password') &&
      !collisionMessage.toLowerCase().includes('local account'),
      'Anti-Enumeration: Public OAuth error message does not disclose account presence or credential type'
    );

    // Verify user remains unlinked
    const unlinkedCheck = await prisma.federatedIdentity.findUnique({
      where: {
        provider_providerSubject: {
          provider: 'GOOGLE',
          providerSubject: collisionSub,
        },
      },
    });
    assert(
      unlinkedCheck === null,
      'PostgreSQL state remains untouched; no silent account ownership takeover'
    );

    // =========================================================================
    // SECTION 7: AUTHENTICATED ACCOUNT LINKING FLOW
    // =========================================================================
    console.log('\n--- Section 7: Authenticated Account Linking Flow ---');

    // Legitimate account linking: User explicitly links Google from Settings
    const linkInit = await googleOAuthService.generateAuthUrl({
      targetUserId: passwordUser.id,
      appRedirectUrl: '/settings',
    });

    mockVerifier.setMockToken('link_code_1', {
      email: existingPasswordEmail,
      sub: collisionSub,
      email_verified: true,
    });

    const linkResult = await googleOAuthService.handleCallback({
      code: 'link_code_1',
      state: linkInit.state,
      currentUserId: passwordUser.id,
      currentUserAuthTime: Math.floor(Date.now() / 1000),
    });

    assert(
      linkResult.isNewLink === true && linkResult.user.id === passwordUser.id,
      'Explicit account linking binds Google identity to targetUserId successfully'
    );

    const linkedIdentity = await prisma.federatedIdentity.findUnique({
      where: {
        provider_providerSubject: {
          provider: 'GOOGLE',
          providerSubject: collisionSub,
        },
      },
    });
    assert(
      linkedIdentity !== null && linkedIdentity.userId === passwordUser.id,
      'FederatedIdentity record linked to passwordUser in PostgreSQL'
    );

    // Attempt to link the SAME Google identity to a DIFFERENT user (Collision)
    const otherUser = await prisma.user.create({
      data: {
        email: `${testEmailPrefix}_other@causechain.network`,
        name: 'Other Architect',
        passwordHash: await hashPassword('OtherSecurePassword2026!'),
        role: 'ARCHITECT',
        isActive: true,
      },
    });

    const otherLinkInit = await googleOAuthService.generateAuthUrl({
      targetUserId: otherUser.id,
    });

    mockVerifier.setMockToken('cross_link_code', {
      email: existingPasswordEmail,
      sub: collisionSub, // Same sub!
      email_verified: true,
    });

    let crossLinkBlocked = false;
    try {
      await googleOAuthService.handleCallback({
        code: 'cross_link_code',
        state: otherLinkInit.state,
        currentUserId: otherUser.id,
        currentUserAuthTime: Math.floor(Date.now() / 1000),
      });
    } catch (err: any) {
      crossLinkBlocked = err instanceof OAuthIdentityConflictError;
    }
    assert(
      crossLinkBlocked,
      'Account linking collision: Linking already-linked Google identity to another user rejected with OAuthIdentityConflictError'
    );

    // 7b. Reauthentication freshness verification
    const nowSec = Math.floor(Date.now() / 1000);
    let freshLinkAllowed = false;
    let freshLinkUrl = '';
    const mockFreshReq: any = {
      user: {
        id: passwordUser.id,
        email: passwordUser.email,
        name: passwordUser.name,
        globalRole: 'ARCHITECT',
        authTime: nowSec, // Fresh: 0s old
      },
      body: { redirect: '/settings' },
      query: {},
    };
    const mockFreshRes: any = {
      statusCode: 200,
      status(code: number) { this.statusCode = code; return this; },
      json(data: any) { freshLinkUrl = data.authUrl; return this; },
    };
    await authController.initiateGoogleLink(mockFreshReq, mockFreshRes, () => { });
    freshLinkAllowed = mockFreshRes.statusCode === 200 && typeof freshLinkUrl === 'string' && freshLinkUrl.includes('accounts.google.com');
    assert(freshLinkAllowed, 'Freshly reauthenticated user can initiate identity linking');

    // 7c. Stale session rejected (authTime > 300s old)
    let staleLinkRejected = false;
    const mockStaleReq: any = {
      user: {
        id: passwordUser.id,
        email: passwordUser.email,
        name: passwordUser.name,
        globalRole: 'ARCHITECT',
        authTime: nowSec - 600, // Stale: 10m old (> 5m threshold)
      },
      body: {},
      query: {},
    };
    const mockStaleRes: any = { status() { return this; }, json() { return this; } };
    await authController.initiateGoogleLink(mockStaleReq, mockStaleRes, (err: any) => {
      staleLinkRejected = err instanceof OAuthReauthenticationRequiredError && err.statusCode === 403;
    });
    assert(staleLinkRejected, 'Stale session (> 300s) cannot initiate linking and is rejected with REAUTHENTICATION_REQUIRED (403)');

    // 7d. Missing authTime fails closed
    let missingAuthTimeRejected = false;
    const mockMissingAuthTimeReq: any = {
      user: {
        id: passwordUser.id,
        email: passwordUser.email,
        name: passwordUser.name,
        globalRole: 'ARCHITECT',
        authTime: undefined, // Missing authTime
      },
      body: {},
      query: {},
    };
    await authController.initiateGoogleLink(mockMissingAuthTimeReq, mockStaleRes, (err: any) => {
      missingAuthTimeRejected = err instanceof OAuthReauthenticationRequiredError && err.statusCode === 403;
    });
    assert(missingAuthTimeRejected, 'Missing auth_time fails closed and is rejected with REAUTHENTICATION_REQUIRED (403)');

    // 7e. Future authTime beyond 60s clock skew fails closed
    let futureAuthTimeRejected = false;
    const mockFutureAuthTimeReq: any = {
      user: {
        id: passwordUser.id,
        email: passwordUser.email,
        name: passwordUser.name,
        globalRole: 'ARCHITECT',
        authTime: nowSec + 120, // 2 minutes in future
      },
      body: {},
      query: {},
    };
    await authController.initiateGoogleLink(mockFutureAuthTimeReq, mockStaleRes, (err: any) => {
      futureAuthTimeRejected = err instanceof OAuthReauthenticationRequiredError && err.statusCode === 403;
    });
    assert(futureAuthTimeRejected, 'Future auth_time beyond 60s clock skew fails closed with REAUTHENTICATION_REQUIRED (403)');

    // 7f. Session refresh preserves root auth_time and fails 300s freshness window
    const rootLoginTime = new Date(Date.now() - 600 * 1000); // 10 minutes ago
    const { tokenHash: rootHash } = generateRefreshTokenPair();
    await refreshTokenRepository.create({
      tokenHash: rootHash,
      userId: passwordUser.id,
      createdAt: rootLoginTime,
    });
    const rotationResult = await refreshTokenRepository.rotateTokenAtomic(rootHash, {
      now: new Date(),
    });
    assert(
      rotationResult.status === 'ROTATED' &&
      typeof rotationResult.authTime === 'number' &&
      rotationResult.authTime === Math.floor(rootLoginTime.getTime() / 1000),
      'Token refresh preserves original root session creation time in authTime'
    );

    const refreshedAccessToken = signAccessToken({
      sub: passwordUser.id,
      email: passwordUser.email,
      name: passwordUser.name,
      globalRole: 'ARCHITECT',
      auth_time: rotationResult.authTime,
    });
    const decodedRefreshed = require('../utils/jwt').verifyAccessToken(refreshedAccessToken);
    assert(
      decodedRefreshed.iat >= nowSec && decodedRefreshed.auth_time === Math.floor(rootLoginTime.getTime() / 1000),
      'Refreshed access token carries fresh iat but preserves immutable root auth_time'
    );

    let refreshedStaleRejected = false;
    const mockRefreshedReq: any = {
      user: {
        id: passwordUser.id,
        email: passwordUser.email,
        name: passwordUser.name,
        globalRole: 'ARCHITECT',
        authTime: decodedRefreshed.auth_time,
      },
      body: {},
      query: {},
    };
    await authController.initiateGoogleLink(mockRefreshedReq, mockStaleRes, (err: any) => {
      refreshedStaleRejected = err instanceof OAuthReauthenticationRequiredError && err.statusCode === 403;
    });
    assert(
      refreshedStaleRejected,
      'Refreshed session with fresh iat but stale auth_time fails 300s freshness window for identity linking'
    );

    // 7g. Missing authenticated user cannot initiate linking
    let unauthenticatedLinkRejected = false;
    const mockUnauthReq: any = { user: undefined, body: {}, query: {} };
    await authController.initiateGoogleLink(mockUnauthReq, mockStaleRes, (err: any) => {
      unauthenticatedLinkRejected = err instanceof AuthenticationRequiredError && err?.statusCode === 401;
    });
    assert(unauthenticatedLinkRejected, 'Unauthenticated request cannot initiate identity linking (401)');

    // 7h. Callback cannot alter transaction user binding
    const boundTxInit = await googleOAuthService.generateAuthUrl({
      targetUserId: passwordUser.id,
    });
    mockVerifier.setMockToken('bound_tx_code', {
      email: existingPasswordEmail,
      sub: `bound_sub_${Date.now()}`,
      email_verified: true,
    });
    let crossUserCallbackBlocked = false;
    try {
      await googleOAuthService.handleCallback({
        code: 'bound_tx_code',
        state: boundTxInit.state,
        currentUserId: otherUser.id, // Mismatched user attempting to hijack callback!
      });
    } catch (err: any) {
      crossUserCallbackBlocked = err instanceof OAuthIdentityConflictError;
    }
    assert(crossUserCallbackBlocked, 'Callback rejects transaction consumption when active user context mismatches targetUserId');

    // 7i. Identity-link callback rejects unauthenticated invocation (missing session)
    const linkCbInit = await googleOAuthService.generateAuthUrl({
      targetUserId: passwordUser.id,
    });
    mockVerifier.setMockToken('link_unauth_code', {
      email: existingPasswordEmail,
      sub: `link_sub_${Date.now()}_1`,
      email_verified: true,
    });
    let unauthCallbackRejected = false;
    try {
      await googleOAuthService.handleCallback({
        code: 'link_unauth_code',
        state: linkCbInit.state,
        currentUserId: null, // No session!
      });
    } catch (err: any) {
      unauthCallbackRejected = err instanceof AuthenticationRequiredError && err.statusCode === 401;
    }
    assert(
      unauthCallbackRejected,
      'Identity-link callback without active authenticated session is rejected fail-closed with 401'
    );

    // 7j. Identity-link callback rejects stale session authTime (> 300s)
    const linkCbStale = await googleOAuthService.generateAuthUrl({
      targetUserId: passwordUser.id,
    });
    mockVerifier.setMockToken('link_stale_cb_code', {
      email: existingPasswordEmail,
      sub: `link_sub_${Date.now()}_3`,
      email_verified: true,
    });
    let staleCbRejected = false;
    try {
      await googleOAuthService.handleCallback({
        code: 'link_stale_cb_code',
        state: linkCbStale.state,
        currentUserId: passwordUser.id,
        currentUserAuthTime: nowSec - 600, // Stale!
      });
    } catch (err: any) {
      staleCbRejected = err instanceof OAuthReauthenticationRequiredError && err.statusCode === 403;
    }
    assert(
      staleCbRejected,
      'Identity-link callback with stale session auth_time (> 300s) is rejected fail-closed with 403'
    );

    // =========================================================================
    // SECTION 8: SAFE UNLINKING SAFEGUARDS
    // =========================================================================
    console.log('\n--- Section 8: Safe Account Unlinking Safeguards ---');

    // 8a. User with NO password attempting to unlink their only identity
    const oauthOnlyUser = createdUser!;
    const oauthOnlyIdentity = oauthOnlyUser.federatedIdentities[0];

    let unlinkBlocked = false;
    try {
      await googleOAuthService.unlinkIdentity(oauthOnlyUser.id, oauthOnlyIdentity.id);
    } catch (err: any) {
      unlinkBlocked = err instanceof OAuthUnlinkSafeguardError;
    }
    assert(
      unlinkBlocked,
      'Unlink Safeguard: Cannot unlink only active authentication method when passwordHash is null'
    );

    // 8b. User with password CAN safely unlink their federated identity
    assert(
      passwordUser.passwordHash !== null,
      'passwordUser has active password credentials'
    );

    await googleOAuthService.unlinkIdentity(passwordUser.id, linkedIdentity!.id);

    const identityAfterUnlink = await prisma.federatedIdentity.findUnique({
      where: { id: linkedIdentity!.id },
    });
    assert(
      identityAfterUnlink === null,
      'User with active password credentials successfully unlinks federated identity'
    );

    // =========================================================================
    // SECTION 9: ID TOKEN CLAIMS & VERIFICATION SECURITY
    // =========================================================================
    console.log('\n--- Section 9: ID Token Claims & Verification Security ---');

    // 9a. Invalid Signature
    mockVerifier.setMockToken('bad_sig_code', {
      sub: 'INVALID_SIGNATURE',
    });
    const badSigInit = await googleOAuthService.generateAuthUrl();
    let badSigCaught = false;
    try {
      await googleOAuthService.handleCallback({
        code: 'bad_sig_code',
        state: badSigInit.state,
      });
    } catch (err: any) {
      badSigCaught = err instanceof OAuthInvalidTokenError;
    }
    assert(badSigCaught, 'Invalid ID token signature is rejected with OAuthInvalidTokenError');

    // 9b. Untrusted Issuer
    mockVerifier.setMockToken('bad_iss_code', {
      iss: 'https://malicious-issuer.com',
    });
    const badIssInit = await googleOAuthService.generateAuthUrl();
    let badIssCaught = false;
    try {
      await googleOAuthService.handleCallback({
        code: 'bad_iss_code',
        state: badIssInit.state,
      });
    } catch (err: any) {
      badIssCaught = err instanceof OAuthInvalidTokenError;
    }
    assert(badIssCaught, 'Untrusted ID token issuer is rejected');

    // 9c. Wrong Audience
    mockVerifier.setMockToken('bad_aud_code', {
      aud: 'unauthorized-client-id-xyz',
    });
    const badAudInit = await googleOAuthService.generateAuthUrl();
    let badAudCaught = false;
    try {
      await googleOAuthService.handleCallback({
        code: 'bad_aud_code',
        state: badAudInit.state,
      });
    } catch (err: any) {
      badAudCaught = err instanceof OAuthInvalidTokenError;
    }
    assert(badAudCaught, 'Mismatched ID token audience is rejected');

    // 9d. Expired ID Token
    mockVerifier.setMockToken('expired_token_code', {
      exp: Math.floor(Date.now() / 1000) - 300,
    });
    const expTokenInit = await googleOAuthService.generateAuthUrl();
    let expTokenCaught = false;
    try {
      await googleOAuthService.handleCallback({
        code: 'expired_token_code',
        state: expTokenInit.state,
      });
    } catch (err: any) {
      expTokenCaught = err instanceof OAuthInvalidTokenError;
    }
    assert(expTokenCaught, 'Expired ID token is rejected');

    // 9e1. Missing Expected Nonce in Verifier Call
    let missingExpectedNonceCaught = false;
    try {
      await mockVerifier.verifyIdToken('mock-id-token-for-nonce-test', '');
    } catch (err: any) {
      missingExpectedNonceCaught = err instanceof OAuthInvalidTokenError && err.message.includes('Missing expected transaction nonce');
    }
    assert(missingExpectedNonceCaught, 'Missing expected transaction nonce fails closed with OAuthInvalidTokenError');

    // 9e2. Missing Nonce Claim in ID Token
    mockVerifier.setMockToken('missing_token_nonce_code', {
      nonce: '',
    });
    const missingNonceInit = await googleOAuthService.generateAuthUrl();
    let missingTokenNonceCaught = false;
    try {
      await googleOAuthService.handleCallback({
        code: 'missing_token_nonce_code',
        state: missingNonceInit.state,
      });
    } catch (err: any) {
      missingTokenNonceCaught = err instanceof OAuthInvalidTokenError && err.message.includes('missing mandatory nonce claim');
    }
    assert(missingTokenNonceCaught, 'ID token missing mandatory nonce claim is rejected');

    // 9e3. Nonce Mismatch in Login Flow
    mockVerifier.setMockToken('bad_nonce_code', {
      nonce: 'tampered-nonce-different-from-transaction-value',
    });
    const badNonceInit = await googleOAuthService.generateAuthUrl();
    let badNonceCaught = false;
    try {
      await googleOAuthService.handleCallback({
        code: 'bad_nonce_code',
        state: badNonceInit.state,
      });
    } catch (err: any) {
      badNonceCaught = err instanceof OAuthInvalidTokenError;
    }
    assert(badNonceCaught, 'ID token nonce mismatch against transaction nonce is rejected in login flow');

    // 9e4. Nonce Validation Enforced in Account-Linking Flow
    const linkBadNonceInit = await googleOAuthService.generateAuthUrl({
      targetUserId: passwordUser.id,
    });
    mockVerifier.setMockToken('link_bad_nonce_code', {
      nonce: 'tampered-linking-nonce-value',
    });
    let linkBadNonceCaught = false;
    try {
      await googleOAuthService.handleCallback({
        code: 'link_bad_nonce_code',
        state: linkBadNonceInit.state,
        currentUserId: passwordUser.id,
        currentUserAuthTime: Math.floor(Date.now() / 1000),
      });
    } catch (err: any) {
      linkBadNonceCaught = err instanceof OAuthInvalidTokenError;
    }
    assert(linkBadNonceCaught, 'ID token nonce mismatch is strictly rejected in account-linking flow');

    // 9f. Unverified Email
    mockVerifier.setMockToken('unverified_email_code', {
      email_verified: false,
    });
    const unverifiedInit = await googleOAuthService.generateAuthUrl();
    let unverifiedCaught = false;
    try {
      await googleOAuthService.handleCallback({
        code: 'unverified_email_code',
        state: unverifiedInit.state,
      });
    } catch (err: any) {
      unverifiedCaught = err instanceof OAuthUnverifiedEmailError;
    }
    assert(unverifiedCaught, 'Unverified Google email is rejected with OAuthUnverifiedEmailError');

    // =========================================================================
    // SECTION 10: ENDPOINT INTEGRATION & SESSION ISSUANCE (HTTP API)
    // =========================================================================
    console.log('\n--- Section 10: Endpoint Integration & Session Issuance ---');

    const app = createApp({ nodeEnv: 'test' });
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const port = (server.address() as AddressInfo).port;
    const baseUrl = `http://127.0.0.1:${port}`;

    try {
      // 10a. GET /api/auth/google initiation (JSON)
      const resInit = await fetch(`${baseUrl}/api/auth/google`, {
        headers: { Accept: 'application/json' },
      });
      const dataInit = await resInit.json();
      assert(
        resInit.status === 200 && dataInit.authUrl.includes('accounts.google.com'),
        'GET /api/auth/google returns 200 OK with Google authUrl'
      );

      // 10b. GET /api/auth/google/callback flow with session cookie issuance
      const apiTestEmail = `${testEmailPrefix}_api@causechain.network`;
      const apiTestSub = `google_api_sub_${Date.now()}`;
      mockVerifier.setMockToken('api_cb_code', {
        email: apiTestEmail,
        sub: apiTestSub,
        email_verified: true,
      });

      const cbInit = await googleOAuthService.generateAuthUrl();

      const resCb = await fetch(
        `${baseUrl}/api/auth/google/callback?code=api_cb_code&state=${cbInit.state}`,
        {
          headers: { Accept: 'application/json' },
        }
      );
      const dataCb = await resCb.json();

      assert(
        resCb.status === 200 && dataCb.status === 'success',
        'GET /api/auth/google/callback returns 200 OK on successful authentication'
      );
      assert(
        typeof dataCb.accessToken === 'string' && dataCb.accessToken.length > 20,
        'Callback issues active CAUSECHAIN in-memory access token'
      );

      const cookieHeader = resCb.headers.get('set-cookie');
      assert(
        cookieHeader !== null &&
        cookieHeader.includes('refreshToken=') &&
        cookieHeader.includes('HttpOnly') &&
        cookieHeader.includes('SameSite=Strict'),
        'Callback issues HttpOnly, SameSite=Strict refresh token cookie'
      );

      // 10c. Authenticated GET /api/auth/identities
      const userToken = signAccessToken({
        sub: dataCb.user.id,
        email: dataCb.user.email,
        name: dataCb.user.name,
        globalRole: dataCb.user.role,
      });

      const resIdentities = await fetch(`${baseUrl}/api/auth/identities`, {
        headers: {
          Authorization: `Bearer ${userToken}`,
          Accept: 'application/json',
        },
      });
      const dataIdentities = await resIdentities.json();

      assert(
        resIdentities.status === 200 &&
        Array.isArray(dataIdentities.identities) &&
        dataIdentities.identities.length === 1,
        'GET /api/auth/identities returns authenticated user federated identities'
      );

      // 10d. Unlink safeguard via HTTP DELETE /api/auth/identities/:id
      const identityId = dataIdentities.identities[0].id;
      const resUnlinkBlocked = await fetch(`${baseUrl}/api/auth/identities/${identityId}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${userToken}`,
          'X-Requested-With': 'XMLHttpRequest',
          Accept: 'application/json',
        },
      });

      assert(
        resUnlinkBlocked.status === 400,
        'DELETE /api/auth/identities/:id blocks unlinking only auth method (HTTP 400)'
      );

      // 10f. HTTP POST /api/auth/google/link CSRF Protection
      const resCsrfBlocked = await fetch(`${baseUrl}/api/auth/google/link`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${userToken}`,
          Accept: 'application/json',
          // Missing X-Requested-With and CSRF header
        },
      });
      assert(
        resCsrfBlocked.status === 403,
        'POST /api/auth/google/link without CSRF header is rejected with HTTP 403'
      );

      // 10g. HTTP POST /api/auth/google/link with Fresh Reauthenticated Token
      const freshToken = signAccessToken({
        sub: dataCb.user.id,
        email: dataCb.user.email,
        name: dataCb.user.name,
        globalRole: dataCb.user.role,
      });
      const resLinkFresh = await fetch(`${baseUrl}/api/auth/google/link`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${freshToken}`,
          'X-Requested-With': 'XMLHttpRequest',
          Accept: 'application/json',
        },
      });
      const dataLinkFresh = await resLinkFresh.json();
      assert(
        resLinkFresh.status === 200 && typeof dataLinkFresh.authUrl === 'string',
        'POST /api/auth/google/link with fresh session returns 200 OK with authUrl'
      );

      // 10h. HTTP POST /api/auth/google/link with Stale Token (auth_time > 300s)
      // Construct a token with fresh iat (e.g. from refresh) but stale auth_time (10m ago)
      const staleAuthPayload = {
        sub: dataCb.user.id,
        email: dataCb.user.email,
        name: dataCb.user.name,
        globalRole: dataCb.user.role,
        type: 'access',
        iat: Math.floor(Date.now() / 1000), // Fresh iat
        auth_time: Math.floor(Date.now() / 1000) - 600, // Stale auth_time
        exp: Math.floor(Date.now() / 1000) + 900,
        iss: 'causechain-auth',
        aud: 'causechain-api',
      };
      const staleJwt = require('jsonwebtoken').sign(staleAuthPayload, config.jwtSecret, { algorithm: 'HS256' });
      const resLinkStale = await fetch(`${baseUrl}/api/auth/google/link`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${staleJwt}`,
          'X-Requested-With': 'XMLHttpRequest',
          Accept: 'application/json',
        },
      });
      const dataLinkStale = await resLinkStale.json();
      assert(
        resLinkStale.status === 403 && dataLinkStale.code === 'REAUTHENTICATION_REQUIRED',
        'POST /api/auth/google/link with stale token is rejected with 403 REAUTHENTICATION_REQUIRED'
      );

      // 10i. HTTP POST /api/auth/google/link with Token Missing auth_time Claim
      const missingAuthTimePayload = {
        sub: dataCb.user.id,
        email: dataCb.user.email,
        name: dataCb.user.name,
        globalRole: dataCb.user.role,
        type: 'access',
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 900,
        iss: 'causechain-auth',
        aud: 'causechain-api',
      };
      const missingAuthTimeJwt = require('jsonwebtoken').sign(missingAuthTimePayload, config.jwtSecret, { algorithm: 'HS256' });
      const resLinkMissingAuthTime = await fetch(`${baseUrl}/api/auth/google/link`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${missingAuthTimeJwt}`,
          'X-Requested-With': 'XMLHttpRequest',
          Accept: 'application/json',
        },
      });
      const dataLinkMissingAuthTime = await resLinkMissingAuthTime.json();
      assert(
        resLinkMissingAuthTime.status === 403 && dataLinkMissingAuthTime.code === 'REAUTHENTICATION_REQUIRED',
        'POST /api/auth/google/link with missing auth_time in token is rejected with 403 REAUTHENTICATION_REQUIRED'
      );

      // 10j. HTTP GET /api/auth/google/callback for Account Linking without Session (Unauthenticated)
      const httpLinkInit = await googleOAuthService.generateAuthUrl({
        targetUserId: dataCb.user.id,
      });
      mockVerifier.setMockToken('http_unauth_link_code', {
        email: dataCb.user.email,
        sub: `http_unauth_sub_${Date.now()}`,
        email_verified: true,
      });
      const resHttpUnauthLink = await fetch(
        `${baseUrl}/api/auth/google/callback?code=http_unauth_link_code&state=${encodeURIComponent(httpLinkInit.state)}`,
        {
          headers: { Accept: 'application/json' },
        }
      );
      assert(
        resHttpUnauthLink.status === 401,
        'GET /api/auth/google/callback for account linking without session is rejected with HTTP 401'
      );

      // 10k. HTTP GET /api/auth/google/callback for Account Linking with Mismatched User Session
      const httpLinkMismatch = await googleOAuthService.generateAuthUrl({
        targetUserId: dataCb.user.id,
      });
      mockVerifier.setMockToken('http_mismatch_link_code', {
        email: dataCb.user.email,
        sub: `http_mismatch_sub_${Date.now()}`,
        email_verified: true,
      });
      const otherUserToken = signAccessToken({
        sub: otherUser.id,
        email: otherUser.email,
        name: otherUser.name,
        globalRole: otherUser.role,
      });
      const resHttpMismatchLink = await fetch(
        `${baseUrl}/api/auth/google/callback?code=http_mismatch_link_code&state=${encodeURIComponent(httpLinkMismatch.state)}`,
        {
          headers: {
            Authorization: `Bearer ${otherUserToken}`,
            Accept: 'application/json',
          },
        }
      );
      assert(
        resHttpMismatchLink.status === 409,
        'GET /api/auth/google/callback for account linking with mismatched session is rejected with HTTP 409'
      );

      // 10k-bis. Browser-Compatible Cookie-Bound Account Linking (E2E without Bearer on Callback)
      const browserLinkUser = await prisma.user.create({
        data: {
          email: `${testEmailPrefix}_browser_link@causechain.network`,
          name: 'Browser Link Architect',
          passwordHash: await hashPassword('BrowserLinkPass2026!'),
          role: 'ARCHITECT',
          isActive: true,
        },
      });
      const browserLinkToken = signAccessToken({
        sub: browserLinkUser.id,
        email: browserLinkUser.email,
        name: browserLinkUser.name,
        globalRole: browserLinkUser.role,
        auth_time: Math.floor(Date.now() / 1000),
      });

      // CSRF attack check with untrusted Origin header on POST /api/auth/google/link
      const resLinkUntrustedOrigin = await fetch(`${baseUrl}/api/auth/google/link`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${browserLinkToken}`,
          Origin: 'https://evil-attacker.example',
          Accept: 'application/json',
        },
      });
      assert(
        resLinkUntrustedOrigin.status === 403,
        'POST /api/auth/google/link with untrusted Origin is rejected with HTTP 403 CSRF guard'
      );

      // Genuine initiation sets encrypted HttpOnly SameSite=Lax oauthLinkBinding cookie
      const resBrowserLinkInit = await fetch(`${baseUrl}/api/auth/google/link`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${browserLinkToken}`,
          Origin: 'http://localhost:3000',
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ redirect: '/settings?tab=identities' }),
      });
      const browserLinkInitJson = await resBrowserLinkInit.json();
      const setCookiesRaw =
        typeof (resBrowserLinkInit.headers as any).getSetCookie === 'function'
          ? ((resBrowserLinkInit.headers as any).getSetCookie() as string[])
          : [resBrowserLinkInit.headers.get('set-cookie') || ''];
      const linkBindingCookieHeader = setCookiesRaw.find((c) => c.startsWith('oauthLinkBinding=')) || '';
      const linkBindingCookiePair = linkBindingCookieHeader.split(';')[0];

      assert(
        resBrowserLinkInit.status === 200 &&
          typeof browserLinkInitJson.authUrl === 'string' &&
          linkBindingCookieHeader.includes('oauthLinkBinding=') &&
          linkBindingCookieHeader.includes('HttpOnly') &&
          linkBindingCookieHeader.includes('SameSite=Lax') &&
          linkBindingCookieHeader.includes('Path=/api/auth/google/callback'),
        'POST /api/auth/google/link issues HttpOnly SameSite=Lax oauthLinkBinding cookie scoped to callback path'
      );

      const initiatedState = new URL(browserLinkInitJson.authUrl).searchParams.get('state') || '';
      const browserLinkSub = `browser_link_sub_${Date.now()}`;
      mockVerifier.setMockToken('browser_link_code_1', {
        email: browserLinkUser.email,
        sub: browserLinkSub,
        email_verified: true,
      });

      // Browser callback sends ONLY the HttpOnly cookie (NO Authorization: Bearer header!)
      const resBrowserLinkCb = await fetch(
        `${baseUrl}/api/auth/google/callback?code=browser_link_code_1&state=${encodeURIComponent(initiatedState)}`,
        {
          headers: {
            Cookie: linkBindingCookiePair,
            Accept: 'application/json',
          },
        }
      );
      const browserLinkCbJson = await resBrowserLinkCb.json();
      const cbClearCookie = resBrowserLinkCb.headers.get('set-cookie') || '';
      assert(
        resBrowserLinkCb.status === 200 &&
          browserLinkCbJson.isNewLink === true &&
          browserLinkCbJson.user?.id === browserLinkUser.id &&
          cbClearCookie.includes('oauthLinkBinding=;'),
        'Browser-style callback with HttpOnly oauthLinkBinding cookie (no Bearer) links identity and clears binding cookie'
      );

      const dbBrowserLinked = await prisma.federatedIdentity.findUnique({
        where: {
          provider_providerSubject: {
            provider: 'GOOGLE',
            providerSubject: browserLinkSub,
          },
        },
      });
      assert(
        dbBrowserLinked !== null && dbBrowserLinked.userId === browserLinkUser.id,
        'Browser-compatible account linking persisted FederatedIdentity for authenticated user in PostgreSQL'
      );

      // Replay of same state + binding cookie fails closed
      const resBrowserLinkReplay = await fetch(
        `${baseUrl}/api/auth/google/callback?code=browser_link_code_1&state=${encodeURIComponent(initiatedState)}`,
        {
          headers: {
            Cookie: linkBindingCookiePair,
            Accept: 'application/json',
          },
        }
      );
      assert(
        resBrowserLinkReplay.status === 400,
        'Replay of consumed browser linking state + binding cookie is rejected with HTTP 400'
      );

      // Wrong-state binding cookie swap rejected fail-closed
      const txTwo = await googleOAuthService.generateAuthUrl({
        targetUserId: browserLinkUser.id,
        appRedirectUrl: '/settings?tab=identities',
      });
      mockVerifier.setMockToken('browser_link_code_swap', {
        email: browserLinkUser.email,
        sub: `browser_swap_sub_${Date.now()}`,
        email_verified: true,
      });
      const resBindingStateSwap = await fetch(
        `${baseUrl}/api/auth/google/callback?code=browser_link_code_swap&state=${encodeURIComponent(txTwo.state)}`,
        {
          headers: {
            Cookie: linkBindingCookiePair, // Cookie belongs to initiatedState, NOT txTwo.state!
            Accept: 'application/json',
          },
        }
      );
      assert(
        resBindingStateSwap.status === 400,
        'Cross-transaction state swap with old oauthLinkBinding cookie is rejected fail-closed with HTTP 400'
      );

      // Wrong authenticated user + another user's binding cookie rejected fail-closed (409)
      const txThree = await googleOAuthService.generateAuthUrl({
        targetUserId: browserLinkUser.id,
        appRedirectUrl: '/settings?tab=identities',
      });
      const matchingBindingForTxThree = createOAuthLinkBindingToken(
        {
          uid: browserLinkUser.id,
          authTime: Math.floor(Date.now() / 1000),
          txStateHash: hashOAuthState(txThree.state),
          exp: Math.floor(Date.now() / 1000) + 300,
        },
        config.oauth.transactionSecret
      );
      const resWrongUserWithCookie = await fetch(
        `${baseUrl}/api/auth/google/callback?code=browser_link_code_swap&state=${encodeURIComponent(txThree.state)}`,
        {
          headers: {
            Authorization: `Bearer ${otherUserToken}`,
            Cookie: `oauthLinkBinding=${matchingBindingForTxThree}`,
            Accept: 'application/json',
          },
        }
      );
      assert(
        resWrongUserWithCookie.status === 409,
        'Callback with mismatched Bearer user and oauthLinkBinding cookie is rejected fail-closed with HTTP 409'
      );

      // Expired binding cookie rejected fail-closed
      const txFour = await googleOAuthService.generateAuthUrl({
        targetUserId: browserLinkUser.id,
        appRedirectUrl: '/settings?tab=identities',
      });
      const expiredBindingToken = createOAuthLinkBindingToken(
        {
          uid: browserLinkUser.id,
          authTime: Math.floor(Date.now() / 1000),
          txStateHash: hashOAuthState(txFour.state),
          exp: Math.floor(Date.now() / 1000) - 10,
        },
        config.oauth.transactionSecret
      );
      const resExpiredBindingCb = await fetch(
        `${baseUrl}/api/auth/google/callback?code=browser_link_code_swap&state=${encodeURIComponent(txFour.state)}`,
        {
          headers: {
            Cookie: `oauthLinkBinding=${expiredBindingToken}`,
            Accept: 'application/json',
          },
        }
      );
      assert(
        resExpiredBindingCb.status === 400,
        'Expired oauthLinkBinding cookie on callback is rejected fail-closed with HTTP 400'
      );

      // 10l. Zero Log / Metadata Leakage
      const sensitiveSample = {
        code: '4/0AVMBs8xyz',
        state: cbInit.state,
        nonce: 'nonce123456',
        codeVerifier: 'verifier123456',
        idToken: 'eyJhbGciOi...',
        password: 'PlainTextPassword123',
      };
      const redacted = redactSensitiveData(sensitiveSample);
      assert(
        redacted.code === '[REDACTED]' &&
        redacted.state === '[REDACTED]' &&
        redacted.nonce === '[REDACTED]' &&
        redacted.codeVerifier === '[REDACTED]' &&
        redacted.idToken === '[REDACTED]',
        'Structured logger redacts all OAuth authorization codes, state, nonce, and tokens'
      );
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  } finally {
    // Teardown test artifacts
    await prisma.oAuthTransaction.deleteMany({
      where: {
        createdAt: { gte: new Date(Date.now() - 60000) },
      },
    });
    await prisma.federatedIdentity.deleteMany({
      where: {
        providerEmail: { contains: testEmailPrefix },
      },
    });
    await prisma.user.deleteMany({
      where: {
        email: { contains: testEmailPrefix },
      },
    });

    await disconnectMongo();
  }

  console.log('\n====================================================================');
  console.log(`  PHASE 5.3.6 OAUTH SUITE COMPLETE: ${passedTests}/${totalTests} ASSERTIONS PASSED`);
  console.log('====================================================================\n');

  return failedTests === 0;
}

if (require.main === module) {
  runGoogleOAuthVerificationSuite()
    .then((success) => process.exit(success ? 0 : 1))
    .catch((err) => {
      console.error('Fatal error in Google OAuth verification suite:', err);
      process.exit(1);
    });
}
