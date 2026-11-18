import { Request, Response, NextFunction } from 'express';

declare global {
  namespace Express {
    interface Request {
      cookies: Record<string, string>;
    }
  }
}

/**
 * CAUSECHAIN Lightweight In-Memory Cookie Parser Middleware
 *
 * Parses incoming standard Cookie header into req.cookies object.
 * Zero external runtime dependencies.
 */
export function cookieParser(req: Request, _res: Response, next: NextFunction): void {
  const cookieHeader = req.headers.cookie;
  const cookies: Record<string, string> = {};

  if (cookieHeader && typeof cookieHeader === 'string') {
    const pairs = cookieHeader.split(';');
    for (const pair of pairs) {
      const idx = pair.indexOf('=');
      if (idx > 0) {
        const key = pair.substring(0, idx).trim();
        const rawVal = pair.substring(idx + 1).trim();
        try {
          cookies[key] = decodeURIComponent(rawVal);
        } catch {
          cookies[key] = rawVal;
        }
      }
    }
  }

  req.cookies = cookies;
  next();
}
