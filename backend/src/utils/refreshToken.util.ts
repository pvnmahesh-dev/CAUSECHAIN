import crypto from 'crypto';

/**
 * CAUSECHAIN Refresh Token Cryptographic Utilities
 *
 * Security Specifications:
 * - Entropy: 256 bits (32 bytes) of cryptographically secure pseudorandomness (CSPRNG)
 * - Format: 64-character hexadecimal raw token
 * - Persistence: Exclusively stored as SHA-256 hexadecimal digests (64 characters)
 * - Raw Token Storage: Strictly FORBIDDEN. Raw tokens are never logged or stored in the database.
 * - Sliding Expiration: 7 days (604,800 seconds) reset upon each valid rotation
 * - Absolute Session Ceiling: 30 days (2,592,000 seconds) from initial token family creation
 */

export const REFRESH_TOKEN_CONFIG = {
  TOKEN_BYTES: 32, // 256 bits of entropy
  SLIDING_EXPIRY_DAYS: 7,
  SLIDING_EXPIRY_MS: 7 * 24 * 60 * 60 * 1000, // 604,800,000 ms
  ABSOLUTE_CEILING_DAYS: 30,
  ABSOLUTE_CEILING_MS: 30 * 24 * 60 * 60 * 1000, // 2,592,000,000 ms
} as const;

export interface RefreshTokenPair {
  rawToken: string;
  tokenHash: string;
}

/**
 * Generates a 256-bit cryptographically secure pseudorandom raw token.
 * Output: 64-character hexadecimal string.
 */
export function generateRawRefreshToken(): string {
  return crypto.randomBytes(REFRESH_TOKEN_CONFIG.TOKEN_BYTES).toString('hex');
}

/**
 * Computes the SHA-256 cryptographic digest of a raw refresh token.
 * Output: 64-character hexadecimal string.
 */
export function hashRefreshToken(rawToken: string): string {
  if (!rawToken || typeof rawToken !== 'string') {
    throw new Error('Raw refresh token must be a non-empty string.');
  }
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

/**
 * Generates a matched pair consisting of a 256-bit raw token (to return to the client in HttpOnly cookie)
 * and its SHA-256 hash (to store in PostgreSQL).
 */
export function generateRefreshTokenPair(): RefreshTokenPair {
  const rawToken = generateRawRefreshToken();
  const tokenHash = hashRefreshToken(rawToken);
  return { rawToken, tokenHash };
}

/**
 * Calculates the sliding 7-day expiration timestamp from a given reference point (defaults to now).
 */
export function calculateSlidingExpiry(referenceDate?: Date): Date {
  const baseTime = referenceDate ? referenceDate.getTime() : Date.now();
  return new Date(baseTime + REFRESH_TOKEN_CONFIG.SLIDING_EXPIRY_MS);
}

/**
 * Evaluates whether an active session has exceeded the absolute 30-day lifetime ceiling
 * measured from the creation timestamp of the root token in the family.
 */
export function isAbsoluteCeilingExceeded(familyCreatedAt: Date, referenceDate?: Date): boolean {
  const currentTime = referenceDate ? referenceDate.getTime() : Date.now();
  return currentTime - familyCreatedAt.getTime() > REFRESH_TOKEN_CONFIG.ABSOLUTE_CEILING_MS;
}
