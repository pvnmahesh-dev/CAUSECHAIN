import jwt from 'jsonwebtoken';
import { config, MIN_JWT_SECRET_LENGTH } from '../config/env';

/**
 * CAUSECHAIN Access Token (JWT) Cryptographic Utilities
 *
 * Security Specifications:
 * - Signature Algorithm: Strictly HMAC-SHA256 (HS256)
 * - Prohibited Algorithms: 'none', RS256, ES256, asymmetric substitution
 * - Token Lifetime: 15 minutes (900 seconds)
 * - Required Claims:
 *    - sub: User ID (UUID)
 *    - email: User email address
 *    - name: User display name
 *    - globalRole: Global platform role (ADMIN, ARCHITECT, REVIEWER, VIEWER)
 *    - type: 'access' (token type discriminator)
 *    - iss: Token issuer (causechain-auth)
 *    - aud: Token audience (causechain-api)
 *    - iat: Issued-at timestamp (seconds)
 *    - exp: Expiration timestamp (seconds)
 * - Scope Isolation: Project-specific roles and permissions are NEVER included in JWT claims
 * - Secret Strength: Minimum 256 bits (32 characters)
 */

export const FORBIDDEN_PROJECT_CLAIMS = [
  'projectRole',
  'projectRoles',
  'permissions',
  'roles',
  'projectId',
  'workspaceRole',
] as const;

// Custom Error Hierarchy for Precision Error Handling
export class TokenVerificationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TokenVerificationError';
  }
}

export class TokenExpiredError extends TokenVerificationError {
  constructor(message: string) {
    super(message);
    this.name = 'TokenExpiredError';
  }
}

export class TokenTamperedError extends TokenVerificationError {
  constructor(message: string) {
    super(message);
    this.name = 'TokenTamperedError';
  }
}

export class TokenInvalidClaimsError extends TokenVerificationError {
  constructor(message: string) {
    super(message);
    this.name = 'TokenInvalidClaimsError';
  }
}

export class WeakSecretError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'WeakSecretError';
  }
}

export class AlgorithmNotAllowedError extends TokenVerificationError {
  constructor(message: string) {
    super(message);
    this.name = 'AlgorithmNotAllowedError';
  }
}

export interface AccessTokenPayloadInput {
  sub: string;
  email: string;
  name: string;
  globalRole: string;
  auth_time?: number;
}

export interface AccessTokenClaims extends AccessTokenPayloadInput {
  type: 'access';
  iss: string;
  aud: string;
  iat: number;
  exp: number;
  auth_time?: number;
}

export interface SignTokenOptions {
  secret?: string;
  expiresIn?: string | number;
  issuer?: string;
  audience?: string;
}

export interface VerifyTokenOptions {
  secret?: string;
  issuer?: string;
  audience?: string;
}

/**
 * Validates the cryptographic strength of a JWT secret key.
 * Throws WeakSecretError if under 32 characters (256 bits).
 */
export function validateSecretStrength(secret: string): void {
  if (!secret || typeof secret !== 'string' || secret.length < MIN_JWT_SECRET_LENGTH) {
    throw new WeakSecretError(
      `JWT secret must be at least ${MIN_JWT_SECRET_LENGTH} characters (256 bits) in length.`
    );
  }
}

/**
 * Signs a short-lived access token using HMAC-SHA256 (HS256).
 * Enforces immutable identity claims and strictly rejects project-specific permissions.
 */
export function signAccessToken(
  payload: AccessTokenPayloadInput,
  options?: SignTokenOptions
): string {
  const secret = options?.secret || config.jwtSecret;
  validateSecretStrength(secret);

  if (!payload || typeof payload !== 'object') {
    throw new TokenInvalidClaimsError('Access token payload input must be a valid object.');
  }

  // Validate required identity claims
  if (!payload.sub || typeof payload.sub !== 'string' || payload.sub.trim() === '') {
    throw new TokenInvalidClaimsError("Subject claim ('sub') is required and must be a non-empty string.");
  }
  if (!payload.email || typeof payload.email !== 'string' || payload.email.trim() === '') {
    throw new TokenInvalidClaimsError("Email claim ('email') is required and must be a non-empty string.");
  }
  if (!payload.name || typeof payload.name !== 'string' || payload.name.trim() === '') {
    throw new TokenInvalidClaimsError("Name claim ('name') is required and must be a non-empty string.");
  }
  if (!payload.globalRole || typeof payload.globalRole !== 'string' || payload.globalRole.trim() === '') {
    throw new TokenInvalidClaimsError("Global role claim ('globalRole') is required and must be a non-empty string.");
  }

  // Strictly prevent project-specific roles or permissions from entering the JWT payload
  const rawPayload = payload as unknown as Record<string, unknown>;
  for (const forbiddenKey of FORBIDDEN_PROJECT_CLAIMS) {
    if (forbiddenKey in rawPayload) {
      throw new TokenInvalidClaimsError(
        `Forbidden claim '${forbiddenKey}' detected. Project-specific roles and permissions must never be included in access tokens.`
      );
    }
  }

  const signOptions: jwt.SignOptions = {
    algorithm: 'HS256', // Strictly HS256
    expiresIn: (options?.expiresIn !== undefined ? options.expiresIn : config.jwtExpiresIn) as any,
    issuer: options?.issuer || config.jwtIssuer,
    audience: options?.audience || config.jwtAudience,
    subject: payload.sub,
  };

  const now = Math.floor(Date.now() / 1000);
  const tokenData = {
    email: payload.email,
    name: payload.name,
    globalRole: payload.globalRole,
    type: 'access' as const,
    auth_time: payload.auth_time !== undefined ? payload.auth_time : now,
  };

  return jwt.sign(tokenData, secret, signOptions);
}

