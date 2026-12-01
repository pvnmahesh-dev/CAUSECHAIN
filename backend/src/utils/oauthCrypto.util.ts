import crypto from 'crypto';
import {
  OAuthExpiredTransactionError,
  OAuthStateMismatchError,
} from '../errors/oauth.errors';

/**
 * CAUSECHAIN Phase 5.3.6: OAuth 2.0 & Identity Federation Cryptographic Utilities
 *
 * Implements:
 * - RFC 7636 Proof Key for Code Exchange (PKCE) using S256.
 * - CSPRNG State and Nonce generation with SHA-256 state hashing.
 * - AES-256-GCM encryption/decryption of PKCE code verifiers at rest in PostgreSQL.
 * - Open-redirect defense with strict frontend destination allowlists.
 */

export interface PkcePair {
  codeVerifier: string;
  codeChallenge: string;
  codeChallengeMethod: 'S256';
}

/**
 * Generates an RFC 7636 compliant PKCE code_verifier and S256 code_challenge.
 * Code verifier length: 64 random bytes encoded as base64url (~86 characters, strictly within 43-128 range).
 */
export function generatePkcePair(): PkcePair {
  const codeVerifier = crypto.randomBytes(64).toString('base64url');
  const codeChallenge = crypto
    .createHash('sha256')
    .update(codeVerifier, 'utf8')
    .digest('base64url');

  return {
    codeVerifier,
    codeChallenge,
    codeChallengeMethod: 'S256',
  };
}

/**
 * Generates a 256-bit cryptographically secure pseudo-random state token.
 */
export function generateOAuthState(): string {
  return crypto.randomBytes(32).toString('hex');
}

/**
 * Computes deterministic SHA-256 digest of an OAuth state token.
 * Used for database indexing and fast lookups without persisting raw state tokens in plaintext.
 */
export function hashOAuthState(state: string): string {
  if (!state || typeof state !== 'string') {
    throw new Error('State token must be a non-empty string.');
  }
  return crypto.createHash('sha256').update(state, 'utf8').digest('hex');
}

/**
 * Generates a 256-bit cryptographically secure pseudo-random nonce for OpenID Connect ID token validation.
 */
export function generateOAuthNonce(): string {
  return crypto.randomBytes(32).toString('hex');
}

/**
 * Encrypts a sensitive string (such as a PKCE code verifier) using AES-256-GCM.
 * Protects verifiers at rest against database dumps and read-only replication leaks.
 * Output format: `iv_hex:auth_tag_hex:ciphertext_hex`
 */
export function encryptCodeVerifier(verifier: string, secretKey: string): string {
  if (!verifier || typeof verifier !== 'string') {
    throw new Error('Verifier must be a non-empty string.');
  }
  if (!secretKey || secretKey.length < 32) {
    throw new Error('OAuth encryption key must be at least 32 characters long.');
  }

  const key = crypto.createHash('sha256').update(secretKey, 'utf8').digest();
  const iv = crypto.randomBytes(12); // Standard 96-bit GCM IV
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);

  let ciphertext = cipher.update(verifier, 'utf8', 'hex');
  ciphertext += cipher.final('hex');
  const authTag = cipher.getAuthTag();

  return `${iv.toString('hex')}:${authTag.toString('hex')}:${ciphertext}`;
}

/**
 * Decrypts and authenticates a PKCE code verifier protected with AES-256-GCM.
 * Throws an explicit error if the authentication tag does not verify (tampering detection).
 */
export function decryptCodeVerifier(encryptedPayload: string, secretKey: string): string {
  if (!encryptedPayload || typeof encryptedPayload !== 'string') {
    throw new Error('Invalid encrypted payload format.');
  }
  if (!secretKey || secretKey.length < 32) {
    throw new Error('OAuth encryption key must be at least 32 characters long.');
  }

  const parts = encryptedPayload.split(':');
  if (parts.length !== 3) {
    throw new Error('Malformed encrypted verifier structure.');
  }

  const [ivHex, authTagHex, ciphertextHex] = parts;
  if (!ivHex || !authTagHex || !ciphertextHex) {
    throw new Error('Incomplete encryption segments.');
  }

  const key = crypto.createHash('sha256').update(secretKey, 'utf8').digest();
  const iv = Buffer.from(ivHex, 'hex');
  const authTag = Buffer.from(authTagHex, 'hex');

  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);

  let decrypted = decipher.update(ciphertextHex, 'hex', 'utf8');
  decrypted += decipher.final('utf8');

  return decrypted;
}

/**
 * Validates and sanitizes a requested frontend redirect destination.
 * Defends strictly against Open-Redirect attacks (CWE-601).
 *
 * Rules:
 * - Defaults to `/dashboard` if omitted, empty, or whitespace.
 * - Relative paths starting with `/` are accepted, provided they do NOT start with `//` or `/\`.
 * - Absolute URLs are only accepted if their origin strictly matches an approved frontend origin.
 * - Query parameters and fragments are preserved only on valid destinations.
 */
