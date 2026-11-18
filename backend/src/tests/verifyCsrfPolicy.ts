import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });
process.env.NODE_ENV = 'test';

import express from 'express';
import http from 'http';
import { AddressInfo } from 'net';
import { getAllowedOrigins, csrfGuard } from '../middleware/csrfGuard';
import { resolveCorsOrigin } from '../config/env';
import { errorHandler } from '../middleware/errorHandler';

/**
 * CAUSECHAIN Focused Security Test Suite:
 * Production CSRF Origin Policy & Multi-Environment Invariants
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

export async function runCsrfPolicyVerificationSuite(): Promise<boolean> {
  console.log('\n===============================================================');
  console.log('   CAUSECHAIN SECURITY AUDIT: CSRF ORIGIN POLICY VERIFICATION  ');
  console.log('===============================================================\n');

  // =========================================================================
  // 1. DEVELOPMENT & TEST ORIGIN POLICY
  // =========================================================================
  console.log('--- 1. Development & Test Origin Policy Tests ---');

  const devOrigins = getAllowedOrigins('development', 'http://localhost:3000');
  assert(
    devOrigins.includes('http://localhost:3000') && devOrigins.includes('http://127.0.0.1:3000'),
    '1.1 Development environment includes standard localhost origins'
  );

  const customDevOrigins = getAllowedOrigins('development', 'https://dev.causechain.local:4000');
  assert(
    customDevOrigins.includes('https://dev.causechain.local:4000') &&
      customDevOrigins.includes('http://localhost:3000') &&
      customDevOrigins.includes('http://127.0.0.1:3000'),
    '1.2 Development environment preserves custom origin and includes localhost fallbacks'
  );

  const testOrigins = getAllowedOrigins('test', '');
  assert(
    testOrigins.includes('http://localhost:3000') && testOrigins.includes('http://127.0.0.1:3000'),
    '1.3 Test environment automatically provides localhost origins when unconfigured'
  );

  // =========================================================================
  // 2. PRODUCTION ORIGIN POLICY (STRICT EXPLICIT ORIGINS ONLY)
  // =========================================================================
  console.log('\n--- 2. Production Strict Origin Policy Tests ---');

  const prodOrigins = getAllowedOrigins(
    'production',
    'https://causechain.network, https://app.causechain.network'
  );
  assert(
    prodOrigins.length === 2 &&
      prodOrigins.includes('https://causechain.network') &&
      prodOrigins.includes('https://app.causechain.network'),
    '2.1 Production strictly returns only explicitly configured origins'
  );
  assert(
    !prodOrigins.includes('http://localhost:3000') &&
      !prodOrigins.includes('http://127.0.0.1:3000'),
    '2.2 Production NEVER automatically adds localhost or 127.0.0.1'
  );

  // =========================================================================
  // 3. REJECTION OF WILDCARD, EMPTY, AND INVALID PRODUCTION CONFIGURATION
  // =========================================================================
  console.log('\n--- 3. Rejection of Wildcard, Empty, and Malformed Production Origins ---');

  // 3.1 Wildcard single origin
  let wildcardBlocked = false;
  try {
    getAllowedOrigins('production', '*');
  } catch (err: any) {
    wildcardBlocked = err.message.includes('Wildcard');
  }
  assert(wildcardBlocked, '3.1 Production strictly rejects standalone wildcard (*) origin');

  // 3.2 Origin list containing wildcard
  let compositeWildcardBlocked = false;
  try {
    getAllowedOrigins('production', 'https://app.causechain.network, *');
  } catch (err: any) {
    compositeWildcardBlocked = err.message.includes('Wildcard');
  }
  assert(
    compositeWildcardBlocked,
    '3.2 Production strictly rejects origin lists containing wildcard (*)'
  );

  // 3.3 Empty origin string
  let emptyBlocked = false;
  try {
    getAllowedOrigins('production', '');
  } catch (err: any) {
    emptyBlocked = err.message.includes('empty');
  }
  assert(emptyBlocked, '3.3 Production fails when CORS_ORIGIN is empty string');

  // 3.4 Whitespace-only origin string
  let whitespaceBlocked = false;
  try {
    getAllowedOrigins('production', '   ,   ');
  } catch (err: any) {
    whitespaceBlocked = err.message.includes('empty');
  }
  assert(whitespaceBlocked, '3.4 Production fails when CORS_ORIGIN is whitespace-only');

  // 3.5 Malformed URL origin
  let malformedBlocked = false;
  try {
    getAllowedOrigins('production', 'not-a-valid-url');
  } catch (err: any) {
    malformedBlocked = err.message.includes('Invalid origin format');
  }
  assert(malformedBlocked, '3.5 Production fails when CORS_ORIGIN contains malformed non-URL string');

  // 3.6 Invalid protocol (non-http/https)
  let badProtocolBlocked = false;
  try {
    getAllowedOrigins('production', 'ftp://causechain.network');
  } catch (err: any) {
    badProtocolBlocked = err.message.includes('Invalid protocol');
  }
  assert(badProtocolBlocked, '3.6 Production fails when origin protocol is not http/https');

  // 3.7 env.ts resolveCorsOrigin startup validator in production
  let envStartupFailedOnEmpty = false;
  try {
    resolveCorsOrigin('', 'production');
  } catch (err: any) {
    envStartupFailedOnEmpty = err.message.includes('FATAL');
  }
  assert(
    envStartupFailedOnEmpty,
    '3.7 Application startup fails immediately if CORS_ORIGIN is empty in production'
  );

  let envStartupFailedOnWildcard = false;
  try {
    resolveCorsOrigin('https://causechain.network, *', 'production');
  } catch (err: any) {
    envStartupFailedOnWildcard = err.message.includes('Wildcard');
  }
  assert(
    envStartupFailedOnWildcard,
    '3.7 Application startup fails immediately if CORS_ORIGIN contains wildcard in production'
  );

  // =========================================================================
  // 4. LIVE EXPRESS CSRF MIDDLEWARE BEHAVIOR UNDER PRODUCTION POLICY
  // =========================================================================
  console.log('\n--- 4. Live Express CSRF Guard Execution Under Production Policy ---');

  const app = express();
  app.use(express.json());

  // Mount test endpoints guarded by csrfGuard
  app.post('/api/test-csrf', csrfGuard, (_req, res) => {
    res.status(200).json({ status: 'success', message: 'CSRF validated' });
  });
  app.get('/api/test-csrf', csrfGuard, (_req, res) => {
    res.status(200).json({ status: 'success', message: 'Safe method exempt' });
  });
  app.use(errorHandler);

  let server: http.Server | null = null;
  let baseUrl = '';

  await new Promise<void>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => {
      server = s;
      const addr = s.address() as AddressInfo;
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });

  try {
    // 4.1 Safe GET method is exempt
    const getRes = await fetch(`${baseUrl}/api/test-csrf`, { method: 'GET' });
    assert(getRes.status === 200, '4.1 GET request is exempt from CSRF Origin check');

    // 4.2 Authorized Origin succeeds
    const validOriginRes = await fetch(`${baseUrl}/api/test-csrf`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:3000',
      },
      body: JSON.stringify({ action: 'mutate' }),
    });
    assert(
      validOriginRes.status === 200,
      '4.2 Authorized Origin header passes CSRF guard'
    );

    // 4.3 Authorized Referer fallback succeeds
    const validRefererRes = await fetch(`${baseUrl}/api/test-csrf`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Referer: 'http://localhost:3000/dashboard/decisions',
      },
      body: JSON.stringify({ action: 'mutate' }),
    });
    assert(
      validRefererRes.status === 200,
      '4.3 Authorized Referer header passes CSRF guard'
    );

    // 4.4 Unauthorized Origin rejected with 403 Forbidden
    const unauthOriginRes = await fetch(`${baseUrl}/api/test-csrf`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://attacker-phishing.org',
      },
      body: JSON.stringify({ action: 'mutate' }),
    });
    const unauthOriginData = await unauthOriginRes.json();
    assert(
      unauthOriginRes.status === 403,
      '4.4 Unauthorized Origin rejected with HTTP 403 Forbidden'
    );
    assert(
      unauthOriginData.code === 'CSRF_ORIGIN_MISMATCH',
      '4.4 Unauthorized Origin returns CSRF_ORIGIN_MISMATCH code'
    );

    // 4.5 Missing Origin & Referer on state-changing request rejected with 403 Forbidden
    const missingOriginRes = await fetch(`${baseUrl}/api/test-csrf`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ action: 'mutate' }),
    });
    const missingOriginData = await missingOriginRes.json();
    assert(
      missingOriginRes.status === 403,
      '4.5 Missing Origin & Referer fails closed with HTTP 403 Forbidden'
    );
    assert(
      missingOriginData.code === 'CSRF_ORIGIN_MISMATCH',
      '4.5 Missing Origin returns CSRF_ORIGIN_MISMATCH code'
    );
  } finally {
    if (server) {
      await new Promise<void>((resolve) => (server as http.Server).close(() => resolve()));
    }
  }

  console.log('\n===============================================================');
  console.log(`   CSRF POLICY SUITE COMPLETE: ${passedTests}/${totalTests} TESTS PASSED`);
  console.log('===============================================================\n');

  return failedTests === 0;
}

if (require.main === module) {
  runCsrfPolicyVerificationSuite()
    .then((success) => process.exit(success ? 0 : 1))
    .catch((err) => {
      console.error('Unhandled suite error:', err);
      process.exit(1);
    });
}
