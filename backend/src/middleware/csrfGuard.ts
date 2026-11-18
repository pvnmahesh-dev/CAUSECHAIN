import { Request, Response, NextFunction } from 'express';
import { config } from '../config/env';
import { AppError } from './errorHandler';

/**
 * CAUSECHAIN CSRF Guard for State-Changing Cookie-Authenticated Operations
 *
 * Validates Origin and Referer headers against the configured allowed CORS origins.
 * Specifically guards /api/auth/refresh, /api/auth/logout, and /api/auth/logout-all
 * against Cross-Site Request Forgery (CSRF).
 */

export class CsrfViolationError extends Error implements AppError {
  public readonly statusCode = 403;
  public readonly code = 'CSRF_ORIGIN_MISMATCH';

  constructor(message = 'Cross-Site Request Forgery guard: origin or referer not authorized.') {
    super(message);
    this.name = 'CsrfViolationError';
  }
}

/**
 * Resolves the configured list of allowed origins.
 *
 * Security Invariants:
 * 1. Development/test environments include standard localhost origins (http://localhost:3000, http://127.0.0.1:3000).
 * 2. Production MUST use explicitly configured production origins only.
 * 3. Production NEVER automatically adds localhost or 127.0.0.1.
 * 4. Wildcard ('*') origins are strictly rejected across all environments.
 * 5. Production fails closed by throwing a fatal error if CORS_ORIGIN is empty, wildcard, or invalid.
 */
export function getAllowedOrigins(
  nodeEnv: string = config.nodeEnv,
  rawCorsOrigin: string = config.corsOrigin
): string[] {
  const isProduction = nodeEnv === 'production';

  // 1. Strict rejection of wildcards across all environments
  if (rawCorsOrigin.includes('*')) {
    throw new Error('FATAL: Wildcard CORS_ORIGIN is strictly prohibited for credentialed authentication.');
  }

  // 2. Parse and normalize comma-separated origins
  const origins = rawCorsOrigin
    .split(',')
    .map((o) => o.trim())
    .filter((o) => o.length > 0);

  // 3. Production validation: Must be non-empty and all origins must be valid HTTP/HTTPS URLs
  if (isProduction) {
    if (origins.length === 0) {
      throw new Error(
        'FATAL: Production CORS_ORIGIN is empty. Explicit, non-wildcard production origins are required.'
      );
    }

    for (const origin of origins) {
      let parsed: URL;
      try {
        parsed = new URL(origin);
      } catch {
        throw new Error(`FATAL: Invalid origin format '${origin}' in production CORS_ORIGIN.`);
      }
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw new Error(
          `FATAL: Invalid protocol '${parsed.protocol}' in origin '${origin}'. Only http: and https: are permitted.`
        );
      }
    }

    // In production: Strictly return only the explicitly configured origins. Do NOT add localhost/127.0.0.1.
    return origins;
  }

  // 4. In development and test: Automatically include standard localhost origins if not present
  if (!origins.includes('http://localhost:3000')) origins.push('http://localhost:3000');
  if (!origins.includes('http://127.0.0.1:3000')) origins.push('http://127.0.0.1:3000');

  return origins;
}

export function csrfGuard(req: Request, _res: Response, next: NextFunction): void {
  // Safe HTTP methods do not require CSRF origin validation
  const method = req.method.toUpperCase();
  if (['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    return next();
  }

  let allowedOrigins: string[];
  try {
    allowedOrigins = getAllowedOrigins(config.nodeEnv, config.corsOrigin);
  } catch (err: any) {
    // Fail closed if origin configuration is invalid
    return next(new CsrfViolationError(`Forbidden: Origin security configuration failure: ${err.message}`));
  }

  // 1. Primary check: Origin header (sent on CORS and POST requests in modern browsers)
  const origin = req.headers.origin;
  if (origin && typeof origin === 'string') {
    if (allowedOrigins.includes(origin)) {
      return next();
    }
    return next(new CsrfViolationError(`Forbidden: Origin '${origin}' is not authorized.`));
  }

  // 2. Secondary check: Referer header (fallback when Origin is omitted)
  const referer = req.headers.referer;
  if (referer && typeof referer === 'string') {
    try {
      const refererOrigin = new URL(referer).origin;
      if (allowedOrigins.includes(refererOrigin)) {
        return next();
      }
      return next(new CsrfViolationError(`Forbidden: Referer origin '${refererOrigin}' is not authorized.`));
    } catch {
      return next(new CsrfViolationError('Forbidden: Malformed Referer header.'));
    }
  }

  // 3. For automated programmatic tests (X-Requested-With header in non-production)
  const customHeader = req.headers['x-requested-with'];
  if (config.nodeEnv !== 'production' && customHeader === 'XMLHttpRequest') {
    return next();
  }

  // Missing both Origin and Referer on state-changing cookie operation fails closed
  return next(new CsrfViolationError('Forbidden: Missing Origin or Referer header on state-changing request.'));
}
