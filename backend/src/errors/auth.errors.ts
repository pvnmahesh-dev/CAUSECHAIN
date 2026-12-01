import { AppError } from '../middleware/errorHandler';

/**
 * CAUSECHAIN Centralized Authentication & Authorization Errors
 *
 * Implements RFC 6750 Bearer Token Specification for HTTP 401 responses.
 * Never leaks secrets, tokens, internal IDs, or stack traces.
 */

export class AuthenticationError extends Error implements AppError {
  public readonly statusCode = 401;
  public readonly code: string;
  public readonly headers: Record<string, string>;

  constructor(
    message: string,
    code = 'UNAUTHORIZED',
    rfc6750Error?: 'invalid_request' | 'invalid_token' | 'insufficient_scope',
    errorDescription?: string
  ) {
    super(message);
    this.name = 'AuthenticationError';
    this.code = code;

    let wwwAuthenticate = 'Bearer realm="causechain"';
    if (rfc6750Error) {
      wwwAuthenticate += `, error="${rfc6750Error}"`;
      if (errorDescription) {
        // Sanitize any double-quotes inside error description
        const sanitizedDesc = errorDescription.replace(/"/g, "'");
        wwwAuthenticate += `, error_description="${sanitizedDesc}"`;
      }
    }

    this.headers = {
      'WWW-Authenticate': wwwAuthenticate,
    };
  }
}

export class AuthenticationRequiredError extends AuthenticationError {
  constructor(message = 'Authentication required. Authorization header missing or empty.') {
    super(message, 'AUTHENTICATION_REQUIRED');
  }
}

export class MalformedTokenError extends AuthenticationError {
  constructor(message = 'Malformed Authorization header. Format must be "Bearer <token>".') {
    super(message, 'MALFORMED_AUTHORIZATION_HEADER', 'invalid_request', 'Malformed Authorization header format');
  }
}

export class InvalidTokenError extends AuthenticationError {
  constructor(message = 'Invalid or tampered access token.', description = 'The access token is invalid') {
    super(message, 'INVALID_TOKEN', 'invalid_token', description);
  }
}

export class ExpiredTokenError extends AuthenticationError {
  constructor(message = 'Access token has expired.') {
    super(message, 'TOKEN_EXPIRED', 'invalid_token', 'The access token has expired');
  }
}

export class UserNotFoundError extends AuthenticationError {
  constructor(message = 'Authenticated user record does not exist.') {
    super(message, 'USER_NOT_FOUND', 'invalid_token', 'Authenticated user not found');
  }
}

export class UserInactiveError extends AuthenticationError {
  constructor(message = 'User account is deactivated.') {
    super(message, 'USER_INACTIVE', 'invalid_token', 'User account is deactivated');
  }
}

export class ForbiddenError extends Error implements AppError {
  public readonly statusCode = 403;
  public readonly code: string;

  constructor(message = 'Access forbidden: insufficient permissions.', code = 'FORBIDDEN') {
    super(message);
    this.name = 'ForbiddenError';
    this.code = code;
  }
}

export class NotFoundError extends Error implements AppError {
  public readonly statusCode = 404;
  public readonly code: string;

  constructor(message = 'Resource not found.', code = 'NOT_FOUND') {
    super(message);
    this.name = 'NotFoundError';
    this.code = code;
  }
}
