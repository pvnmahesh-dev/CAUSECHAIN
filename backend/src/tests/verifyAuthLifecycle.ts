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
import { AddressInfo } from 'net';
import prisma from '../config/database';
import { hashPassword } from '../utils/password';
import { signAccessToken, verifyAccessToken } from '../utils/jwt';
import { generateRefreshTokenPair } from '../utils/refreshToken.util';
import { refreshTokenRepository } from '../repositories/refreshToken.repository';
import { loginRateLimiter } from '../middleware/rateLimiter';
import { UserRole, ProjectStatus } from '@prisma/client';

/**
 * CAUSECHAIN Phase 3.3.2 / Milestone 6
 * Authentication Controllers & Session Lifecycle Verification Suite
 *
 * Verifies end-to-end authentication, session lifecycles, atomic CAS rotation,
 * replay detection, rate limiting, CSRF protection, and project ownership transfer.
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

function extractCookie(res: Response, cookieName: string): string | null {
  const getSetCookie = (res.headers as any).getSetCookie;
  const cookies: string[] =
    typeof getSetCookie === 'function'
      ? getSetCookie.call(res.headers)
      : [res.headers.get('set-cookie') || ''];

  for (const c of cookies) {
    if (!c) continue;
    const match = c.match(new RegExp(`${cookieName}=([^;]+)`));
    if (match) return match[1];
  }
  return null;
}

function getRawSetCookieHeader(res: Response): string {
  const getSetCookie = (res.headers as any).getSetCookie;
  if (typeof getSetCookie === 'function') {
    return getSetCookie.call(res.headers).join('; ');
  }
  return res.headers.get('set-cookie') || '';
}

export async function runAuthLifecycleVerificationSuite(): Promise<boolean> {
  console.log('\n===============================================================');
  console.log('   CAUSECHAIN PHASE 3.3.2 / MILESTONE 6: AUTH LIFECYCLE SUITE   ');
  console.log('===============================================================\n');

  // Verify test database isolation guard
  const currentDbUrl = process.env.DATABASE_URL || '';
  if (!currentDbUrl.includes('causechain_test')) {
    throw new Error(
      `ISOLATION ABORT: Lifecycle test suite must run against 'causechain_test'. Got: ${currentDbUrl}`
    );
  }

  const { createApp } = await import('../server');
  const app = createApp({ trustProxy: 'loopback' });
  let server: http.Server | null = null;
  let baseUrl = '';

  // Track entities for teardown
  const createdUserIds: string[] = [];
  const createdProjectIds: string[] = [];

  try {
    // Setup ephemeral HTTP server
    await new Promise<void>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => {
        server = s;
        const addr = s.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });

    const timestamp = Date.now();
    const allowedOrigin = 'http://localhost:3000';

    // =========================================================================
    // 1. REGISTRATION ENDPOINT (POST /api/auth/register)
    // =========================================================================
    console.log('--- 1. User Registration & Password Policy Tests ---');

    const regEmail = `lifecycle.reg.${timestamp}@causechain.network`;
    const regPassword = 'CorrectHorseBatteryStaple123!';
    const regName = 'Dr. Helena Vance';

    // 1.1 Valid Registration
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: regEmail, password: regPassword, name: regName }),
    });
    const regData = await regRes.json();
    const regCookie = extractCookie(regRes, 'refreshToken');
    const rawSetCookie = getRawSetCookieHeader(regRes);

    assert(regRes.status === 201, '1.1 Valid registration returns HTTP 201 Created');
    assert(
      typeof regData.accessToken === 'string' && regData.accessToken.length > 50,
      '1.1 Valid registration returns signed JWT accessToken'
    );
    assert(
      regData.user?.email === regEmail && regData.user?.name === regName,
      '1.1 Valid registration returns sanitized user profile'
    );
    assert(
      regData.user?.passwordHash === undefined && regData.refreshToken === undefined,
      '1.1 Valid registration does not leak passwordHash or raw refreshToken in response body'
    );
    assert(
      regCookie !== null && regCookie.length === 64,
      '1.1 Valid registration sets 256-bit (64 hex char) HttpOnly refresh token cookie'
    );
    assert(
      rawSetCookie.includes('HttpOnly') &&
        rawSetCookie.includes('SameSite=Strict') &&
        rawSetCookie.includes('Path=/api/auth'),
      '1.1 Refresh cookie includes HttpOnly, SameSite=Strict, and Path=/api/auth attributes'
    );

    if (regData.user?.id) createdUserIds.push(regData.user.id);

    // 1.2 Duplicate Email Registration Rejection
    const dupRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: regEmail, password: regPassword, name: 'Duplicate Vance' }),
    });
    const dupData = await dupRes.json();
    assert(dupRes.status === 409, '1.2 Duplicate email registration returns HTTP 409 Conflict');
    assert(
      dupData.code === 'EMAIL_ALREADY_EXISTS',
      '1.2 Duplicate email registration returns EMAIL_ALREADY_EXISTS code'
    );

    // 1.3 Invalid Email Format Rejection
    const badEmailRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'not-an-email', password: regPassword, name: 'Bad Email' }),
    });
    const badEmailData = await badEmailRes.json();
    assert(badEmailRes.status === 400, '1.3 Invalid email format returns HTTP 400 Bad Request');
    assert(badEmailData.code === 'INVALID_EMAIL', '1.3 Invalid email returns INVALID_EMAIL error');

    // 1.4 Short Password Rejection (< 12 characters NIST SP 800-63B policy)
    const shortPassRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `shortpass.${timestamp}@causechain.network`,
        password: 'Short1!Bad',
        name: 'Short Pass',
      }),
    });
    const shortPassData = await shortPassRes.json();
    assert(shortPassRes.status === 400, '1.4 Password < 12 characters returns HTTP 400 Bad Request');
    assert(
      shortPassData.code === 'WEAK_PASSWORD',
      '1.4 Short password returns WEAK_PASSWORD error code'
    );

    // 1.5 Excessive Password Rejection (> 128 characters)
    const longPassRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `longpass.${timestamp}@causechain.network`,
        password: 'A'.repeat(129),
        name: 'Long Pass',
      }),
    });
    const longPassData = await longPassRes.json();
    assert(
      longPassRes.status === 400,
      '1.5 Password > 128 characters returns HTTP 400 Bad Request'
    );
    assert(
      longPassData.code === 'WEAK_PASSWORD',
      '1.5 Excessive password returns WEAK_PASSWORD error code'
    );

    // 1.6 Unicode NFC Normalization Consistency Test
    // Register with composed Unicode ('é' = \u00E9) and login with decomposed Unicode ('e' + \u0301)
    const nfcEmail = `nfc.unicode.${timestamp}@causechain.network`;
    const composedPassword = 'Caf\u00E9AuLaitPassword2026!'; // composed: \u00E9
    const decomposedPassword = 'Cafe\u0301AuLaitPassword2026!'; // decomposed: e + combining acute

    const nfcRegRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: nfcEmail,
        password: composedPassword,
        name: 'François Dupont',
      }),
    });
    const nfcRegData = await nfcRegRes.json();
    assert(nfcRegRes.status === 201, '1.6 Register with composed Unicode password returns HTTP 201');
    if (nfcRegData.user?.id) createdUserIds.push(nfcRegData.user.id);

    // Verify login with decomposed password succeeds via NFC normalization
    const nfcLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: nfcEmail, password: decomposedPassword }),
    });
    assert(
      nfcLoginRes.status === 200,
      '1.6 Login with decomposed Unicode password succeeds (NFC normalization match)'
    );

    // =========================================================================
    // 2. LOGIN ENDPOINT (POST /api/auth/login)
    // =========================================================================
    console.log('\n--- 2. User Login & Credential Verification Tests ---');

    // 2.1 Valid Login
    const loginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: regEmail, password: regPassword }),
    });
    const loginData = await loginRes.json();
    const loginCookie = extractCookie(loginRes, 'refreshToken');

    assert(loginRes.status === 200, '2.1 Valid login returns HTTP 200 OK');
    assert(
      typeof loginData.accessToken === 'string' && loginData.accessToken.length > 50,
      '2.1 Valid login returns signed JWT accessToken'
    );
    assert(
      loginData.user?.email === regEmail,
      '2.1 Valid login returns user context'
    );
    assert(
      loginCookie !== null && loginCookie.length === 64,
      '2.1 Valid login sets HttpOnly refresh token cookie'
    );
    assert(
      loginData.refreshToken === undefined && loginData.passwordHash === undefined,
      '2.1 Valid login response does not contain sensitive tokens'
    );

    // 2.2 Incorrect Password Rejection
    const badPassRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: regEmail, password: 'WrongPassword123!' }),
    });
    const badPassData = await badPassRes.json();
    assert(badPassRes.status === 401, '2.2 Incorrect password returns HTTP 401 Unauthorized');
    assert(
      badPassData.code === 'INVALID_CREDENTIALS',
      '2.2 Incorrect password returns generic INVALID_CREDENTIALS error'
    );

    // 2.3 Non-existent Email Rejection (Constant-Time Dummy Verification)
    const noUserRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `nonexistent.${timestamp}@causechain.network`,
        password: regPassword,
      }),
    });
    const noUserData = await noUserRes.json();
    assert(noUserRes.status === 401, '2.3 Non-existent email returns HTTP 401 Unauthorized');
    assert(
      noUserData.code === 'INVALID_CREDENTIALS',
      '2.3 Non-existent email returns identical INVALID_CREDENTIALS (no user enumeration)'
    );

    // 2.4 Deactivated User Login Rejection
    const inactiveUser = await prisma.user.create({
      data: {
        email: `deactivated.${timestamp}@causechain.network`,
        name: 'Deactivated User',
        passwordHash: await hashPassword(regPassword),
        role: UserRole.VIEWER,
        isActive: false,
      },
    });
    createdUserIds.push(inactiveUser.id);

    const inactiveLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: inactiveUser.email, password: regPassword }),
    });
    const inactiveLoginData = await inactiveLoginRes.json();
    assert(
      inactiveLoginRes.status === 401,
      '2.4 Deactivated user login returns HTTP 401 Unauthorized'
    );
    assert(
      inactiveLoginData.code === 'USER_INACTIVE',
      '2.4 Deactivated user login returns USER_INACTIVE code'
    );

    // =========================================================================
    // 3. SINGLE-FLIGHT REFRESH & CAS ROTATION (POST /api/auth/refresh)
    // =========================================================================
    console.log('\n--- 3. Token Rotation & Replay Attack Defense Tests ---');

    // 3.1 Valid Token Refresh
    // Wait 1.05s to ensure JWT issued-at timestamp (1-second resolution) advances
    await new Promise((resolve) => setTimeout(resolve, 1050));

    const refreshRes = await fetch(`${baseUrl}/api/auth/refresh`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: allowedOrigin,
        Cookie: `refreshToken=${loginCookie}`,
      },
    });
    const refreshData = await refreshRes.json();
    const rotatedCookie = extractCookie(refreshRes, 'refreshToken');

    assert(refreshRes.status === 200, '3.1 Valid refresh request returns HTTP 200 OK');
    assert(
      typeof refreshData.accessToken === 'string' &&
        refreshData.accessToken !== loginData.accessToken,
      '3.1 Refresh request returns newly minted access token'
    );
    const verifiedTokenPayload = verifyAccessToken(refreshData.accessToken);
    assert(
      verifiedTokenPayload.sub === regData.user.id,
      '3.1 Verified access token payload subject matches authenticated user'
    );
    assert(
      rotatedCookie !== null && rotatedCookie !== loginCookie,
      '3.1 Refresh request rotates refresh token in Set-Cookie (child token issued)'
    );

    // 3.2 Token Replay / Reuse Detection: Replaying the old (consumed) token
    const replayRes = await fetch(`${baseUrl}/api/auth/refresh`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: allowedOrigin,
        Cookie: `refreshToken=${loginCookie}`, // Already consumed!
      },
    });
    const replayData = await replayRes.json();

    assert(
      replayRes.status === 401,
      '3.2 Replay of consumed refresh token returns HTTP 401 Unauthorized'
    );
    assert(
      replayData.code === 'TOKEN_REUSE_DETECTED',
      '3.2 Token reuse returns TOKEN_REUSE_DETECTED error code'
    );

    // 3.3 Verify Token Family Revocation: Newly issued child token must now ALSO be invalid
    const childRefreshRes = await fetch(`${baseUrl}/api/auth/refresh`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: allowedOrigin,
        Cookie: `refreshToken=${rotatedCookie}`,
      },
    });
    assert(
      childRefreshRes.status === 401,
      '3.3 Subsequent refresh with child token fails (entire family revoked upon replay)'
    );

    // 3.4 Missing Refresh Token Cookie
    const missingCookieRes = await fetch(`${baseUrl}/api/auth/refresh`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: allowedOrigin,
      },
    });
    const missingCookieData = await missingCookieRes.json();
    assert(
      missingCookieRes.status === 401,
      '3.4 Missing refresh token cookie returns HTTP 401 Unauthorized'
    );
    assert(
      missingCookieData.code === 'AUTHENTICATION_REQUIRED',
      '3.4 Missing refresh token cookie returns AUTHENTICATION_REQUIRED'
    );

    // 3.5 Invalid / Garbage Refresh Token
    const garbageCookieRes = await fetch(`${baseUrl}/api/auth/refresh`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: allowedOrigin,
        Cookie: 'refreshToken=deadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef',
      },
    });
    const garbageCookieData = await garbageCookieRes.json();
    assert(
      garbageCookieRes.status === 401,
      '3.5 Unknown / unauthenticated refresh token returns HTTP 401 Unauthorized'
    );
    assert(
      garbageCookieData.code === 'INVALID_TOKEN',
      '3.5 Unknown refresh token returns INVALID_TOKEN code'
    );

    // =========================================================================
    // 4. SESSION EXPIRY & MAXIMUM CEILING TESTS
    // =========================================================================
    console.log('\n--- 4. Session Expiry & 30-Day Ceiling Invariant Tests ---');

    // 4.1 Expired Refresh Token (Past 7-day sliding expiry)
    const { rawToken: expiredRaw, tokenHash: expiredHash } = generateRefreshTokenPair();
    await prisma.refreshToken.create({
      data: {
        tokenHash: expiredHash,
        userId: regData.user.id,
        familyId: crypto.randomUUID(),
        revoked: false,
        expiresAt: new Date(Date.now() - 10000), // Expired 10 seconds ago
      },
    });

    const expiredRes = await fetch(`${baseUrl}/api/auth/refresh`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: allowedOrigin,
        Cookie: `refreshToken=${expiredRaw}`,
      },
    });
    const expiredData = await expiredRes.json();
    assert(
      expiredRes.status === 401,
      '4.1 Expired refresh token returns HTTP 401 Unauthorized'
    );
    assert(
      expiredData.code === 'TOKEN_EXPIRED',
      '4.1 Expired refresh token returns TOKEN_EXPIRED code'
    );

    // 4.2 Maximum 30-Day Session Ceiling Reached
    const { rawToken: ceilingRaw, tokenHash: ceilingHash } = generateRefreshTokenPair();
    const ceilingFamilyId = crypto.randomUUID();
    // Simulate session whose root token was created 31 days ago
    await prisma.refreshToken.create({
      data: {
        tokenHash: ceilingHash,
        userId: regData.user.id,
        familyId: ceilingFamilyId,
        revoked: false,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000), // Sliding expiration valid
        createdAt: new Date(Date.now() - 31 * 24 * 60 * 60 * 1000), // Session created 31 days ago!
      },
    });

    const ceilingRes = await fetch(`${baseUrl}/api/auth/refresh`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: allowedOrigin,
        Cookie: `refreshToken=${ceilingRaw}`,
      },
    });
    const ceilingData = await ceilingRes.json();
    assert(
      ceilingRes.status === 401,
      '4.2 30-day session ceiling exceeded returns HTTP 401 Unauthorized'
    );
    assert(
      ceilingData.code === 'SESSION_MAX_CEILING_REACHED',
      '4.2 30-day session ceiling returns SESSION_MAX_CEILING_REACHED code'
    );

    // =========================================================================
    // 5. CSRF GUARD & ORIGIN VERIFICATION TESTS
    // =========================================================================
    console.log('\n--- 5. CSRF Guard & Origin Validation Tests ---');

    // 5.1 Unauthorized Origin Rejected with HTTP 403 Forbidden
    const evilOriginRes = await fetch(`${baseUrl}/api/auth/refresh`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://evil-attacker-phishing.com',
        Cookie: 'refreshToken=sometoken',
      },
    });
    const evilOriginData = await evilOriginRes.json();
    assert(
      evilOriginRes.status === 403,
      '5.1 Unauthorized Origin header returns HTTP 403 Forbidden'
    );
    assert(
      evilOriginData.code === 'CSRF_ORIGIN_MISMATCH',
      '5.1 Unauthorized Origin returns CSRF_ORIGIN_MISMATCH code'
    );

    // 5.2 Missing Origin and Referer Rejected with HTTP 403 Forbidden
    const missingOriginRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: 'refreshToken=sometoken',
      },
    });
    const missingOriginData = await missingOriginRes.json();
    assert(
      missingOriginRes.status === 403,
      '5.2 Missing Origin & Referer on state-changing cookie operation returns HTTP 403 Forbidden'
    );
    assert(
      missingOriginData.code === 'CSRF_ORIGIN_MISMATCH',
      '5.2 Missing Origin returns CSRF_ORIGIN_MISMATCH code'
    );

    // =========================================================================
    // 6. LOGOUT & GLOBAL SESSION TERMINATION TESTS
    // =========================================================================
    console.log('\n--- 6. Session Termination (Logout & Logout-All) Tests ---');

    // 6.1 Single Session Logout (POST /api/auth/logout)
    // Create an active session to test logout
    const { rawToken: logoutRaw, tokenHash: logoutHash } = generateRefreshTokenPair();
    await refreshTokenRepository.create({
      tokenHash: logoutHash,
      userId: regData.user.id,
    });

    const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: allowedOrigin,
        Cookie: `refreshToken=${logoutRaw}`,
      },
    });
    const logoutRawSetCookie = getRawSetCookieHeader(logoutRes);

    assert(logoutRes.status === 200, '6.1 Single session logout returns HTTP 200 OK');
    assert(
      logoutRawSetCookie.includes('Path=/api/auth') &&
        (logoutRawSetCookie.includes('Max-Age=0') || logoutRawSetCookie.includes('Expires=Thu, 01 Jan 1970')),
      '6.1 Logout clears refreshToken cookie with Path=/api/auth'
    );

    // Verify token record in database was revoked
    const revokedCheck = await refreshTokenRepository.findByHash(logoutHash);
    assert(
      revokedCheck?.revoked === true,
      '6.1 Single session logout marks token family as revoked in PostgreSQL'
    );

    // 6.2 Logout All Sessions across All Devices (POST /api/auth/logout-all)
    // Create 2 independent sessions (2 families) for user
    const { rawToken: s1Raw, tokenHash: s1Hash } = generateRefreshTokenPair();
    const { rawToken: s2Raw, tokenHash: s2Hash } = generateRefreshTokenPair();
    await refreshTokenRepository.create({ tokenHash: s1Hash, userId: regData.user.id });
    await refreshTokenRepository.create({ tokenHash: s2Hash, userId: regData.user.id });

    // Login to get a valid fresh access token
    const userAccessToken = signAccessToken({
      sub: regData.user.id,
      email: regEmail,
      name: regName,
      globalRole: UserRole.ARCHITECT,
    });

    const logoutAllRes = await fetch(`${baseUrl}/api/auth/logout-all`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: allowedOrigin,
        Authorization: `Bearer ${userAccessToken}`,
      },
    });
    assert(logoutAllRes.status === 200, '6.2 Logout-All returns HTTP 200 OK');

    // Verify both token families are revoked in PostgreSQL
    const s1Check = await refreshTokenRepository.findByHash(s1Hash);
    const s2Check = await refreshTokenRepository.findByHash(s2Hash);
    assert(
      s1Check?.revoked === true && s2Check?.revoked === true,
      '6.2 Logout-All atomically revokes all refresh token families for user in PostgreSQL'
    );

    // Verify subsequent refresh attempts with either revoked token fail
    const s1RefreshRes = await fetch(`${baseUrl}/api/auth/refresh`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: allowedOrigin,
        Cookie: `refreshToken=${s1Raw}`,
      },
    });
    const s2RefreshRes = await fetch(`${baseUrl}/api/auth/refresh`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: allowedOrigin,
        Cookie: `refreshToken=${s2Raw}`,
      },
    });
    assert(
      s1RefreshRes.status === 401 && s2RefreshRes.status === 401,
      '6.2 Subsequent refresh attempts on all user sessions fail with HTTP 401 Unauthorized'
    );

    // =========================================================================
    // 7. SLIDING-WINDOW RATE LIMITING TESTS
    // =========================================================================
    console.log('\n--- 7. Sliding-Window Rate Limiting Tests ---');

    const testRateIp = '198.51.100.77';

    // Send 5 rapid failed login attempts from test IP
    for (let i = 1; i <= 5; i++) {
      await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Forwarded-For': testRateIp,
        },
        body: JSON.stringify({ email: regEmail, password: 'WrongPassword!' }),
      });
    }

    // 6th attempt should be rejected by login rate limiter (max 5 per 15m)
    const rateLimitRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-For': testRateIp,
      },
      body: JSON.stringify({ email: regEmail, password: 'WrongPassword!' }),
    });
    const rateLimitData = await rateLimitRes.json();
    const retryAfterHeader = rateLimitRes.headers.get('Retry-After');

    assert(
      rateLimitRes.status === 429,
      '7.1 6th consecutive login attempt returns HTTP 429 Too Many Requests'
    );
    assert(
      rateLimitData.code === 'RATE_LIMIT_EXCEEDED',
      '7.1 Rate-limited response returns RATE_LIMIT_EXCEEDED error code'
    );
    assert(
      retryAfterHeader !== null && Number(retryAfterHeader) > 0,
      '7.1 Rate-limited response includes Retry-After header with positive duration'
    );

    // Reset rate limiter so other tests using the same IP are unaffected
    loginRateLimiter.resetAll();

    // =========================================================================
    // 8. AUTHENTICATED PROFILE & MEMBERSHIPS (GET /api/auth/me)
    // =========================================================================
    console.log('\n--- 8. Authenticated Profile & Memberships Tests ---');

    // 8.1 Valid GET /api/auth/me
    const meRes = await fetch(`${baseUrl}/api/auth/me`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${userAccessToken}`,
      },
    });
    const meData = await meRes.json();

    assert(meRes.status === 200, '8.1 GET /api/auth/me returns HTTP 200 OK');
    assert(
      meData.user?.id === regData.user.id && meData.user?.email === regEmail,
      '8.1 GET /api/auth/me returns matching user identity'
    );
    assert(
      Array.isArray(meData.user?.projectMemberships),
      '8.1 GET /api/auth/me includes projectMemberships array'
    );
    assert(
      meData.user?.passwordHash === undefined,
      '8.1 GET /api/auth/me does not leak passwordHash'
    );

    // 8.2 Unauthenticated GET /api/auth/me
    const meAnonRes = await fetch(`${baseUrl}/api/auth/me`, { method: 'GET' });
    assert(
      meAnonRes.status === 401,
      '8.2 Unauthenticated GET /api/auth/me returns HTTP 401 Unauthorized'
    );

    // =========================================================================
    // 9. ATOMIC PROJECT OWNERSHIP TRANSFER ROUTE
    // (POST /api/projects/:projectId/transfer-ownership)
    // =========================================================================
    console.log('\n--- 9. Atomic Project Ownership Transfer Route Tests ---');

    // 9.1 Create Owner User A and Member User B in PostgreSQL
    const userA = await prisma.user.create({
      data: {
        email: `owner.a.${timestamp}@causechain.network`,
        name: 'Owner Alice',
        role: UserRole.ARCHITECT,
        isActive: true,
        passwordHash: await hashPassword('CorrectHorseBatteryStaple123!'),
      },
    });
    createdUserIds.push(userA.id);

    const userB = await prisma.user.create({
      data: {
        email: `member.b.${timestamp}@causechain.network`,
        name: 'Member Bob',
        role: UserRole.REVIEWER,
        isActive: true,
        passwordHash: await hashPassword('CorrectHorseBatteryStaple123!'),
      },
    });
    createdUserIds.push(userB.id);

    const userC = await prisma.user.create({
      data: {
        email: `bystander.c.${timestamp}@causechain.network`,
        name: 'Bystander Charlie',
        role: UserRole.VIEWER,
        isActive: true,
        passwordHash: await hashPassword('CorrectHorseBatteryStaple123!'),
      },
    });
    createdUserIds.push(userC.id);

    // Create Project owned by User A with User B as a Contributor member
    const testProject = await prisma.project.create({
      data: {
        slug: `proj-transfer-${timestamp}`,
        name: 'Project Ownership Test Workspace',
        description: 'Verifies atomic project ownership transfer endpoint',
        category: 'GOVERNANCE',
        ownerId: userA.id,
        status: ProjectStatus.ACTIVE,
        members: {
          create: [
            { userId: userA.id, roleTitle: 'Supervisor' },
            { userId: userB.id, roleTitle: 'Contributor' },
          ],
        },
      },
    });
    createdProjectIds.push(testProject.id);

    const tokenOwnerA = signAccessToken({
      sub: userA.id,
      email: userA.email,
      name: userA.name,
      globalRole: userA.role,
    });

    const tokenBystanderC = signAccessToken({
      sub: userC.id,
      email: userC.email,
      name: userC.name,
      globalRole: userC.role,
    });

    // 9.2 Non-owner Bystander C attempting ownership transfer must be rejected (403 Forbidden)
    const unauthorizedTransferRes = await fetch(
      `${baseUrl}/api/projects/${testProject.id}/transfer-ownership`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenBystanderC}`,
        },
        body: JSON.stringify({ newOwnerId: userB.id }),
      }
    );
    assert(
      unauthorizedTransferRes.status === 403,
      '9.2 Non-owner attempt to transfer ownership returns HTTP 403 Forbidden'
    );

    // 9.3 Legitimate Owner A transfers ownership to Member B
    const transferRes = await fetch(
      `${baseUrl}/api/projects/${testProject.id}/transfer-ownership`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${tokenOwnerA}`,
        },
        body: JSON.stringify({ newOwnerId: userB.id }),
      }
    );
    const transferData = await transferRes.json();

    assert(
      transferRes.status === 200,
      '9.3 Legitimate owner transfer request returns HTTP 200 OK'
    );
    assert(
      transferData.project?.ownerId === userB.id,
      '9.3 Response confirms new ownerId is userB.id'
    );

    // Verify in PostgreSQL that project.ownerId was updated and User B was elevated to Supervisor
    const verifiedProject = await prisma.project.findUnique({
      where: { id: testProject.id },
      include: { members: true },
    });

    assert(
      verifiedProject?.ownerId === userB.id,
      '9.3 PostgreSQL confirms project.ownerId atomically updated to userB.id'
    );

    const userBMemberRecord = verifiedProject?.members.find((m) => m.userId === userB.id);
    assert(
      userBMemberRecord?.roleTitle.toLowerCase() === 'supervisor',
      '9.3 PostgreSQL confirms new owner elevated to Supervisor role'
    );

    console.log('\n===============================================================');
    console.log(`   AUTH LIFECYCLE SUITE COMPLETE: ${passedTests}/${totalTests} TESTS PASSED`);
    console.log('===============================================================\n');

    return failedTests === 0;
  } catch (err) {
    console.error('Fatal error during auth lifecycle test suite execution:', err);
    return false;
  } finally {
    loginRateLimiter.resetAll();
    // Teardown: Stop ephemeral test server
    if (server) {
      await new Promise<void>((resolve) => (server as http.Server).close(() => resolve()));
    }

    // Teardown: Clean up test data
    try {
      if (createdProjectIds.length > 0) {
        await prisma.projectMember.deleteMany({
          where: { projectId: { in: createdProjectIds } },
        });
        await prisma.project.deleteMany({
          where: { id: { in: createdProjectIds } },
        });
      }
      if (createdUserIds.length > 0) {
        await prisma.refreshToken.deleteMany({
          where: { userId: { in: createdUserIds } },
        });
        await prisma.user.deleteMany({
          where: { id: { in: createdUserIds } },
        });
      }
    } catch (cleanupErr) {
      console.warn('Warning: Teardown cleanup encountered error:', cleanupErr);
    }
  }
}

// Allow standalone execution
if (require.main === module) {
  runAuthLifecycleVerificationSuite()
    .then((success) => process.exit(success ? 0 : 1))
    .catch((err) => {
      console.error('Unhandled suite error:', err);
      process.exit(1);
    });
}
