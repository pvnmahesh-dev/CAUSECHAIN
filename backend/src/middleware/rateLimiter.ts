import { Request, Response, NextFunction } from 'express';
import { AppError } from './errorHandler';

/**
 * CAUSECHAIN Sliding Window Rate Limiter (Process-Local In-Memory, Zero-Redis)
 *
 * ARCHITECTURAL NOTICE & SCOPE:
 * This rate limiter is strictly process-local (in-memory Map).
 * It does NOT provide shared or distributed rate limiting across multiple backend instances
 * or clustered Node.js worker processes. In a horizontally scaled multi-instance production
 * deployment, rate limits are enforced independently per instance. Do not claim distributed rate limiting.
 *
 * SECURITY & IP IDENTITY:
 * IP identity is derived exclusively via Express `req.ip`, which honors the application's
 * explicitly configured `trust proxy` setting. Direct clients cannot choose or bypass their
 * rate-limit identity by injecting spoofed `X-Forwarded-For` headers.
 */

export class RateLimitExceededError extends Error implements AppError {
  public readonly statusCode = 429;
  public readonly code = 'RATE_LIMIT_EXCEEDED';
  public readonly headers: Record<string, string>;

  constructor(
    retryAfterSeconds: number,
    message = 'Too many requests. Please try again later.'
  ) {
    super(message);
    this.name = 'RateLimitExceededError';
    this.headers = {
      'Retry-After': String(retryAfterSeconds),
    };
  }
}

interface RateLimitRecord {
  timestamps: number[];
}

export interface RateLimitOptions {
  windowMs: number;
  maxRequests: number;
  keyPrefix?: string;
  keyGenerator?: (req: Request) => string;
}

export class SlidingWindowRateLimiter {
  private readonly store = new Map<string, RateLimitRecord>();
  private readonly windowMs: number;
  private readonly maxRequests: number;
  private readonly keyPrefix: string;
  private readonly keyGenerator: (req: Request) => string;

  constructor(options: RateLimitOptions) {
    this.windowMs = options.windowMs;
    this.maxRequests = options.maxRequests;
    this.keyPrefix = options.keyPrefix || 'rl';
    this.keyGenerator =
      options.keyGenerator ||
      ((req: Request) => {
        // Express req.ip derives client IP according to the explicitly configured 'trust proxy' setting.
        // - When 'trust proxy' is false (direct client, default), req.ip is the raw socket remoteAddress,
        //   completely ignoring any client-supplied X-Forwarded-For header.
        // - When 'trust proxy' is configured with specific CIDRs or hop counts, Express extracts
        //   the client IP from trusted proxy boundaries only.
        const clientIp = req.ip || req.socket.remoteAddress || '127.0.0.1';
        return clientIp;
      });

    // Evict stale keys every 5 minutes in long-running processes
    if (typeof setInterval !== 'undefined') {
      const interval = setInterval(() => this.cleanup(), 5 * 60 * 1000);
      if (interval.unref) interval.unref();
    }
  }

  public check(req: Request, now = Date.now()): { allowed: boolean; retryAfterSeconds: number } {
    const rawKey = this.keyGenerator(req);
    const key = `${this.keyPrefix}:${rawKey}`;
    const windowStart = now - this.windowMs;

    let record = this.store.get(key);
    if (!record) {
      record = { timestamps: [] };
      this.store.set(key, record);
    }

    // Retain only timestamps within the current sliding window
    record.timestamps = record.timestamps.filter((ts) => ts > windowStart);

    if (record.timestamps.length >= this.maxRequests) {
      const oldestInWindow = record.timestamps[0];
      const retryAfterMs = oldestInWindow + this.windowMs - now;
      const retryAfterSeconds = Math.max(1, Math.ceil(retryAfterMs / 1000));
      return { allowed: false, retryAfterSeconds };
    }

    record.timestamps.push(now);
    return { allowed: true, retryAfterSeconds: 0 };
  }

  public reset(req: Request): void {
    const rawKey = this.keyGenerator(req);
    const key = `${this.keyPrefix}:${rawKey}`;
    this.store.delete(key);
  }

  public resetAll(): void {
    this.store.clear();
  }

  private cleanup(): void {
    const now = Date.now();
    const windowStart = now - this.windowMs;
    for (const [key, record] of this.store.entries()) {
      record.timestamps = record.timestamps.filter((ts) => ts > windowStart);
      if (record.timestamps.length === 0) {
        this.store.delete(key);
      }
    }
  }

  public middleware() {
    return (req: Request, _res: Response, next: NextFunction): void => {
      const { allowed, retryAfterSeconds } = this.check(req);
      if (!allowed) {
        return next(new RateLimitExceededError(retryAfterSeconds));
      }
      next();
    };
  }
}

// 1. Login: 5 failed attempts per 15 minutes per IP
export const loginRateLimiter = new SlidingWindowRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 5,
  keyPrefix: 'login',
});

// 2. Registration: 10 attempts per hour per IP
export const registerRateLimiter = new SlidingWindowRateLimiter({
  windowMs: 60 * 60 * 1000,
  maxRequests: 10,
  keyPrefix: 'register',
});

// 3. Refresh: 30 attempts per minute per IP
export const refreshRateLimiter = new SlidingWindowRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 30,
  keyPrefix: 'refresh',
});

// 4. AI Council Deliberation: 10 requests per 5 minutes per IP
export const aiCouncilRateLimiter = new SlidingWindowRateLimiter({
  windowMs: 5 * 60 * 1000,
  maxRequests: 10,
  keyPrefix: 'ai-council',
});

// 5. OAuth Flows (Initiation & Callback): 30 requests per 15 minutes per IP
export const oauthRateLimiter = new SlidingWindowRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 30,
  keyPrefix: 'oauth',
});

// 6. Billing & Checkout: 20 order creation requests per 15 minutes per IP
export const billingRateLimiter = new SlidingWindowRateLimiter({
  windowMs: 15 * 60 * 1000,
  maxRequests: 20,
  keyPrefix: 'billing',
});

// 7. Payment Webhook Ingestion: 120 requests per minute per IP
export const webhookRateLimiter = new SlidingWindowRateLimiter({
  windowMs: 60 * 1000,
  maxRequests: 120,
  keyPrefix: 'webhook',
});
