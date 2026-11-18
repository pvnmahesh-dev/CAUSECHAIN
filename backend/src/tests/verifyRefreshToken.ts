import dotenv from 'dotenv';
import path from 'path';

// Force load .env
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

process.env.NODE_ENV = 'test';

// Switch active PostgreSQL database to TEST_DATABASE_URL before loading any Prisma client
const testUrl =
  process.env.TEST_DATABASE_URL ||
  process.env.DATABASE_URL?.replace('/causechain_dev', '/causechain_test');

if (testUrl) {
  process.env.TEST_DATABASE_URL = testUrl;
  process.env.DATABASE_URL = testUrl;
}

import prisma from '../config/database';
import { userRepository } from '../repositories/user.repository';
import {
  refreshTokenRepository,
} from '../repositories/refreshToken.repository';
import {
  generateRefreshTokenPair,
  calculateSlidingExpiry,
  REFRESH_TOKEN_CONFIG,
} from '../utils/refreshToken.util';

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

export async function runRefreshTokenVerificationSuite(): Promise<boolean> {
  console.log('\n===============================================================');
  console.log('   CAUSECHAIN PHASE 3.3.2 / MILESTONE 2: REFRESH TOKEN SUITE   ');
  console.log('===============================================================\n');

  // Verify database isolation: MUST be causechain_test
  const dbNameResult = await prisma.$queryRaw<Array<{ current_database: string }>>`
    SELECT current_database();
  `;
  const currentDb = dbNameResult[0]?.current_database;
  if (currentDb !== 'causechain_test') {
    console.error(`FATAL: Test suite must run against causechain_test; current db is ${currentDb}`);
    return false;
  }
  console.log(`[Safety Guard] Target database verified: ${currentDb}\n`);

  // Create or retrieve dedicated test user
  const testUserEmail = `token.test.${Date.now()}@causechain.network`;
  const testUser = await userRepository.create({
    email: testUserEmail,
    passwordHash: '$argon2id$v=19$m=65536,t=3,p=4$dummyhashforuser',
    name: 'Token Verification Runner',
  });

  try {
    // -------------------------------------------------------------------------
    // TEST 1: SECURE REFRESH-TOKEN GENERATION (256-BIT CSPRNG)
    // -------------------------------------------------------------------------
    const pair1 = generateRefreshTokenPair();
    assert(
      typeof pair1.rawToken === 'string' &&
        pair1.rawToken.length === 64 &&
        /^[0-9a-f]{64}$/.test(pair1.rawToken),
      'Secure Refresh-Token Generation (256-bit CSPRNG)',
      `Raw token length: ${pair1.rawToken.length} hex chars (32 bytes = 256 bits)`
    );

    assert(
      typeof pair1.tokenHash === 'string' &&
        pair1.tokenHash.length === 64 &&
        /^[0-9a-f]{64}$/.test(pair1.tokenHash),
      'SHA-256 Digest Computation',
      `Digest length: ${pair1.tokenHash.length} hex chars`
    );

    // -------------------------------------------------------------------------
    // TEST 2: SHA-256 HASH STORAGE IN POSTGRESQL
    // -------------------------------------------------------------------------
    const createdToken = await refreshTokenRepository.create({
      tokenHash: pair1.tokenHash,
      userId: testUser.id,
    });

    assert(
      createdToken.tokenHash === pair1.tokenHash && createdToken.userId === testUser.id,
      'SHA-256 Hash Storage in PostgreSQL',
      `Token ID: ${createdToken.id}, Family ID: ${createdToken.familyId}`
    );

    // -------------------------------------------------------------------------
    // TEST 3: RAW TOKEN NEVER STORED IN DATABASE
    // -------------------------------------------------------------------------
    const rawRow = await prisma.$queryRaw<Array<Record<string, unknown>>>`
      SELECT * FROM refresh_tokens WHERE id = ${createdToken.id}::uuid;
    `;
    const rowValues = Object.values(rawRow[0]).map((val) => String(val));
    const rawTokenFound = rowValues.some((v) => v.includes(pair1.rawToken));
    assert(
      rawTokenFound === false,
      'Raw Token Non-Storage Enforcement',
      'Raw 256-bit token does not exist anywhere in PostgreSQL storage'
    );

    // -------------------------------------------------------------------------
    // TEST 4: SUCCESSFUL TOKEN CONSUMPTION AND REPLACEMENT (ATOMIC CAS)
    // -------------------------------------------------------------------------
    const rotation1 = await refreshTokenRepository.rotateTokenAtomic(pair1.tokenHash);
    assert(
      rotation1.status === 'ROTATED' &&
        !!rotation1.childToken &&
        rotation1.familyId === createdToken.familyId,
      'Successful Token Consumption and Replacement (Atomic CAS)',
      `Rotated to child ID: ${rotation1.childToken?.id}`
    );

    // Verify old token state in DB
    const oldTokenDb = await refreshTokenRepository.findById(createdToken.id);
    assert(
      oldTokenDb?.revoked === true && oldTokenDb.replacedBy === rotation1.childToken?.id,
      'Old Token Revocation & Replacement Pointer Update',
      `Revoked: ${oldTokenDb?.revoked}, ReplacedBy: ${oldTokenDb?.replacedBy}`
    );

    // Verify child token state in DB
    const childTokenDb = await refreshTokenRepository.findById(rotation1.childToken!.id);
    assert(
      childTokenDb?.revoked === false &&
        childTokenDb?.familyId === createdToken.familyId &&
        childTokenDb?.replacedBy === null,
      'Child Token Active State & Lineage Retention',
      `Child Revoked: ${childTokenDb?.revoked}, FamilyId matches parent`
    );

    // -------------------------------------------------------------------------
    // TEST 5: CONCURRENT ROTATION ATTEMPTS (POSTGRESQL ROW LOCKING)
    // -------------------------------------------------------------------------
    // Attempt two simultaneous rotations on the newly active child token
    const childHash = rotation1.childToken!.tokenHash;
    const [concurrentResultA, concurrentResultB] = await Promise.all([
      refreshTokenRepository.rotateTokenAtomic(childHash),
      refreshTokenRepository.rotateTokenAtomic(childHash),
    ]);

    const statuses = [concurrentResultA.status, concurrentResultB.status];
    assert(
      statuses.includes('ROTATED') && statuses.includes('REUSE_DETECTED'),
      'Concurrent Rotation Attempts (Row-Level Lock Mutual Exclusion)',
      `Winner: ROTATED, Contender: REUSE_DETECTED (Results: [${statuses.join(', ')}])`
    );

    // -------------------------------------------------------------------------
    // TEST 6: REUSE DETECTION AND ENTIRE FAMILY REVOCATION
    // -------------------------------------------------------------------------
    // Set up a clean lineage: Token Root -> Token Child
    const cleanPairRoot = generateRefreshTokenPair();
    const cleanRootToken = await refreshTokenRepository.create({
      tokenHash: cleanPairRoot.tokenHash,
      userId: testUser.id,
    });

    const cleanRot1 = await refreshTokenRepository.rotateTokenAtomic(cleanPairRoot.tokenHash);
    assert(cleanRot1.status === 'ROTATED', 'Initial Rotation for Lineage Setup', 'Root rotated to Child');

    // Attack simulation: Adversary replays already-consumed cleanRootToken
    const replayAttackResult = await refreshTokenRepository.rotateTokenAtomic(cleanPairRoot.tokenHash);
    assert(
      replayAttackResult.status === 'REUSE_DETECTED',
      'Reuse Detection on Already-Revoked Token',
      'Replayed token caught with status REUSE_DETECTED'
    );

    // Verify that every token in the family was revoked
    const familyLineage = await refreshTokenRepository.findByFamilyId(cleanRootToken.familyId);
    const allRevoked = familyLineage.every((t) => t.revoked === true);
    assert(
      allRevoked && familyLineage.length === 2,
      'Complete Token Family Revocation on Confirmed Reuse',
      `All ${familyLineage.length} tokens in family ${cleanRootToken.familyId} revoked`
    );

    // Verify that child token can no longer be rotated
    const childRotationAfterFamilyRevocation = await refreshTokenRepository.rotateTokenAtomic(
      cleanRot1.childToken!.tokenHash
    );
    assert(
      childRotationAfterFamilyRevocation.status === 'REUSE_DETECTED',
      'Child Token Blocked Following Family Revocation',
      'Subsequent requests in revoked family fail closed'
    );

    // -------------------------------------------------------------------------
    // TEST 7: TRANSACTION ROLLBACK AFTER CHILD INSERTION FAILURE
    // -------------------------------------------------------------------------
    const rollbackPair = generateRefreshTokenPair();
    const rollbackToken = await refreshTokenRepository.create({
      tokenHash: rollbackPair.tokenHash,
      userId: testUser.id,
    });

    let caughtRollbackError = false;
    try {
      await refreshTokenRepository.rotateTokenAtomic(rollbackPair.tokenHash, {
        simulatedChildInsertFailure: true,
      });
    } catch (e: unknown) {
      if (e instanceof Error && e.message === 'SIMULATED_CHILD_INSERT_FAILURE') {
        caughtRollbackError = true;
      }
    }

    assert(
      caughtRollbackError,
      'Simulation of Database Failure During Child Creation',
      'Exception raised inside transaction block'
    );

    // Verify that rollback preserved the old token as active and unrevoked
    const tokenAfterRollback = await refreshTokenRepository.findById(rollbackToken.id);
    assert(
      tokenAfterRollback?.revoked === false && tokenAfterRollback.replacedBy === null,
      'Transaction Rollback Safety (Old Token Remains Active)',
      `Token state preserved: revoked=${tokenAfterRollback?.revoked}, replacedBy=${tokenAfterRollback?.replacedBy}`
    );

    // Verify that client retry succeeds cleanly
    const retryRotation = await refreshTokenRepository.rotateTokenAtomic(rollbackPair.tokenHash);
    assert(
      retryRotation.status === 'ROTATED',
      'Safe Client Retry Succeeds Following Rollback',
      'Old token rotated successfully on retry'
    );

    // -------------------------------------------------------------------------
    // TEST 8: EXPIRED TOKEN REJECTION
    // -------------------------------------------------------------------------
    const expiredPair = generateRefreshTokenPair();
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    await refreshTokenRepository.create({
      tokenHash: expiredPair.tokenHash,
      userId: testUser.id,
      expiresAt: oneHourAgo,
    });

    const expiredRotationResult = await refreshTokenRepository.rotateTokenAtomic(expiredPair.tokenHash);
    assert(
      expiredRotationResult.status === 'EXPIRED',
      'Expired Token Rejection',
      'Token with past expiration date rejected with status EXPIRED'
    );

    // -------------------------------------------------------------------------
    // TEST 9: SEVEN-DAY SLIDING EXPIRY CALCULATION
    // -------------------------------------------------------------------------
    const nowRef = new Date();
    const slidingExpiry = calculateSlidingExpiry(nowRef);
    const expectedExpiryTime = nowRef.getTime() + REFRESH_TOKEN_CONFIG.SLIDING_EXPIRY_MS;
    const diffMs = Math.abs(slidingExpiry.getTime() - expectedExpiryTime);

    assert(
      diffMs < 1000,
      'Seven-Day Sliding Expiry Calculation',
      `Calculated: ${slidingExpiry.toISOString()} (exact 7 days from reference)`
    );

    // -------------------------------------------------------------------------
    // TEST 10: THIRTY-DAY ABSOLUTE SESSION EXPIRY
    // -------------------------------------------------------------------------
    const ceilingPair = generateRefreshTokenPair();
    // Simulate family root created 31 days ago
    const thirtyOneDaysAgo = new Date(Date.now() - 31 * 24 * 60 * 60 * 1000);
    const ceilingRoot = await refreshTokenRepository.create({
      tokenHash: ceilingPair.tokenHash,
      userId: testUser.id,
      createdAt: thirtyOneDaysAgo,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // still unexpired sliding
    });

    const ceilingResult = await refreshTokenRepository.rotateTokenAtomic(ceilingPair.tokenHash);
    assert(
      ceilingResult.status === 'SESSION_MAX_CEILING_REACHED',
      'Thirty-Day Absolute Session Ceiling Enforcement',
      'Session older than 30 days rejected with SESSION_MAX_CEILING_REACHED'
    );

    const ceilingRootDb = await refreshTokenRepository.findById(ceilingRoot.id);
    assert(
      ceilingRootDb?.revoked === true,
      'Family Revocation on Session Ceiling Exceeded',
      'Tokens in expired family marked revoked'
    );

    // -------------------------------------------------------------------------
    // TEST 11: SINGLE SESSION LOGOUT REVOCATION
    // -------------------------------------------------------------------------
    const logoutPair = generateRefreshTokenPair();
    await refreshTokenRepository.create({
      tokenHash: logoutPair.tokenHash,
      userId: testUser.id,
    });

    const logoutRevoked = await refreshTokenRepository.revokeToken(logoutPair.tokenHash);
    assert(logoutRevoked === true, 'Single Session Logout Revocation', 'revokeToken returned true');

    const logoutDb = await refreshTokenRepository.findByHash(logoutPair.tokenHash);
    assert(logoutDb?.revoked === true, 'Database State After Single Logout', 'Token marked revoked');

    // -------------------------------------------------------------------------
    // TEST 12: LOGOUT-ALL USER SESSIONS REVOCATION
    // -------------------------------------------------------------------------
    // Create 3 active sessions for this user across distinct families
    const sess1 = generateRefreshTokenPair();
    const sess2 = generateRefreshTokenPair();
    const sess3 = generateRefreshTokenPair();

    await refreshTokenRepository.create({ tokenHash: sess1.tokenHash, userId: testUser.id });
    await refreshTokenRepository.create({ tokenHash: sess2.tokenHash, userId: testUser.id });
    await refreshTokenRepository.create({ tokenHash: sess3.tokenHash, userId: testUser.id });

    const revokedCount = await refreshTokenRepository.revokeAllUserTokens(testUser.id);
    assert(
      revokedCount >= 3,
      'Logout-All Sessions Revocation',
      `Revoked ${revokedCount} active refresh tokens for user across all devices`
    );

    const token1After = await refreshTokenRepository.findByHash(sess1.tokenHash);
    const token2After = await refreshTokenRepository.findByHash(sess2.tokenHash);
    const token3After = await refreshTokenRepository.findByHash(sess3.tokenHash);

    assert(
      token1After?.revoked === true &&
        token2After?.revoked === true &&
        token3After?.revoked === true,
      'All User Sessions Verified Inactive',
      'Desktop, mobile, and tablet sessions invalidated'
    );

  } finally {
    // Teardown: clean up test user cascade (cascades to refresh_tokens)
    await prisma.user.delete({
      where: { id: testUser.id },
    });
    console.log('[Teardown] Test user and associated refresh token records cleaned up.\n');
  }

  console.log('===============================================================');
  console.log(`   REFRESH TOKEN SUITE COMPLETE: ${passedTests}/${totalTests} TESTS PASSED`);
  if (failedTests > 0) {
    console.error(`   ❌ FAILED: ${failedTests} test(s) failed`);
  }
  console.log('===============================================================\n');

  return failedTests === 0;
}

// Allow standalone execution via `tsx src/tests/verifyRefreshToken.ts`
if (require.main === module) {
  runRefreshTokenVerificationSuite()
    .then((success) => process.exit(success ? 0 : 1))
    .catch((err) => {
      console.error('Fatal error during refresh token verification suite:', err);
      process.exit(1);
    });
}
