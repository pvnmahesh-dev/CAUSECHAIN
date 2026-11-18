import argon2 from 'argon2';

/**
 * CAUSECHAIN NIST SP 800-63B Compliant Password Security Utilities
 *
 * Cryptographic Standard:
 * - Algorithm: Argon2id (hybrid data-independent and data-dependent memory-hard function)
 * - Memory Cost: 65,536 KiB (64 MB)
 * - Time Cost (Iterations): 3 passes
 * - Parallelism: 4 threads
 * - Output Hash Length: 32 bytes
 *
 * Password Policy (NIST SP 800-63B Guidelines):
 * - Minimum Length: 12 characters
 * - Maximum Length: 128 characters (mitigates DoS on hashing algorithms)
 * - Full Unicode and Passphrase Support: Spaces, symbols, emojis, and international scripts permitted
 * - No arbitrary composition rules (no mandatory upper/lower/digit/symbol mix)
 * - Plaintext passwords are never logged, persisted, or leaked in error messages
 */

export const ARGON2ID_OPTIONS: argon2.HashOptions = {
  type: argon2.argon2id,
  memoryCost: 65536, // 64 MB RAM
  timeCost: 3,       // 3 iterations
  parallelism: 4,    // 4 threads
  hashLength: 32,    // 32-byte digest
};

export const PASSWORD_POLICY = {
  MIN_LENGTH: 12,
  MAX_LENGTH: 128,
} as const;

export class PasswordPolicyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PasswordPolicyError';
  }
}

export interface PasswordValidationResult {
  isValid: boolean;
  error?: string;
}

/**
 * Validates a password candidate against NIST SP 800-63B requirements.
 * Evaluates length in Unicode characters (code points) and byte bounds.
 * Does not store, log, or leak the candidate password.
 */
export function validatePasswordPolicy(password: unknown): PasswordValidationResult {
  if (typeof password !== 'string') {
    return {
      isValid: false,
      error: 'Password must be a string.',
    };
  }

  // Normalize Unicode to Canonical Decomposition followed by Canonical Composition (NFC)
  const normalized = password.normalize('NFC');
  const codePointCount = Array.from(normalized).length;

  if (codePointCount < PASSWORD_POLICY.MIN_LENGTH) {
    return {
      isValid: false,
      error: `Password must be at least ${PASSWORD_POLICY.MIN_LENGTH} characters in length.`,
    };
  }

  if (normalized.length > PASSWORD_POLICY.MAX_LENGTH || codePointCount > PASSWORD_POLICY.MAX_LENGTH) {
    return {
      isValid: false,
      error: `Password must not exceed ${PASSWORD_POLICY.MAX_LENGTH} characters.`,
    };
  }

  return { isValid: true };
}

/**
 * Hashes a plaintext password using Argon2id with NIST SP 800-63B validation.
 * Throws PasswordPolicyError if the password fails length policy checks.
 * Plaintext passwords are never logged or stored.
 */
export async function hashPassword(plainText: string): Promise<string> {
  const validation = validatePasswordPolicy(plainText);
  if (!validation.isValid) {
    throw new PasswordPolicyError(validation.error || 'Password policy violation.');
  }

  // Pure Argon2id hash generation with approved parameters (raw: false returns formatted string)
  return argon2.hash(plainText, {
    ...ARGON2ID_OPTIONS,
    raw: false,
  });
}

/**
 * Cryptographically verifies a candidate password against an Argon2id digest.
 * Returns true on successful match, false on invalid credentials or malformed digest.
 * Employs constant-time internal comparison via Argon2 to mitigate timing attacks.
 */
export async function verifyPassword(hash: string, plainText: string): Promise<boolean> {
  if (!hash || typeof hash !== 'string' || !plainText || typeof plainText !== 'string') {
    return false;
  }

  // Strictly require Argon2 digest format ($argon2id$)
  if (!hash.startsWith('$argon2id$')) {
    return false;
  }

  try {
    return await argon2.verify(hash, plainText);
  } catch {
    // Fails closed on corrupted hash strings or verification errors
    return false;
  }
}
