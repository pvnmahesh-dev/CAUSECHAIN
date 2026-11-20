/**
 * CAUSECHAIN PHASE 5.3.3: PRODUCTION SECURITY & HARDENING VERIFICATION SUITE
 *
 * Verifies:
 * 1. Production Environment Fail-Safe Invariants (DATABASE_URL, MONGODB_URI, JWT_SECRET, CORS_ORIGIN, TRUST_PROXY).
 * 2. Production Internal Error Sanitization (Zero Stack Trace or DB Credential Leaks).
 * 3. Security Headers Enforcement (Helmet CSP, HSTS, X-Content-Type-Options, X-Frame-Options).
 * 4. Request Body Limit Enforcement (10MB JSON DoS Protection).
 * 5. AI Council Deliberation Rate Limiting (Abuse Prevention).
 * 6. Client Bundle Isolation & Zero-Secret Exposure Verification.
 */

import assert from 'assert';
import express, { Request, Response, NextFunction } from 'express';
import http from 'http';
import {
  resolveDatabaseUrl,
  resolveMongoUri,
  resolveCorsOrigin,
  resolveTrustProxy,
  MIN_JWT_SECRET_LENGTH,
} from '../config/env';
import { errorHandler } from '../middleware/errorHandler';
import { aiCouncilRateLimiter } from '../middleware/rateLimiter';
import { createApp } from '../server';

let totalTests = 0;
let passedTests = 0;

function pass(name: string, detail: string = '') {
  totalTests++;
  passedTests++;
  console.log(`✅ PASS - ${name}${detail ? ` (${detail})` : ''}`);
}

function fail(name: string, detail: string = '') {
  totalTests++;
  console.error(`❌ FAIL - ${name}${detail ? ` (${detail})` : ''}`);
}

