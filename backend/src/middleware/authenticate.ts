import { Request, Response, NextFunction } from 'express';
import { UserRepository } from '../repositories/user.repository';
import {
  verifyAccessToken,
  TokenExpiredError as JwtExpiredError,
  TokenVerificationError,
} from '../utils/jwt';
import {
  AuthenticationRequiredError,
  MalformedTokenError,
  InvalidTokenError,
  ExpiredTokenError,
  UserNotFoundError,
  UserInactiveError,
} from '../errors/auth.errors';
import '../types/auth';

export interface AuthenticateMiddlewareOptions {
  userRepository?: UserRepository;
}

/**
 * Extracts and verifies the Bearer token from the incoming Request.
 * Returns the verified user claims or throws an appropriate AuthenticationError.
 */
function extractAndVerifyToken(req: Request): string {
  const authHeader = req.headers.authorization;

  if (authHeader === undefined) {
    throw new AuthenticationRequiredError();
  }

  if (typeof authHeader !== 'string' || authHeader.trim() === '') {
    throw new MalformedTokenError();
  }

  const parts = authHeader.trim().split(/\s+/);
  if (parts.length !== 2 || parts[0].toLowerCase() !== 'bearer') {
    throw new MalformedTokenError();
  }

  const token = parts[1].trim();
  if (!token) {
    throw new MalformedTokenError();
  }

  return token;
}

/**
 * Core authentication verification logic shared by required and optional authentication.
 */
async function verifyUserFromToken(
  token: string,
  userRepo: UserRepository
): Promise<{
  id: string;
  email: string;
  name: string;
  globalRole: any;
  authTime?: number;
}> {
  let claims;
  try {
    claims = verifyAccessToken(token);
  } catch (err: unknown) {
    if (err instanceof JwtExpiredError) {
      throw new ExpiredTokenError();
    }
    if (err instanceof TokenVerificationError) {
      throw new InvalidTokenError(err.message);
    }
    throw new InvalidTokenError();
  }

  // Authoritative database check: Verify user existence and active status
  const user = await userRepo.findById(claims.sub);
  if (!user) {
    throw new UserNotFoundError();
  }

  if (!user.isActive) {
    throw new UserInactiveError();
  }

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    globalRole: user.role,
    authTime: claims.auth_time,
  };
}

/**
 * Factory for creating typed Express authentication middleware.
 *
 * Security Invariants:
 * 1. Bearer Token Extraction: Extracts credentials strictly from Authorization: Bearer <token>.
 * 2. Cryptographic Verification: Validates HS256 signature, expiry, issuer, audience, and token type.
 * 3. Authoritative DB Lookup: Rejects deleted or deactivated users (isActive = false).
 * 4. Scope Isolation: Attaches strictly identity and global platform role to req.user.
 *    Project-specific roles and permissions are NEVER attached here.
 * 5. Error Sanitization: Rejections return RFC 6750 WWW-Authenticate headers with 401 status.
 */
export function createAuthenticateMiddleware(options: AuthenticateMiddlewareOptions = {}) {
  const userRepo = options.userRepository || new UserRepository();

  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    // If request has already been authenticated (e.g. test harness, synthetic auth, or pre-authenticated session)
    if (req.user) {
      return next();
    }

    try {
      const token = extractAndVerifyToken(req);
      const verifiedUser = await verifyUserFromToken(token, userRepo);

      req.user = verifiedUser;
      next();
    } catch (err) {
      next(err);
    }
  };
}

/**
 * Factory for creating optional authentication middleware.
 *
 * Architectural Invariants:
 * 1. Genuinely Absent Authorization Header:
 *    When the Authorization header is completely absent (req.headers.authorization === undefined),
 *    the request proceeds as anonymous (req.user = undefined).
 * 2. Explicitly Present Header (Empty, Whitespace, Malformed, or Invalid):
 *    When an Authorization header IS present:
 *    - If empty or whitespace-only, it is rejected with 401 Unauthorized (MALFORMED_AUTHORIZATION_HEADER,
 *      RFC 6750 error="invalid_request").
 *    - If malformed, expired, tampered, or belonging to an inactive/deleted user, it is rejected
 *      with 401 Unauthorized (RFC 6750) rather than silently degraded to anonymous.
 *    This prevents silent authentication degradation and ensures client-side single-flight refresh
 *    flows are properly triggered.
 */
export function createOptionalAuthenticateMiddleware(options: AuthenticateMiddlewareOptions = {}) {
  const userRepo = options.userRepository || new UserRepository();

  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    // 1. Genuinely absent Authorization header -> proceed anonymously
    if (req.headers.authorization === undefined) {
      req.user = undefined;
      return next();
    }

    // 2. Header was explicitly provided -> must be completely valid, never silently downgrade
    try {
      const token = extractAndVerifyToken(req);
      const verifiedUser = await verifyUserFromToken(token, userRepo);

      req.user = verifiedUser;
      next();
    } catch (err) {
      // Credentials were supplied but invalid (empty, whitespace, malformed, expired, inactive) -> fail closed (401)
      next(err);
    }
  };
}

// Default singleton exports
export const authenticate = createAuthenticateMiddleware();
export const optionalAuthenticate = createOptionalAuthenticateMiddleware();
