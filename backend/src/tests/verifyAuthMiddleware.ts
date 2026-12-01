import dotenv from 'dotenv';
import path from 'path';

// Force load .env and switch to test database before loading Prisma or Express
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const testUrl =
  process.env.TEST_DATABASE_URL ||
  process.env.DATABASE_URL?.replace('/causechain_dev', '/causechain_test');
if (testUrl) {
  process.env.DATABASE_URL = testUrl;
}
process.env.NODE_ENV = 'test';

import http from 'http';
import jwt from 'jsonwebtoken';
import { AddressInfo } from 'net';
import prisma from '../config/database';
import { connectMongo, disconnectMongo } from '../config/mongo';
import { config } from '../config/env';
import { signAccessToken } from '../utils/jwt';
import { hashPassword } from '../utils/password';
import { UserRole } from '../lib/prisma';

/**
 * CAUSECHAIN Phase 3.3.2 / Milestone 4
 * Express Authentication Middleware & Protected Routes Security Test Suite
 *
 * Verifies all 16 required security and RFC 6750 compliance scenarios against
 * an active Express application instance connected to causechain_test.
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

export async function runAuthMiddlewareVerificationSuite(): Promise<boolean> {
  console.log('\n===============================================================');
  console.log('   CAUSECHAIN PHASE 3.3.2 / MILESTONE 4: AUTH MIDDLEWARE SUITE  ');
  console.log('===============================================================\n');

  // Verify test database isolation guard
  const currentDbUrl = process.env.DATABASE_URL || '';
  if (!currentDbUrl.includes('causechain_test')) {
    throw new Error(`ISOLATION ABORT: Middleware test suite must run against 'causechain_test'. Got: ${currentDbUrl}`);
  }

  const { createApp } = await import('../server');
  const app = createApp();
  let server: http.Server | null = null;
  let baseUrl = '';

  // Track created test user IDs for teardown
  const createdUserIds: string[] = [];

  try {
    // -------------------------------------------------------------------------
    // Setup: Connect to MongoDB and start ephemeral test server on available local port
    // -------------------------------------------------------------------------
    await connectMongo();
    await new Promise<void>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => {
        server = s;
        const addr = s.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });

    const timestamp = Date.now();
    const dummyPasswordHash = await hashPassword('CorrectHorseBatteryStaple123!');

    // 1. Create Active Test User in PostgreSQL
    const activeUser = await prisma.user.create({
      data: {
        email: `auth.active.${timestamp}@causechain.network`,
        name: 'Dr. Elena Rostova',
        role: UserRole.ARCHITECT,
        isActive: true,
        passwordHash: dummyPasswordHash,
      },
    });
    createdUserIds.push(activeUser.id);

    // 2. Create Inactive Test User in PostgreSQL
    const inactiveUser = await prisma.user.create({
      data: {
        email: `auth.inactive.${timestamp}@causechain.network`,
        name: 'Deactivated Worker',
        role: UserRole.VIEWER,
        isActive: false,
        passwordHash: dummyPasswordHash,
      },
    });
    createdUserIds.push(inactiveUser.id);

    // 3. Generate Valid Tokens and Specialized Edge Case Tokens
    const validActiveToken = signAccessToken({
      sub: activeUser.id,
      email: activeUser.email,
      name: activeUser.name,
      globalRole: activeUser.role,
    });

    const validInactiveToken = signAccessToken({
      sub: inactiveUser.id,
      email: inactiveUser.email,
      name: inactiveUser.name,
      globalRole: inactiveUser.role,
    });

    const nonExistentUserId = '00000000-0000-4000-8000-000000000099';
    const nonExistentUserToken = signAccessToken({
      sub: nonExistentUserId,
      email: 'ghost.user@causechain.network',
      name: 'Ghost User',
      globalRole: UserRole.VIEWER,
    });

    const expiredToken = signAccessToken(
      {
        sub: activeUser.id,
        email: activeUser.email,
        name: activeUser.name,
        globalRole: activeUser.role,
      },
      { expiresIn: -10 }
    );

    const wrongIssuerToken = signAccessToken(
      {
        sub: activeUser.id,
        email: activeUser.email,
        name: activeUser.name,
        globalRole: activeUser.role,
      },
      { issuer: 'untrusted-foreign-issuer' }
    );

    const wrongAudienceToken = signAccessToken(
      {
        sub: activeUser.id,
        email: activeUser.email,
        name: activeUser.name,
        globalRole: activeUser.role,
      },
      { audience: 'untrusted-foreign-audience' }
    );

    // Wrong token type (e.g. type: 'refresh' issued in place of access token)
    const wrongTypeToken = jwt.sign(
      {
        sub: activeUser.id,
        email: activeUser.email,
        name: activeUser.name,
        globalRole: activeUser.role,
        type: 'refresh', // WRONG TYPE
      },
      config.jwtSecret,
      {
        algorithm: 'HS256',
        expiresIn: '15m',
        issuer: config.jwtIssuer,
        audience: config.jwtAudience,
      }
    );

    // Tampered token (signature modified)
    const tokenParts = validActiveToken.split('.');
    const tamperedToken = `${tokenParts[0]}.${tokenParts[1]}.tampered_invalid_signature_segment`;

    // -------------------------------------------------------------------------
    // SCENARIO 1: Missing Authorization Header
    // -------------------------------------------------------------------------
    const res1 = await fetch(`${baseUrl}/api/auth-test/protected`);
    const body1 = await res1.json();
    const wwwAuth1 = res1.headers.get('www-authenticate') || '';

    assert(
      res1.status === 401,
      '[Scenario 1] Missing Authorization Header Status',
      `HTTP status: ${res1.status}`
    );
    assert(
      wwwAuth1.includes('Bearer realm="causechain"'),
      '[Scenario 1] Missing Header RFC 6750 Header',
      `WWW-Authenticate: ${wwwAuth1}`
    );
    assert(
      body1.code === 'AUTHENTICATION_REQUIRED',
      '[Scenario 1] Missing Header Error Code',
      `Error code: ${body1.code}`
    );

    // -------------------------------------------------------------------------
    // SCENARIO 2: Malformed Bearer Header
    // -------------------------------------------------------------------------
    // Test 2a: 'Basic <credentials>'
    const res2a = await fetch(`${baseUrl}/api/auth-test/protected`, {
      headers: { Authorization: 'Basic dXNlcjpwYXNz' },
    });
    const body2a = await res2a.json();
    const wwwAuth2a = res2a.headers.get('www-authenticate') || '';

    assert(
      res2a.status === 401 && wwwAuth2a.includes('error="invalid_request"') && body2a.code === 'MALFORMED_AUTHORIZATION_HEADER',
      '[Scenario 2a] Non-Bearer Authorization Scheme Rejected',
      `Status: ${res2a.status}, WWW-Authenticate: ${wwwAuth2a}, Code: ${body2a.code}`
    );

    // Test 2b: Bare 'Bearer' without token
    const res2b = await fetch(`${baseUrl}/api/auth-test/protected`, {
      headers: { Authorization: 'Bearer' },
    });
    const body2b = await res2b.json();

    assert(
      res2b.status === 401 && body2b.code === 'MALFORMED_AUTHORIZATION_HEADER',
      '[Scenario 2b] Bare "Bearer" Header Without Token Rejected',
      `Code: ${body2b.code}`
    );

    // Test 2c: 'Bearer token extra_segment'
    const res2c = await fetch(`${baseUrl}/api/auth-test/protected`, {
      headers: { Authorization: 'Bearer token123 extra_value' },
    });
    assert(
      res2c.status === 401,
      '[Scenario 2c] Multi-Segment Bearer Header Rejected',
      `Status: ${res2c.status}`
    );

    // -------------------------------------------------------------------------
    // SCENARIO 3: Invalid JWT Signature (Tampered Token)
    // -------------------------------------------------------------------------
    const res3 = await fetch(`${baseUrl}/api/auth-test/protected`, {
      headers: { Authorization: `Bearer ${tamperedToken}` },
    });
    const body3 = await res3.json();
    const wwwAuth3 = res3.headers.get('www-authenticate') || '';

    assert(
      res3.status === 401,
      '[Scenario 3] Invalid Signature HTTP Status',
      `HTTP status: ${res3.status}`
    );
    assert(
      wwwAuth3.includes('error="invalid_token"'),
      '[Scenario 3] Invalid Signature RFC 6750 Header',
      `WWW-Authenticate: ${wwwAuth3}`
    );
    assert(
      body3.code === 'INVALID_TOKEN',
      '[Scenario 3] Invalid Signature Error Code',
      `Error code: ${body3.code}`
    );

    // -------------------------------------------------------------------------
    // SCENARIO 4: Expired JWT
    // -------------------------------------------------------------------------
    const res4 = await fetch(`${baseUrl}/api/auth-test/protected`, {
      headers: { Authorization: `Bearer ${expiredToken}` },
    });
    const body4 = await res4.json();
    const wwwAuth4 = res4.headers.get('www-authenticate') || '';

    assert(
      res4.status === 401,
      '[Scenario 4] Expired Token HTTP Status',
      `HTTP status: ${res4.status}`
    );
    assert(
      wwwAuth4.includes('error="invalid_token"') && wwwAuth4.includes('expired'),
      '[Scenario 4] Expired Token RFC 6750 Header',
      `WWW-Authenticate: ${wwwAuth4}`
    );
    assert(
      body4.code === 'TOKEN_EXPIRED',
      '[Scenario 4] Expired Token Error Code',
      `Error code: ${body4.code}`
    );

    // -------------------------------------------------------------------------
    // SCENARIO 5: Wrong Issuer Rejection
    // -------------------------------------------------------------------------
    const res5 = await fetch(`${baseUrl}/api/auth-test/protected`, {
      headers: { Authorization: `Bearer ${wrongIssuerToken}` },
    });
    const body5 = await res5.json();

    assert(
      res5.status === 401 && body5.code === 'INVALID_TOKEN',
      '[Scenario 5] Wrong Issuer Rejection',
      `Status: ${res5.status}, Code: ${body5.code}`
    );

    // -------------------------------------------------------------------------
    // SCENARIO 6: Wrong Audience Rejection
    // -------------------------------------------------------------------------
    const res6 = await fetch(`${baseUrl}/api/auth-test/protected`, {
      headers: { Authorization: `Bearer ${wrongAudienceToken}` },
    });
    const body6 = await res6.json();

    assert(
      res6.status === 401 && body6.code === 'INVALID_TOKEN',
      '[Scenario 6] Wrong Audience Rejection',
      `Status: ${res6.status}, Code: ${body6.code}`
    );

    // -------------------------------------------------------------------------
    // SCENARIO 7: Wrong Token Type Rejection
    // -------------------------------------------------------------------------
    const res7 = await fetch(`${baseUrl}/api/auth-test/protected`, {
      headers: { Authorization: `Bearer ${wrongTypeToken}` },
    });
    const body7 = await res7.json();

    assert(
      res7.status === 401 && body7.code === 'INVALID_TOKEN',
      '[Scenario 7] Wrong Token Type Rejection (refresh token passed as access token)',
      `Status: ${res7.status}, Code: ${body7.code}`
    );

    // -------------------------------------------------------------------------
    // SCENARIO 8: Inactive User Account Rejection
    // -------------------------------------------------------------------------
    const res8 = await fetch(`${baseUrl}/api/auth-test/protected`, {
      headers: { Authorization: `Bearer ${validInactiveToken}` },
    });
    const body8 = await res8.json();
    const wwwAuth8 = res8.headers.get('www-authenticate') || '';

    assert(
      res8.status === 401,
      '[Scenario 8] Inactive User HTTP Status',
      `HTTP status: ${res8.status}`
    );
    assert(
      wwwAuth8.includes('error="invalid_token"') && wwwAuth8.includes('deactivated'),
      '[Scenario 8] Inactive User RFC 6750 Header',
      `WWW-Authenticate: ${wwwAuth8}`
    );
    assert(
      body8.code === 'USER_INACTIVE',
      '[Scenario 8] Inactive User Error Code',
      `Error code: ${body8.code}`
    );

    // -------------------------------------------------------------------------
    // SCENARIO 9: Deleted / Non-Existent User Rejection
    // -------------------------------------------------------------------------
    const res9 = await fetch(`${baseUrl}/api/auth-test/protected`, {
      headers: { Authorization: `Bearer ${nonExistentUserToken}` },
    });
    const body9 = await res9.json();
    const wwwAuth9 = res9.headers.get('www-authenticate') || '';

    assert(
      res9.status === 401,
      '[Scenario 9] Non-Existent User HTTP Status',
      `HTTP status: ${res9.status}`
    );
    assert(
      wwwAuth9.includes('error="invalid_token"') && wwwAuth9.includes('not found'),
      '[Scenario 9] Non-Existent User RFC 6750 Header',
      `WWW-Authenticate: ${wwwAuth9}`
    );
    assert(
      body9.code === 'USER_NOT_FOUND',
      '[Scenario 9] Non-Existent User Error Code',
      `Error code: ${body9.code}`
    );

    // -------------------------------------------------------------------------
    // SCENARIO 10: Valid Active User Successful Authentication
    // -------------------------------------------------------------------------
    const res10 = await fetch(`${baseUrl}/api/auth-test/protected`, {
      headers: { Authorization: `Bearer ${validActiveToken}` },
    });
    const body10 = await res10.json();

    assert(
      res10.status === 200,
      '[Scenario 10] Valid Active User HTTP Status 200',
      `HTTP status: ${res10.status}`
    );
    assert(
      body10.status === 'success' && body10.authenticated === true,
      '[Scenario 10] Valid Active User Success Response',
      `Message: ${body10.message}`
    );

    // -------------------------------------------------------------------------
    // SCENARIO 11: Typed request.user Population
    // -------------------------------------------------------------------------
    assert(
      body10.user?.id === activeUser.id &&
        body10.user?.email === activeUser.email &&
        body10.user?.name === activeUser.name &&
        body10.user?.globalRole === activeUser.role,
      '[Scenario 11] Typed request.user Context Verified',
      `ID: ${body10.user?.id}, Role: ${body10.user?.globalRole}`
    );

    // Ensure no project roles or permissions were attached to req.user
    assert(
      body10.user.projectRole === undefined && body10.user.permissions === undefined,
      '[Scenario 11] Project Role & Permission Isolation in Context',
      'Context contains strictly verified identity and global platform role'
    );

    // -------------------------------------------------------------------------
    // SCENARIO 12: Correct RFC 6750 WWW-Authenticate Header Formatting
    // -------------------------------------------------------------------------
    // 200 OK responses must NOT contain WWW-Authenticate header
    assert(
      res10.headers.get('www-authenticate') === null,
      '[Scenario 12] Successful Authentication Omits WWW-Authenticate Header',
      'Header omitted on 200 OK'
    );

    // -------------------------------------------------------------------------
    // SCENARIO 13: Optional Authentication Without Credentials (Anonymous)
    // -------------------------------------------------------------------------
    const res13 = await fetch(`${baseUrl}/api/auth-test/optional`);
    const body13 = await res13.json();

    assert(
      res13.status === 200,
      '[Scenario 13] Optional Auth Without Credentials Status',
      `HTTP status: ${res13.status}`
    );
    assert(
      body13.authenticated === false && body13.user === undefined,
      '[Scenario 13] Anonymous Context for Uncredentialed Request',
      `Message: ${body13.message}`
    );

    // -------------------------------------------------------------------------
    // SCENARIO 13b: Optional Authentication With Empty Authorization Header (401)
    // -------------------------------------------------------------------------
    const res13b = await fetch(`${baseUrl}/api/auth-test/optional`, {
      headers: { Authorization: '' },
    });
    const body13b = await res13b.json();
    const wwwAuth13b = res13b.headers.get('www-authenticate') || '';

    assert(
      res13b.status === 401,
      '[Scenario 13b] Optional Auth Empty Header Rejection Status',
      `HTTP status: ${res13b.status}`
    );
    assert(
      body13b.code === 'MALFORMED_AUTHORIZATION_HEADER' && wwwAuth13b.includes('error="invalid_request"'),
      '[Scenario 13b] Optional Auth Empty Header RFC 6750 invalid_request',
      `Code: ${body13b.code}, WWW-Authenticate: ${wwwAuth13b}`
    );

    // -------------------------------------------------------------------------
    // SCENARIO 13c: Optional Authentication With Whitespace-Only Header (401)
    // -------------------------------------------------------------------------
    const res13c = await fetch(`${baseUrl}/api/auth-test/optional`, {
      headers: { Authorization: '     ' },
    });
    const body13c = await res13c.json();
    const wwwAuth13c = res13c.headers.get('www-authenticate') || '';

    assert(
      res13c.status === 401,
      '[Scenario 13c] Optional Auth Whitespace-Only Header Rejection Status',
      `HTTP status: ${res13c.status}`
    );
    assert(
      body13c.code === 'MALFORMED_AUTHORIZATION_HEADER' && wwwAuth13c.includes('error="invalid_request"'),
      '[Scenario 13c] Optional Auth Whitespace Header RFC 6750 invalid_request',
      `Code: ${body13c.code}, WWW-Authenticate: ${wwwAuth13c}`
    );

    // -------------------------------------------------------------------------
    // SCENARIO 14: Optional Authentication With Valid Credentials
    // -------------------------------------------------------------------------
    const res14 = await fetch(`${baseUrl}/api/auth-test/optional`, {
      headers: { Authorization: `Bearer ${validActiveToken}` },
    });
    const body14 = await res14.json();

    assert(
      res14.status === 200,
      '[Scenario 14] Optional Auth With Valid Credentials Status',
      `HTTP status: ${res14.status}`
    );
    assert(
      body14.authenticated === true && body14.user?.id === activeUser.id,
      '[Scenario 14] Personalized Context for Credentialed Request',
      `User: ${body14.user?.name}`
    );

    // -------------------------------------------------------------------------
    // SCENARIO 15: Optional Authentication With Invalid Supplied Credentials (Fail-Closed)
    // -------------------------------------------------------------------------
    const res15 = await fetch(`${baseUrl}/api/auth-test/optional`, {
      headers: { Authorization: `Bearer ${expiredToken}` },
    });
    const body15 = await res15.json();
    const wwwAuth15 = res15.headers.get('www-authenticate') || '';

    assert(
      res15.status === 401,
      '[Scenario 15] Optional Auth Invalid Token Fails Closed with 401',
      `HTTP status: ${res15.status}`
    );
    assert(
      wwwAuth15.includes('error="invalid_token"') && body15.code === 'TOKEN_EXPIRED',
      '[Scenario 15] Optional Auth Rejection Preserves RFC 6750 Header',
      `Code: ${body15.code}`
    );

    // -------------------------------------------------------------------------
    // SCENARIO 16: Public Health Route Remains Accessible Without Credentials
    // -------------------------------------------------------------------------
    const res16 = await fetch(`${baseUrl}/api/health`);
    const body16 = await res16.json();

    assert(
      res16.status === 200 && (body16.status === 'ok' || body16.status === 'healthy'),
      '[Scenario 16] Public Health Route Unaffected',
      `Status: ${res16.status}, Health: ${body16.status}`
    );

  } finally {
    // Teardown: Stop test HTTP server
    if (server) {
      const activeServer = server as http.Server;
      await new Promise<void>((resolve) => activeServer.close(() => resolve()));
    }

    // Teardown: Disconnect MongoDB
    await disconnectMongo();

    // Teardown: Clean up created test users from PostgreSQL
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
      console.log(`[Teardown] Cleaned up ${createdUserIds.length} test user records from causechain_test.`);
    }
  }

  console.log('\n===============================================================');
  console.log(`   AUTH MIDDLEWARE SUITE COMPLETE: ${passedTests}/${totalTests} TESTS PASSED`);
  if (failedTests > 0) {
    console.error(`   ❌ FAILED: ${failedTests} test(s) failed`);
  }
  console.log('===============================================================\n');

  return failedTests === 0;
}

// Auto-run when executed directly via tsx
if (require.main === module) {
  // Ensure TEST_DATABASE_URL is used
  const testUrl =
    process.env.TEST_DATABASE_URL ||
    process.env.DATABASE_URL?.replace('/causechain_dev', '/causechain_test');
  if (testUrl) {
    process.env.DATABASE_URL = testUrl;
  }
  process.env.NODE_ENV = 'test';

  runAuthMiddlewareVerificationSuite()
    .then((success) => process.exit(success ? 0 : 1))
    .catch((err) => {
      console.error('Fatal error during auth middleware suite:', err);
      process.exit(1);
    });
}