/**
 * Cryptographically verifies and validates an incoming access token.
 * Strictly verifies signature with HS256, issuer, audience, subject, and expiration.
 * Rejects malformed tokens, algorithm substitution ('none', asymmetric), and forged claims.
 */
export function verifyAccessToken(
  token: string,
  options?: VerifyTokenOptions
): AccessTokenClaims {
  const secret = options?.secret || config.jwtSecret;
  validateSecretStrength(secret);

  if (!token || typeof token !== 'string') {
    throw new TokenVerificationError('Access token must be a non-empty string.');
  }

  // Verify basic 3-part JWT structure (header.payload.signature)
  const segments = token.split('.');
  if (segments.length !== 3) {
    throw new TokenVerificationError(
      `Malformed JWT: Token must consist of 3 dot-separated segments; received ${segments.length}.`
    );
  }

  // Pre-inspect header to ensure algorithm substitution is rejected before standard verification
  let decodedComplete: jwt.Jwt | null = null;
  try {
    decodedComplete = jwt.decode(token, { complete: true });
  } catch {
    throw new TokenVerificationError('Malformed JWT: Could not parse token header or payload.');
  }

  if (!decodedComplete || typeof decodedComplete !== 'object' || !decodedComplete.header) {
    throw new TokenVerificationError('Malformed JWT: Token is missing a valid header segment.');
  }

  if (decodedComplete.header.alg !== 'HS256') {
    throw new AlgorithmNotAllowedError(
      `Algorithm substitution rejected: Token header specifies '${decodedComplete.header.alg}'. Only 'HS256' is permitted.`
    );
  }

  const expectedIssuer = options?.issuer || config.jwtIssuer;
  const expectedAudience = options?.audience || config.jwtAudience;

  let verifiedPayload: unknown;
  try {
    verifiedPayload = jwt.verify(token, secret, {
      algorithms: ['HS256'], // Strictly enforce HS256
      issuer: expectedIssuer,
      audience: expectedAudience,
    });
  } catch (err: unknown) {
    if (err instanceof jwt.TokenExpiredError) {
      throw new TokenExpiredError(
        `Access token expired at ${err.expiredAt ? err.expiredAt.toISOString() : 'unknown time'}.`
      );
    }
    if (err instanceof jwt.JsonWebTokenError) {
      const msg = err.message.toLowerCase();
      if (msg.includes('invalid signature') || msg.includes('signature')) {
        throw new TokenTamperedError(
          'Token signature verification failed: signature is invalid or has been tampered with.'
        );
      }
      if (msg.includes('jwt audience invalid') || msg.includes('audience')) {
        throw new TokenInvalidClaimsError(`Audience verification failed: expected '${expectedAudience}'.`);
      }
      if (msg.includes('jwt issuer invalid') || msg.includes('issuer')) {
        throw new TokenInvalidClaimsError(`Issuer verification failed: expected '${expectedIssuer}'.`);
      }
      if (msg.includes('invalid algorithm') || msg.includes('algorithm')) {
        throw new AlgorithmNotAllowedError(`Forbidden algorithm: ${err.message}.`);
      }
      throw new TokenVerificationError(`JWT verification failed: ${err.message}.`);
    }
    throw new TokenVerificationError(`JWT verification encountered an unexpected error: ${String(err)}`);
  }

  if (!verifiedPayload || typeof verifiedPayload !== 'object') {
    throw new TokenVerificationError('Invalid token payload: expected a non-null object.');
  }

  const claims = verifiedPayload as Record<string, unknown>;

  // Validate standard and identity claims
  if (!claims.sub || typeof claims.sub !== 'string' || claims.sub.trim() === '') {
    throw new TokenInvalidClaimsError("Token is missing a valid 'sub' (subject) claim.");
  }
  if (!claims.email || typeof claims.email !== 'string' || claims.email.trim() === '') {
    throw new TokenInvalidClaimsError("Token is missing a valid 'email' claim.");
  }
  if (!claims.name || typeof claims.name !== 'string' || claims.name.trim() === '') {
    throw new TokenInvalidClaimsError("Token is missing a valid 'name' claim.");
  }
  if (!claims.globalRole || typeof claims.globalRole !== 'string' || claims.globalRole.trim() === '') {
    throw new TokenInvalidClaimsError("Token is missing a valid 'globalRole' claim.");
  }
  if (claims.type !== 'access') {
    throw new TokenInvalidClaimsError(
      `Invalid token type claim: expected 'access', received '${claims.type}'.`
    );
  }

  // Reject if any project-specific roles leaked into the claims
  for (const forbiddenKey of FORBIDDEN_PROJECT_CLAIMS) {
    if (forbiddenKey in claims) {
      throw new TokenInvalidClaimsError(
        `Forbidden claim '${forbiddenKey}' present in verified token. Project roles must not be stored in JWT claims.`
      );
    }
  }

  return {
    sub: claims.sub,
    email: claims.email,
    name: claims.name,
    globalRole: claims.globalRole,
    type: 'access',
    iss: typeof claims.iss === 'string' ? claims.iss : expectedIssuer,
    aud: typeof claims.aud === 'string' ? claims.aud : expectedAudience,
    iat: typeof claims.iat === 'number' ? claims.iat : 0,
    exp: typeof claims.exp === 'number' ? claims.exp : 0,
    auth_time: typeof claims.auth_time === 'number' ? claims.auth_time : undefined,
  };
}
