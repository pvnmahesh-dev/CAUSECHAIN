import dotenv from 'dotenv';
import path from 'path';

// Force load .env
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

// Switch active PostgreSQL database to TEST_DATABASE_URL before loading any Prisma client
const testUrl =
  process.env.TEST_DATABASE_URL ||
  process.env.DATABASE_URL?.replace('/causechain_dev', '/causechain_test');

if (testUrl) {
  process.env.DATABASE_URL = testUrl;
}

// Switch active MongoDB database to TEST_MONGODB_URI before connecting
const testMongoUri =
  process.env.TEST_MONGODB_URI ||
  process.env.MONGODB_URI?.replace('/causechain_dev', '/causechain_test');

if (testMongoUri) {
  process.env.TEST_MONGODB_URI = testMongoUri;
}

process.env.NODE_ENV = 'test';

async function runAllSuites(): Promise<boolean> {
  console.log('===============================================================');
  console.log('   CAUSECHAIN COMPREHENSIVE DATABASE VERIFICATION HARNESS      ');
  console.log('===============================================================\n');

  let relationalSuccess = false;
  let mongoSuccess = false;
  let hybridSuccess = false;
  let cryptoSuccess = false;
  let tokenSuccess = false;
  let authMiddlewareSuccess = false;
  let rbacSuccess = false;
  let boundarySuccess = false;
  let lifecycleSuccess = false;
  let contextResolutionSuccess = false;
  let decisionApiSuccess = false;
  let decisionConcurrencySuccess = false;
  let evidenceSecuritySuccess = false;
  let advancedFeaturesSuccess = false;
  let aiCouncilSuccess = false;

  // Clean slate pre-test isolation
  try {
    const prisma = (await import('../config/database')).default;
    await prisma.$executeRawUnsafe(
      `DELETE FROM decision_evidence_refs WHERE checksum_sha256 = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'`
    );
  } catch {
    // Ignore pre-suite cleanup failure
  }

  // Suite 1: PostgreSQL + Prisma Relational Verification
  try {
    const { runVerificationSuite } = await import('./verifyRelationalLayer');
    relationalSuccess = await runVerificationSuite();
  } catch (err) {
    console.error('Relational suite encountered fatal error:', err);
  }

  // Suite 2: MongoDB + Mongoose Document Verification
  try {
    const { runMongoVerificationSuite } = await import('./verifyMongoLayer');
    mongoSuccess = await runMongoVerificationSuite();
  } catch (err) {
    console.error('MongoDB suite encountered fatal error:', err);
  }

  // Suite 3: Hybrid Cross-Database & Failure Recovery Verification
  try {
    const { runHybridVerificationSuite } = await import('./verifyHybridLayer');
    hybridSuccess = await runHybridVerificationSuite();
  } catch (err) {
    console.error('Hybrid suite encountered fatal error:', err);
  }

  // Suite 4: Cryptographic & JWT Security Verification (Phase 3.3.2 Milestone 1)
  try {
    const { runCryptoVerificationSuite } = await import('./verifyCryptoLayer');
    cryptoSuccess = await runCryptoVerificationSuite();
  } catch (err) {
    console.error('Cryptographic suite encountered fatal error:', err);
  }

  // Suite 5: Refresh Token Repository & Atomic CAS Rotation (Phase 3.3.2 Milestone 2)
  try {
    const { runRefreshTokenVerificationSuite } = await import('./verifyRefreshToken');
    tokenSuccess = await runRefreshTokenVerificationSuite();
  } catch (err) {
    console.error('Refresh token suite encountered fatal error:', err);
  }

  // Suite 6: Express Authentication Middleware & Route Protection (Phase 3.3.2 Milestone 4)
  try {
    const { runAuthMiddlewareVerificationSuite } = await import('./verifyAuthMiddleware');
    authMiddlewareSuccess = await runAuthMiddlewareVerificationSuite();
  } catch (err) {
    console.error('Auth middleware suite encountered fatal error:', err);
  }

  // Suite 7: Capability-Based RBAC & Governance Invariants (Phase 3.3.2 Milestone 5)
  try {
    const { runRbacVerificationSuite } = await import('./verifyRbacLayer');
    rbacSuccess = await runRbacVerificationSuite();
  } catch (err) {
    console.error('RBAC suite encountered fatal error:', err);
  }

  // Suite 8: Route Environment Boundary & Production Safety (M5 Correction)
  try {
    const { runRouteBoundaryVerificationSuite } = await import('./verifyRouteBoundary');
    boundarySuccess = await runRouteBoundaryVerificationSuite();
  } catch (err) {
    console.error('Route boundary suite encountered fatal error:', err);
  }

  // Suite 9: Authentication Controllers & Session Lifecycle (Phase 3.3.2 Milestone 6)
  try {
    const { runAuthLifecycleVerificationSuite } = await import('./verifyAuthLifecycle');
    lifecycleSuccess = await runAuthLifecycleVerificationSuite();
  } catch (err) {
    console.error('Auth lifecycle suite encountered fatal error:', err);
  }

  // Suite 10: Parameter Validation & Context Resolution (Phase 3.3.2 Milestone 7 Stage 1)
  try {
    const { runContextResolutionVerificationSuite } = await import('./verifyContextResolution');
    contextResolutionSuccess = await runContextResolutionVerificationSuite();
  } catch (err) {
    console.error('Context resolution suite encountered fatal error:', err);
  }

  // Suite 11: Production Decision REST API & Governance (Phase 3.3.2 Milestone 7 Stage 2)
  try {
    const { runDecisionApiVerificationSuite } = await import('./verifyDecisionApi');
    decisionApiSuccess = await runDecisionApiVerificationSuite();
  } catch (err) {
    console.error('Decision API suite encountered fatal error:', err);
  }

  // Suite 12: Decision Concurrency Hardening (Phase 3.3.2 Milestone 7 Stage 2)
  try {
    const { runDecisionConcurrencyVerificationSuite } = await import(
      './verifyDecisionConcurrency'
    );
    decisionConcurrencySuccess = await runDecisionConcurrencyVerificationSuite();
  } catch (err) {
    console.error('Decision concurrency suite encountered fatal error:', err);
  }

  // Suite 13: Evidence Security & Integration Layer (Phase 3.3.2 Milestone 7 Stage 3)
  try {
    const { runEvidenceSecurityVerificationSuite } = await import(
      './verifyEvidenceSecurity'
    );
    evidenceSecuritySuccess = await runEvidenceSecurityVerificationSuite();
  } catch (err) {
    console.error('Evidence security suite encountered fatal error:', err);
  }

  // Suite 14: Advanced Business API & Features (Phase 3.3.3)
  try {
    const { runAdvancedFeaturesVerificationSuite } = await import(
      './verifyAdvancedFeatures'
    );
    advancedFeaturesSuccess = await runAdvancedFeaturesVerificationSuite();
  } catch (err) {
    console.error('Advanced features suite encountered fatal error:', err);
  }

  // Suite 15: AI Decision Council (Phase 4)
  try {
    const { runAiCouncilVerificationSuite } = await import(
      './verifyAiCouncil'
    );
    aiCouncilSuccess = await runAiCouncilVerificationSuite();
  } catch (err) {
    console.error('AI Council verification suite encountered fatal error:', err);
  }

  console.log('===============================================================');
  console.log('                   FINAL VERIFICATION SUMMARY                  ');
  console.log('===============================================================');
  console.log(`Relational Layer (PostgreSQL 16):   ${relationalSuccess ? '✅ PASSED' : '❌ FAILED'}`);
  console.log(`Document Layer (MongoDB 8.0):       ${mongoSuccess ? '✅ PASSED' : '❌ FAILED'}`);
  console.log(`Hybrid Layer (Cross-DB & Storage):  ${hybridSuccess ? '✅ PASSED' : '❌ FAILED'}`);
  console.log(`Cryptographic Layer (Argon2id/JWT): ${cryptoSuccess ? '✅ PASSED' : '❌ FAILED'}`);
  console.log(`Refresh Token Layer (CAS Rotation): ${tokenSuccess ? '✅ PASSED' : '❌ FAILED'}`);
  console.log(`Auth Middleware Layer (RFC 6750):   ${authMiddlewareSuccess ? '✅ PASSED' : '❌ FAILED'}`);
  console.log(`RBAC & Governance Layer (M5):       ${rbacSuccess ? '✅ PASSED' : '❌ FAILED'}`);
  console.log(`Route Boundary Layer (Prod Safety): ${boundarySuccess ? '✅ PASSED' : '❌ FAILED'}`);
  console.log(`Auth Lifecycle Layer (M6):          ${lifecycleSuccess ? '✅ PASSED' : '❌ FAILED'}`);
  console.log(`Context Resolution Layer (M7.1):    ${contextResolutionSuccess ? '✅ PASSED' : '❌ FAILED'}`);
  console.log(`Decision REST API Layer (M7.2):     ${decisionApiSuccess ? '✅ PASSED' : '❌ FAILED'}`);
  console.log(`Decision Concurrency Layer (M7.2):  ${decisionConcurrencySuccess ? '✅ PASSED' : '❌ FAILED'}`);
  console.log(`Evidence Security Layer (M7.3):     ${evidenceSecuritySuccess ? '✅ PASSED' : '❌ FAILED'}`);
  console.log(`Advanced Business API Layer (P3.3): ${advancedFeaturesSuccess ? '✅ PASSED' : '❌ FAILED'}`);
  console.log(`AI Decision Council Layer (P4):     ${aiCouncilSuccess ? '✅ PASSED' : '❌ FAILED'}`);
  console.log('===============================================================\n');

  return (
    relationalSuccess &&
    mongoSuccess &&
    hybridSuccess &&
    cryptoSuccess &&
    tokenSuccess &&
    authMiddlewareSuccess &&
    rbacSuccess &&
    boundarySuccess &&
    lifecycleSuccess &&
    contextResolutionSuccess &&
    decisionApiSuccess &&
    decisionConcurrencySuccess &&
    evidenceSecuritySuccess &&
    advancedFeaturesSuccess &&
    aiCouncilSuccess
  );
}

runAllSuites()
  .then((success) => {
    process.exit(success ? 0 : 1);
  })
  .catch((err) => {
    console.error('Test execution fatal error:', err);
    process.exit(1);
  });

