/**
 * CAUSECHAIN: PRODUCTION API URL FAIL-FAST CONFIGURATION TEST SUITE
 *
 * Verifies:
 * 1. Production mandates explicitly configured NEXT_PUBLIC_API_URL.
 * 2. Missing, empty, or whitespace-only URL throws a fatal Error in production.
 * 3. Malformed URL strings throw a fatal Error in production.
 * 4. Insecure HTTP protocol throws a fatal Error in production.
 * 5. Loopback hostnames (localhost, 127.0.0.1, ::1, 0.0.0.0) throw a fatal Error in production.
 * 6. Valid HTTPS production URLs succeed and return normalized origins.
 * 7. Development/Test environments safely permit localhost defaults.
 * 8. Error messages never leak credentials or internal secrets.
 * 9. REST ApiClient and SSE streaming share the identical resolved origin.
 */

import { resolveApiUrl } from '../lib/config/apiUrl';
import { ApiClient } from '../lib/auth/apiClient';
import { generateCsp } from '../../next.config';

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

function assertThrows(
  fn: () => void,
  expectedPattern: RegExp,
  testName: string,
  detail?: string
): void {
  totalTests++;
  try {
    fn();
    failedTests++;
    console.error(`❌ FAIL - ${testName} (Expected exception matching ${expectedPattern}, but none was thrown)`);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (expectedPattern.test(msg)) {
      passedTests++;
      console.log(`✅ PASS - ${testName} ${detail ? `(${detail})` : ''}`);
    } else {
      failedTests++;
      console.error(`❌ FAIL - ${testName} (Caught unexpected error message: "${msg}")`);
    }
  }
}

function setEnv(key: string, val: string | undefined): void {
  const envMap = process.env as Record<string, string | undefined>;
  if (val === undefined) {
    delete envMap[key];
  } else {
    envMap[key] = val;
  }
}