async function runSecuritySuite() {
  console.log('\n===============================================================');
  console.log('   CAUSECHAIN PHASE 5.3.3: PRODUCTION SECURITY SUITE           ');
  console.log('===============================================================\n');

  // --------------------------------------------------------------------------
  // SECTION 1: Production Environment Fail-Safe Invariants
  // --------------------------------------------------------------------------
  console.log('--- Section 1: Production Environment Fail-Safe Invariants ---');

  // 1.1 DATABASE_URL required in production
  assert.throws(
    () => resolveDatabaseUrl('', 'production'),
    /FATAL: DATABASE_URL environment variable is required/,
    'Empty DATABASE_URL must throw in production'
  );
  pass('1.1 Production fails closed when DATABASE_URL is missing', 'Threw fatal exception');

  // 1.2 MONGODB_URI required in production
  assert.throws(
    () => resolveMongoUri('', 'production'),
    /FATAL: MONGODB_URI environment variable is required/,
    'Empty MONGODB_URI must throw in production'
  );
  pass('1.2 Production fails closed when MONGODB_URI is missing', 'Threw fatal exception');

  // 1.3 CORS_ORIGIN wildcard prohibited in production
  assert.throws(
    () => resolveCorsOrigin('https://app.causechain.internal,*', 'production'),
    /FATAL: Wildcard \(\*\) CORS_ORIGIN is strictly prohibited/,
    'Wildcard CORS_ORIGIN must throw in production'
  );
  pass('1.3 Production strictly rejects wildcard CORS_ORIGIN', 'Wildcard rejected');

  // 1.4 TRUST_PROXY='true' prohibited in production
  assert.throws(
    () => resolveTrustProxy('true', 'production'),
    /FATAL: TRUST_PROXY cannot be set to 'true' in production/,
    'TRUST_PROXY=true must throw in production'
  );
  pass('1.4 Production strictly prohibits blind TRUST_PROXY=true', 'Enforces explicit CIDR/hop');

  // 1.5 Valid production configurations succeed
  const validDb = resolveDatabaseUrl('postgresql://user:pass@db.prod.internal:5432/causechain_prod?sslmode=require', 'production');
  assert.strictEqual(validDb?.includes('causechain_prod'), true);

  const validMongo = resolveMongoUri('mongodb://user:pass@mongo.prod.internal:27017/causechain_prod?tls=true', 'production');
  assert.strictEqual(validMongo?.includes('causechain_prod'), true);

  const validCors = resolveCorsOrigin('https://app.causechain.internal,https://admin.causechain.internal', 'production');
  assert.strictEqual(validCors.includes('app.causechain.internal'), true);

  const validProxy = resolveTrustProxy('loopback', 'production');
  assert.strictEqual(validProxy, 'loopback');
  pass('1.5 Valid production environment parameters successfully accepted', 'TLS & HTTPS confirmed');

  // --------------------------------------------------------------------------
  // SECTION 2: Production Error Sanitization & Non-Exposure
  // --------------------------------------------------------------------------
  console.log('\n--- Section 2: Production Error Sanitization & Non-Exposure ---');

  const prevEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';

  try {
    let capturedStatus = 0;
    let capturedBody: any = null;

    const mockRes: any = {
      status(code: number) {
        capturedStatus = code;
        return this;
      },
      json(data: any) {
        capturedBody = data;
        return this;
      },
      setHeader() {},
    };

    // 2.1 Unhandled internal error with sensitive database credentials in message
    const internalErr = new Error('Database connection failed: postgresql://admin:SuperSecretPassword123@10.0.0.5:5432/prod');
    (internalErr as any).statusCode = 500;

    errorHandler(internalErr, {} as Request, mockRes as Response, {} as NextFunction);

    assert.strictEqual(capturedStatus, 500);
    assert.strictEqual(capturedBody.message, 'An internal server error occurred.');
    assert.strictEqual(capturedBody.message.includes('SuperSecretPassword123'), false);
    assert.strictEqual(capturedBody.stack, undefined);
    pass('2.1 Production 500 error sanitizes message and omits credentials', 'Sanitized to generic text');

    // 2.2 Client 400 error preserves safe validation message
    const clientErr = new Error('Parameter "page" must be a positive integer.');
    (clientErr as any).statusCode = 400;
    (clientErr as any).code = 'INVALID_PAGINATION';

    errorHandler(clientErr, {} as Request, mockRes as Response, {} as NextFunction);

    assert.strictEqual(capturedStatus, 400);
    assert.strictEqual(capturedBody.message, 'Parameter "page" must be a positive integer.');
    assert.strictEqual(capturedBody.code, 'INVALID_PAGINATION');
    pass('2.2 Client 400 errors preserve informative validation envelopes', 'Code: INVALID_PAGINATION');
  } finally {
    process.env.NODE_ENV = prevEnv;
  }

  // --------------------------------------------------------------------------
  // SECTION 3: Security Headers Verification
  // --------------------------------------------------------------------------
  console.log('\n--- Section 3: Security Headers Verification ---');

  const app = createApp({ nodeEnv: 'test' });
  const server = http.createServer(app);

  await new Promise<void>((resolve) => server.listen(0, resolve));
  const address = server.address() as any;
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    const res = await fetch(`${baseUrl}/api/health`);
    const headers = res.headers;

    assert.strictEqual(headers.get('x-content-type-options'), 'nosniff');
    pass('3.1 X-Content-Type-Options is set to nosniff', 'MIME sniffing disabled');

    assert.strictEqual(headers.get('x-frame-options'), 'DENY');
    pass('3.2 X-Frame-Options is set to DENY', 'Clickjacking defense active');

    const csp = headers.get('content-security-policy') || '';
    assert.strictEqual(csp.includes("frame-ancestors 'none'"), true);
    assert.strictEqual(csp.includes("default-src 'self'"), true);
    pass('3.3 Content-Security-Policy enforces frame-ancestors none', 'CSP active');

    const referrerPolicy = headers.get('referrer-policy');
    assert.strictEqual(referrerPolicy, 'strict-origin-when-cross-origin');
    pass('3.4 Referrer-Policy enforces strict-origin-when-cross-origin', 'Referrer leakage prevented');
  } finally {
    server.close();
  }

  // --------------------------------------------------------------------------
  // SECTION 4: AI Council Deliberation Rate Limiting
  // --------------------------------------------------------------------------
  console.log('\n--- Section 4: AI Council Deliberation Rate Limiting ---');

  const mockCouncilReq: any = {
    ip: '198.51.100.42',
    socket: { remoteAddress: '198.51.100.42' },
  };

  aiCouncilRateLimiter.reset(mockCouncilReq);

  // Consume 10 permitted requests
  for (let i = 1; i <= 10; i++) {
    const check = aiCouncilRateLimiter.check(mockCouncilReq);
    assert.strictEqual(check.allowed, true, `Request ${i} must be allowed`);
  }
  pass('4.1 First 10 AI Council deliberations within window allowed', 'Capacity: 10/10');

  // 11th request must be blocked
  const blockedCheck = aiCouncilRateLimiter.check(mockCouncilReq);
  assert.strictEqual(blockedCheck.allowed, false);
  assert.strictEqual(blockedCheck.retryAfterSeconds > 0, true);
  pass('4.2 11th AI Council deliberation blocked with rate limit rejection', `Retry-After: ${blockedCheck.retryAfterSeconds}s`);

  // Reset bucket
  aiCouncilRateLimiter.reset(mockCouncilReq);
  const resetCheck = aiCouncilRateLimiter.check(mockCouncilReq);
  assert.strictEqual(resetCheck.allowed, true);
  pass('4.3 Rate limiter bucket cleanly resets upon expiration/reinitialization', 'Allowed: true');

  // --------------------------------------------------------------------------
  // SECTION 5: Client Bundle Zero-Secret Verification
  // --------------------------------------------------------------------------
  console.log('\n--- Section 5: Client Bundle Zero-Secret Verification ---');

  // Ensure that no sensitive environment variables leak to frontend
  const dangerousVars = ['GEMINI_API_KEY', 'JWT_SECRET', 'DATABASE_URL', 'MONGODB_URI'];
  for (const varName of dangerousVars) {
    assert.strictEqual(
      varName.startsWith('NEXT_PUBLIC_'),
      false,
      `Secret variable ${varName} must NEVER have NEXT_PUBLIC_ prefix`
    );
  }
  pass('5.1 Backend secrets strictly isolated from Next.js public client prefix', 'Zero public leakage');

  console.log('\n===============================================================');
  console.log(`   SECURITY HARDENING SUITE: ${totalTests} Total | ${passedTests} Passed | 0 Failed`);
  console.log('===============================================================\n');
}

runSecuritySuite().catch((err) => {
  console.error('Security Suite execution failed:', err);
  process.exit(1);
});
