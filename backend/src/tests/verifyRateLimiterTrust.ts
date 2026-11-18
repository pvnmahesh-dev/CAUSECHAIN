import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });
process.env.NODE_ENV = 'test';

import express, { Request, Response } from 'express';
import http from 'http';
import { AddressInfo } from 'net';
import { SlidingWindowRateLimiter } from '../middleware/rateLimiter';
import { resolveTrustProxy } from '../config/env';
import { errorHandler } from '../middleware/errorHandler';

/**
 * CAUSECHAIN Focused Security Test Suite:
 * Rate-Limiter IP Trust & Anti-Spoofing Verification
 */

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function assert(condition: boolean, testName: string, detail?: string): void {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`✅ PASS - ${testName} ${detail ? `(${detail})` : ''}`);
  } else {
    failedTests++;
    console.error(`❌ FAIL - ${testName} ${detail ? `(${detail})` : ''}`);
  }
}

export async function runRateLimiterTrustVerificationSuite(): Promise<boolean> {
  console.log('\n===============================================================');
  console.log('   CAUSECHAIN SECURITY AUDIT: RATE-LIMITER IP TRUST SUITE      ');
  console.log('===============================================================\n');

  // =========================================================================
  // 1. TRUST PROXY CONFIGURATION RESOLUTION INVARIANTS
  // =========================================================================
  console.log('--- 1. Trust Proxy Configuration Resolution Invariants ---');

  // 1.1 Default is false (direct socket IP, zero proxy trust)
  assert(
    resolveTrustProxy(undefined, 'development') === false &&
      resolveTrustProxy('', 'production') === false &&
      resolveTrustProxy('false', 'production') === false,
    '1.1 Unset, empty, or "false" resolves strictly to false (direct socket trust only)'
  );

  // 1.2 Prohibit blind trust proxy = true in production
  let blindTrustBlocked = false;
  try {
    resolveTrustProxy('true', 'production');
  } catch (err: any) {
    blindTrustBlocked = err.message.includes('FATAL');
  }
  assert(
    blindTrustBlocked,
    '1.2 TRUST_PROXY="true" strictly prohibited in production (prevents blind upstream trust)'
  );

  // 1.3 Permitted production proxy policies
  const loopbackPolicy = resolveTrustProxy('loopback', 'production');
  assert(
    loopbackPolicy === 'loopback',
    '1.3 Explicit "loopback" proxy policy permitted in production'
  );

  const hopCountPolicy = resolveTrustProxy('1', 'production');
  assert(
    hopCountPolicy === 1,
    '1.3 Explicit hop count "1" (single reverse proxy) permitted in production'
  );

  const cidrPolicy = resolveTrustProxy('10.0.0.0/8, 172.16.0.0/12', 'production');
  assert(
    Array.isArray(cidrPolicy) && cidrPolicy.length === 2 && cidrPolicy[0] === '10.0.0.0/8',
    '1.3 Explicit trusted CIDR ranges permitted in production'
  );

  // =========================================================================
  // 2. DIRECT CLIENT ANTI-SPOOFING VERIFICATION (trust proxy = false)
  // =========================================================================
  console.log('\n--- 2. Direct Client Anti-Spoofing Tests (trust proxy = false) ---');

  const directApp = express();
  directApp.set('trust proxy', false); // Direct client mode: ignore X-Forwarded-For

  const testLimiter = new SlidingWindowRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 3, // 3 requests max
    keyPrefix: 'test-direct',
  });

  directApp.post('/api/direct-login', testLimiter.middleware(), (req: Request, res: Response) => {
    res.status(200).json({ status: 'success', ip: req.ip });
  });
  directApp.use(errorHandler);

  let directServer: http.Server | null = null;
  let directBaseUrl = '';

  await new Promise<void>((resolve) => {
    const s = directApp.listen(0, '127.0.0.1', () => {
      directServer = s;
      const addr = s.address() as AddressInfo;
      directBaseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });

  try {
    // 2.1 First request with spoofed X-Forwarded-For header
    const spoof1 = await fetch(`${directBaseUrl}/api/direct-login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-For': '203.0.113.195', // Attacker attempts to forge IP
      },
    });
    const data1 = await spoof1.json();
    assert(spoof1.status === 200, '2.1 Request 1 succeeds');
    assert(
      data1.ip !== '203.0.113.195',
      '2.1 Express req.ip ignores spoofed X-Forwarded-For (returns actual socket address)'
    );

    // 2.2 Second request with different spoofed IP
    const spoof2 = await fetch(`${directBaseUrl}/api/direct-login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-For': '198.51.100.42', // Attacker switches spoofed IP
      },
    });
    assert(spoof2.status === 200, '2.2 Request 2 succeeds');

    // 2.3 Third request with another spoofed IP (reaching maxRequests = 3)
    const spoof3 = await fetch(`${directBaseUrl}/api/direct-login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-For': '192.0.2.1', // Another spoofed IP
      },
    });
    assert(spoof3.status === 200, '2.3 Request 3 succeeds');

    // 2.4 Fourth request with yet another spoofed IP must be BLOCKED (429)
    // The attacker attempted to evade rate limits by rotating X-Forwarded-For,
    // but the limiter correctly keyed on the real socket connection IP!
    const spoof4 = await fetch(`${directBaseUrl}/api/direct-login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-For': '10.99.99.99',
      },
    });
    const data4 = await spoof4.json();
    assert(
      spoof4.status === 429,
      '2.4 Request 4 blocked with HTTP 429 Too Many Requests (spoofed X-Forwarded-For failed to evade rate limiter)'
    );
    assert(
      data4.code === 'RATE_LIMIT_EXCEEDED',
      '2.4 Response returns RATE_LIMIT_EXCEEDED error code'
    );
    assert(
      spoof4.headers.get('Retry-After') !== null,
      '2.4 Response includes Retry-After header'
    );
  } finally {
    if (directServer) {
      await new Promise<void>((resolve) => (directServer as http.Server).close(() => resolve()));
    }
  }

  // =========================================================================
  // 3. TRUSTED PROXY CONFIGURATION (trust proxy = 'loopback')
  // =========================================================================
  console.log('\n--- 3. Trusted Reverse Proxy Tests (trust proxy = "loopback") ---');

  const proxyApp = express();
  proxyApp.set('trust proxy', 'loopback'); // Reverse proxy on loopback is trusted

  const proxyLimiter = new SlidingWindowRateLimiter({
    windowMs: 60 * 1000,
    maxRequests: 2,
    keyPrefix: 'test-proxy',
  });

  proxyApp.post('/api/proxy-login', proxyLimiter.middleware(), (req: Request, res: Response) => {
    res.status(200).json({ status: 'success', ip: req.ip });
  });
  // Reset route simulating successful login
  proxyApp.post('/api/proxy-login-success', (req: Request, res: Response) => {
    proxyLimiter.reset(req);
    res.status(200).json({ status: 'success', message: 'Limiter reset' });
  });
  proxyApp.use(errorHandler);

  let proxyServer: http.Server | null = null;
  let proxyBaseUrl = '';

  await new Promise<void>((resolve) => {
    const s = proxyApp.listen(0, '127.0.0.1', () => {
      proxyServer = s;
      const addr = s.address() as AddressInfo;
      proxyBaseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });

  try {
    // 3.1 Client A behind trusted proxy (IP 198.51.100.11)
    const clientA1 = await fetch(`${proxyBaseUrl}/api/proxy-login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-For': '198.51.100.11',
      },
    });
    const clientA1Data = await clientA1.json();
    assert(clientA1.status === 200, '3.1 Client A request 1 succeeds');
    assert(
      clientA1Data.ip === '198.51.100.11',
      '3.1 Express req.ip extracts client IP from trusted reverse proxy'
    );

    const clientA2 = await fetch(`${proxyBaseUrl}/api/proxy-login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-For': '198.51.100.11',
      },
    });
    assert(clientA2.status === 200, '3.1 Client A request 2 succeeds');

    // 3.2 Client A reaches limit and is blocked (3rd attempt)
    const clientA3 = await fetch(`${proxyBaseUrl}/api/proxy-login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-For': '198.51.100.11',
      },
    });
    assert(
      clientA3.status === 429,
      '3.2 Client A request 3 blocked with HTTP 429 Too Many Requests'
    );

    // 3.3 Independent Client B (IP 198.51.100.22) is NOT blocked
    const clientB1 = await fetch(`${proxyBaseUrl}/api/proxy-login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-For': '198.51.100.22',
      },
    });
    assert(
      clientB1.status === 200,
      '3.3 Independent Client B is not blocked by Client A rate limit'
    );

    // 3.4 Successful login resets rate limit for Client A
    await fetch(`${proxyBaseUrl}/api/proxy-login-success`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-For': '198.51.100.11',
      },
    });

    const clientAAfterReset = await fetch(`${proxyBaseUrl}/api/proxy-login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-For': '198.51.100.11',
      },
    });
    assert(
      clientAAfterReset.status === 200,
      '3.4 Successful login resets rate limiter bucket for client IP'
    );
  } finally {
    if (proxyServer) {
      await new Promise<void>((resolve) => (proxyServer as http.Server).close(() => resolve()));
    }
  }

  console.log('\n===============================================================');
  console.log(`   RATE-LIMITER TRUST SUITE COMPLETE: ${passedTests}/${totalTests} TESTS PASSED`);
  console.log('===============================================================\n');

  return failedTests === 0;
}

if (require.main === module) {
  runRateLimiterTrustVerificationSuite()
    .then((success) => process.exit(success ? 0 : 1))
    .catch((err) => {
      console.error('Unhandled suite error:', err);
      process.exit(1);
    });
}