async function runApiUrlTestSuite(): Promise<boolean> {
  const originalEnvApiUrl = process.env.NEXT_PUBLIC_API_URL;
  delete process.env.NEXT_PUBLIC_API_URL;

  console.log('\n===============================================================');
  console.log('   CAUSECHAIN: PRODUCTION API URL FAIL-FAST CONFIGURATION TEST ');
  console.log('===============================================================\n');

  // -------------------------------------------------------------------------
  // SECTION 1: PRODUCTION FAIL-FAST ENFORCEMENT
  // -------------------------------------------------------------------------
  console.log('--- Section 1: Production Fail-Fast Validation ---');

  // 1.1 Missing URL in production throws
  assertThrows(
    () => resolveApiUrl(undefined, 'production'),
    /FATAL: NEXT_PUBLIC_API_URL is required in production and cannot be empty/,
    '1.1 Missing NEXT_PUBLIC_API_URL in production throws fatal error',
    'Fail-fast on undefined'
  );

  // 1.2 Empty string in production throws
  assertThrows(
    () => resolveApiUrl('', 'production'),
    /FATAL: NEXT_PUBLIC_API_URL is required in production and cannot be empty/,
    '1.2 Empty NEXT_PUBLIC_API_URL in production throws fatal error',
    'Fail-fast on empty string'
  );

  // 1.3 Whitespace-only string in production throws
  assertThrows(
    () => resolveApiUrl('   \t\n  ', 'production'),
    /FATAL: NEXT_PUBLIC_API_URL is required in production and cannot be empty/,
    '1.3 Whitespace-only NEXT_PUBLIC_API_URL in production throws fatal error',
    'Fail-fast on whitespace'
  );

  // 1.4 Malformed URL in production throws
  assertThrows(
    () => resolveApiUrl('not-a-valid-url', 'production'),
    /FATAL: NEXT_PUBLIC_API_URL format is malformed/,
    '1.4 Malformed URL string in production throws fatal error',
    'Strict URL syntax enforcement'
  );

  // 1.5 Insecure HTTP protocol in production throws
  assertThrows(
    () => resolveApiUrl('http://api.causechain.org', 'production'),
    /FATAL: Insecure NEXT_PUBLIC_API_URL protocol 'http:'. Production mandates 'https:'/,
    '1.5 Insecure HTTP protocol in production throws fatal error',
    'Rejects unencrypted HTTP'
  );

  // 1.6 Localhost in production throws (HTTP)
  assertThrows(
    () => resolveApiUrl('http://localhost:5000', 'production'),
    /FATAL: Insecure NEXT_PUBLIC_API_URL protocol 'http:'/,
    '1.6 http://localhost:5000 in production throws fatal error',
    'Blocks development fallback in production'
  );

  // 1.7 Localhost in production throws (even if HTTPS)
  assertThrows(
    () => resolveApiUrl('https://localhost:5000', 'production'),
    /FATAL: Production NEXT_PUBLIC_API_URL cannot target loopback\/localhost \('localhost'\)/,
    '1.7 https://localhost:5000 in production throws fatal error',
    'Blocks localhost domain under HTTPS'
  );

  // 1.8 IPv4 loopback (127.0.0.1) in production throws
  assertThrows(
    () => resolveApiUrl('https://127.0.0.1:5000', 'production'),
    /FATAL: Production NEXT_PUBLIC_API_URL cannot target loopback\/localhost \('127.0.0.1'\)/,
    '1.8 https://127.0.0.1 in production throws fatal error',
    'Blocks IPv4 loopback under HTTPS'
  );

  // 1.9 IPv6 loopback (::1) in production throws
  assertThrows(
    () => resolveApiUrl('https://[::1]:5000', 'production'),
    /FATAL: Production NEXT_PUBLIC_API_URL cannot target loopback\/localhost \('\[::1\]'\)/,
    '1.9 https://[::1] in production throws fatal error',
    'Blocks IPv6 loopback'
  );

  // 1.10 Local pseudo-domains (.local / .localhost) in production throw
  assertThrows(
    () => resolveApiUrl('https://api.internal.local', 'production'),
    /FATAL: Production NEXT_PUBLIC_API_URL cannot target loopback\/localhost/,
    '1.10 .local mDNS pseudo-domains in production throw fatal error',
    'Blocks mDNS / local domain targets'
  );

  // 1.11 Embedded credentials (user:pass) in production throw
  assertThrows(
    () => resolveApiUrl('https://admin:secret123@api.causechain.org', 'production'),
    /FATAL: Embedded credentials \(user:pass\) are strictly prohibited/,
    '1.11 Embedded credentials in production throw fatal error',
    'Rejects username and password in API URL'
  );

  // 1.12 Query strings in production throw
  assertThrows(
    () => resolveApiUrl('https://api.causechain.org?version=v1&env=prod', 'production'),
    /FATAL: Query strings and hash fragments are prohibited/,
    '1.12 Query strings in production throw fatal error',
    'Rejects search parameters on base URL'
  );

  // 1.13 Hash fragments in production throw
  assertThrows(
    () => resolveApiUrl('https://api.causechain.org#docket-feed', 'production'),
    /FATAL: Query strings and hash fragments are prohibited/,
    '1.13 Hash fragments in production throw fatal error',
    'Rejects URL hash fragments'
  );

  // 1.14 Unsupported protocols (ftp:, ws:, javascript:) in production throw
  assertThrows(
    () => resolveApiUrl('ftp://api.causechain.org', 'production'),
    /FATAL: Insecure NEXT_PUBLIC_API_URL protocol 'ftp:'/,
    '1.14 Unsupported protocol (ftp:) in production throws fatal error',
    'Strict protocol allowlist (https: only)'
  );
  assertThrows(
    () => resolveApiUrl('ws://api.causechain.org', 'production'),
    /FATAL: Insecure NEXT_PUBLIC_API_URL protocol 'ws:'/,
    '1.15 Unsupported protocol (ws:) in production throws fatal error',
    'Rejects WebSocket protocol directly in API base URL'
  );

  // -------------------------------------------------------------------------
  // SECTION 2: VALID PRODUCTION CONFIGURATIONS
  // -------------------------------------------------------------------------
  console.log('\n--- Section 2: Valid Production URL Normalization ---');

  // 2.1 Standard HTTPS production URL accepted
  const prodUrl1 = resolveApiUrl('https://api.causechain.org', 'production');
  assert(
    prodUrl1 === 'https://api.causechain.org',
    '2.1 Valid HTTPS production URL accepted',
    'Normalized to https://api.causechain.org'
  );

  // 2.2 HTTPS URL with trailing slash stripped
  const prodUrl2 = resolveApiUrl('https://api.causechain.org/', 'production');
  assert(
    prodUrl2 === 'https://api.causechain.org',
    '2.2 HTTPS URL with trailing slash normalized',
    'Trailing slash stripped'
  );

  // 2.3 HTTPS URL with custom non-standard port accepted
  const prodUrl3 = resolveApiUrl('https://gateway.causechain.io:8443', 'production');
  assert(
    prodUrl3 === 'https://gateway.causechain.io:8443',
    '2.3 Valid HTTPS URL with custom port accepted',
    'Port retained'
  );

  // 2.4 HTTPS URL with configured base path preserved and normalized
  const prodUrl4 = resolveApiUrl('https://api.causechain.org/v1/api/', 'production');
  assert(
    prodUrl4 === 'https://api.causechain.org/v1/api',
    '2.4 Configured base path preserved with trailing slash stripped',
    'Base path: /v1/api'
  );

  // -------------------------------------------------------------------------
  // SECTION 3: DEVELOPMENT & TEST ENVIRONMENT PRESERVATION
  // -------------------------------------------------------------------------
  console.log('\n--- Section 3: Development & Test Environment Preservation ---');

  // 3.1 Development with undefined URL falls back safely to http://localhost:5000
  const devDefault = resolveApiUrl(undefined, 'development');
  assert(
    devDefault === 'http://localhost:5000',
    '3.1 Development environment without URL safely defaults to http://localhost:5000',
    'Local developer DX preserved'
  );

  // 3.2 Development with empty string falls back safely to http://localhost:5000
  const devEmpty = resolveApiUrl('', 'development');
  assert(
    devEmpty === 'http://localhost:5000',
    '3.2 Development environment with empty string defaults to http://localhost:5000',
    'Safe dev fallback'
  );

  // 3.3 Development with custom localhost URL preserves it
  const devCustom = resolveApiUrl('http://127.0.0.1:8080', 'development');
  assert(
    devCustom === 'http://127.0.0.1:8080',
    '3.3 Development environment preserves custom loopback port',
    'Custom dev port accepted'
  );

  // 3.4 Test environment defaults safely to http://localhost:5000
  const testDefault = resolveApiUrl(undefined, 'test');
  assert(
    testDefault === 'http://localhost:5000',
    '3.4 Test environment without URL safely defaults to http://localhost:5000',
    'Deterministic test default'
  );

  // -------------------------------------------------------------------------
  // SECTION 4: CLIENT INTEGRATION & ORIGIN ALIGNMENT
  // -------------------------------------------------------------------------
  console.log('\n--- Section 4: Client Integration & Zero Secret Leakage ---');

  // 4.1 ApiClient instance resolves baseUrl via resolveApiUrl
  const prevEnv = process.env.NODE_ENV;
  const prevUrl = process.env.NEXT_PUBLIC_API_URL;
  try {
    setEnv('NODE_ENV', 'production');
    setEnv('NEXT_PUBLIC_API_URL', 'https://api.causechain.org');

    const client = new ApiClient();
    assert(
      client.getBaseUrl() === 'https://api.causechain.org',
      '4.1 ApiClient initializes with validated production API origin',
      'Origin: https://api.causechain.org'
    );
  } finally {
    setEnv('NODE_ENV', prevEnv);
    setEnv('NEXT_PUBLIC_API_URL', prevUrl);
  }

  // 4.2 Error message does not leak secrets or credentials
  let caughtErrorMsg = '';
  try {
    resolveApiUrl('http://user:SecretPassword123@localhost:5000', 'production');
  } catch (err: unknown) {
    caughtErrorMsg = err instanceof Error ? err.message : String(err);
  }
  assert(
    !caughtErrorMsg.includes('SecretPassword123'),
    '4.2 Error messages sanitize credentials and omit sensitive tokens',
    'Zero credential leakage'
  );

  // 4.3 REST client and SSE streaming origin alignment
  const savedEnvNode = process.env.NODE_ENV;
  const savedEnvUrl = process.env.NEXT_PUBLIC_API_URL;
  try {
    setEnv('NODE_ENV', 'production');
    setEnv('NEXT_PUBLIC_API_URL', 'https://api.causechain.org');

    const restClient = new ApiClient();
    const restBaseUrl = restClient.getBaseUrl();
    const resolvedOrigin = resolveApiUrl();

    assert(
      restBaseUrl === resolvedOrigin && restBaseUrl === 'https://api.causechain.org',
      '4.3 REST ApiClient and SSE streaming share identical validated origin',
      `REST: ${restBaseUrl} | Origin: ${resolvedOrigin}`
    );
  } finally {
    setEnv('NODE_ENV', savedEnvNode);
    setEnv('NEXT_PUBLIC_API_URL', savedEnvUrl);
  }

  // 4.4 Production CSP generateCsp incorporates validated API origin without localhost
  try {
    setEnv('NODE_ENV', 'production');
    setEnv('NEXT_PUBLIC_API_URL', 'https://api.causechain.org');

    const prodCsp = generateCsp();
    const hasOrigin = prodCsp.includes("connect-src 'self' https://api.causechain.org");
    const hasLocalhost = prodCsp.includes('localhost') || prodCsp.includes('127.0.0.1');

    assert(
      hasOrigin && !hasLocalhost,
      '4.4 Production CSP incorporates validated API origin and excludes localhost',
      'connect-src contains validated domain only'
    );
  } finally {
    setEnv('NODE_ENV', savedEnvNode);
    setEnv('NEXT_PUBLIC_API_URL', savedEnvUrl);
  }

  // 4.5 Production CSP generateCsp throws fatal error when NEXT_PUBLIC_API_URL is missing
  try {
    setEnv('NODE_ENV', 'production');
    setEnv('NEXT_PUBLIC_API_URL', undefined);

    let threwOnMissing = false;
    try {
      generateCsp();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      threwOnMissing = /NEXT_PUBLIC_API_URL is required in production/.test(msg);
    }

    assert(
      threwOnMissing,
      '4.5 Production CSP generateCsp fails fast when NEXT_PUBLIC_API_URL is missing',
      'Fatal build error enforced'
    );
  } finally {
    setEnv('NODE_ENV', savedEnvNode);
    setEnv('NEXT_PUBLIC_API_URL', savedEnvUrl);
  }

  // 4.6 Production CSP generateCsp throws fatal error on loopback/localhost URL
  try {
    setEnv('NODE_ENV', 'production');
    setEnv('NEXT_PUBLIC_API_URL', 'http://localhost:5000');

    let threwOnLocalhost = false;
    try {
      generateCsp();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      threwOnLocalhost = /Insecure NEXT_PUBLIC_API_URL protocol|Production NEXT_PUBLIC_API_URL cannot target loopback/.test(
        msg
      );
    }

    assert(
      threwOnLocalhost,
      '4.6 Production CSP generateCsp fails fast on localhost API URL',
      'Rejects localhost in production build'
    );
  } finally {
    setEnv('NODE_ENV', savedEnvNode);
    setEnv('NEXT_PUBLIC_API_URL', savedEnvUrl);
  }

  // 4.7 Configured base path is handled consistently by ApiClient and CSP
  try {
    setEnv('NODE_ENV', 'production');
    setEnv('NEXT_PUBLIC_API_URL', 'https://api.causechain.org/v1/custom-base');

    const clientWithBasePath = new ApiClient();
    const resolvedWithBasePath = resolveApiUrl();
    const cspWithBasePath = generateCsp();

    assert(
      clientWithBasePath.getBaseUrl() === 'https://api.causechain.org/v1/custom-base' &&
      resolvedWithBasePath === 'https://api.causechain.org/v1/custom-base',
      '4.7 ApiClient and resolveApiUrl preserve custom base path consistently',
      'Base path: /v1/custom-base'
    );

    assert(
      cspWithBasePath.includes("connect-src 'self' https://api.causechain.org"),
      '4.8 Production CSP extracts valid origin from URL with base path',
      'CSP origin: https://api.causechain.org'
    );
  } finally {
    setEnv('NODE_ENV', savedEnvNode);
    setEnv('NEXT_PUBLIC_API_URL', savedEnvUrl);
  }

  if (originalEnvApiUrl !== undefined) {
    process.env.NEXT_PUBLIC_API_URL = originalEnvApiUrl;
  }

  // -------------------------------------------------------------------------
  // SUMMARY
  // -------------------------------------------------------------------------
  console.log('\n===============================================================');
  console.log(`API URL SUITE: ${totalTests} Total | ${passedTests} Passed | ${failedTests} Failed`);
  console.log('===============================================================\n');

  if (failedTests > 0) {
    throw new Error(`API URL configuration suite failed with ${failedTests} failing assertion(s).`);
  }
  return true;
}

if (require.main === module) {
  runApiUrlTestSuite()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