export function validateFrontendRedirect(
  targetUrl?: string | null,
  allowedOrigins: string[] = ['http://localhost:3000', 'https://causechain.org']
): string {
  if (!targetUrl || typeof targetUrl !== 'string') {
    return '/dashboard';
  }

  const trimmed = targetUrl.trim();
  if (trimmed === '' || trimmed.includes('\0') || trimmed.includes('\r') || trimmed.includes('\n')) {
    return '/dashboard';
  }

  // Check for safe relative path
  if (trimmed.startsWith('/')) {
    // Prevent protocol-relative URLs (`//evil.com`) and backslash evasion (`/\evil.com`)
    if (trimmed.startsWith('//') || trimmed.startsWith('/\\') || trimmed.startsWith('/#')) {
      return '/dashboard';
    }
    return trimmed;
  }

  // Check for absolute URL matching allowed origins
  try {
    const parsed = new URL(trimmed);
    const normalizedOrigin = parsed.origin.toLowerCase();
    const isAllowed = allowedOrigins.some((allowed) => {
      try {
        const allowedOrigin = new URL(allowed).origin.toLowerCase();
        return normalizedOrigin === allowedOrigin;
      } catch {
        return false;
      }
    });

    if (isAllowed) {
      return `${parsed.pathname}${parsed.search}${parsed.hash}` || '/dashboard';
    }
  } catch {
    // Malformed URL falls through to safe default
  }

  return '/dashboard';
}

export interface OAuthLinkBindingClaims {
  uid: string;
  authTime: number;
  txStateHash: string;
  exp: number;
}

/**
 * Mints an AES-256-GCM encrypted, integrity-authenticated binding token for
 * browser-compatible Google OAuth account linking.
 * Binds the initiated OAuth transaction state hash directly to the authenticated user's
 * server-verified ID and auth_time without trusting any client-supplied user IDs.
 */
export function createOAuthLinkBindingToken(
  claims: OAuthLinkBindingClaims,
  secretKey: string
): string {
  if (!claims.uid || typeof claims.uid !== 'string' || claims.uid.trim() === '') {
    throw new Error('OAuth link binding requires a valid user ID.');
  }
  if (typeof claims.authTime !== 'number' || !Number.isFinite(claims.authTime)) {
    throw new Error('OAuth link binding requires a valid authTime.');
  }
  if (!claims.txStateHash || typeof claims.txStateHash !== 'string' || !/^[a-f0-9]{64}$/i.test(claims.txStateHash)) {
    throw new Error('OAuth link binding requires a valid SHA-256 state hash.');
  }
  if (typeof claims.exp !== 'number' || !Number.isFinite(claims.exp)) {
    throw new Error('OAuth link binding requires a valid expiration timestamp.');
  }

  return encryptCodeVerifier(JSON.stringify(claims), secretKey);
}

/**
 * Verifies an AES-256-GCM encrypted OAuth link binding token against the callback's
 * OAuth `state` parameter and current time. Fails closed on tampering, expiration, or state mismatch.
 */
export function verifyOAuthLinkBindingToken(
  token: string,
  expectedState: string,
  secretKey: string,
  nowSec: number = Math.floor(Date.now() / 1000)
): OAuthLinkBindingClaims {
  if (!token || typeof token !== 'string') {
    throw new OAuthStateMismatchError('Missing or invalid OAuth account-linking binding.');
  }
  if (!expectedState || typeof expectedState !== 'string' || expectedState.trim() === '') {
    throw new OAuthStateMismatchError('Missing OAuth state parameter for linking verification.');
  }

  let decrypted: string;
  try {
    decrypted = decryptCodeVerifier(token, secretKey);
  } catch {
    throw new OAuthStateMismatchError('OAuth account-linking binding verification failed.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(decrypted);
  } catch {
    throw new OAuthStateMismatchError('Malformed OAuth account-linking binding payload.');
  }

  if (!parsed || typeof parsed !== 'object') {
    throw new OAuthStateMismatchError('Invalid OAuth account-linking binding structure.');
  }

  const record = parsed as Record<string, unknown>;
  if (
    typeof record.uid !== 'string' ||
    record.uid.trim() === '' ||
    typeof record.authTime !== 'number' ||
    !Number.isFinite(record.authTime) ||
    typeof record.txStateHash !== 'string' ||
    typeof record.exp !== 'number' ||
    !Number.isFinite(record.exp)
  ) {
    throw new OAuthStateMismatchError('Incomplete OAuth account-linking binding claims.');
  }

  if (nowSec > record.exp) {
    throw new OAuthExpiredTransactionError(
      'The OAuth account-linking binding has expired. Please initiate linking again.'
    );
  }

  const expectedStateHash = hashOAuthState(expectedState.trim());
  const actualBuf = Buffer.from(record.txStateHash, 'utf8');
  const expectedBuf = Buffer.from(expectedStateHash, 'utf8');
  if (actualBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(actualBuf, expectedBuf)) {
    throw new OAuthStateMismatchError(
      'OAuth account-linking binding does not match the active transaction state.'
    );
  }

  return {
    uid: record.uid,
    authTime: record.authTime,
    txStateHash: record.txStateHash,
    exp: record.exp,
  };
}
