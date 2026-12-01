import dotenv from 'dotenv';
import path from 'path';

// Force load .env
dotenv.config({ path: path.resolve(process.cwd(), '.env') });
process.env.NODE_ENV = 'test';

import http from 'http';
import { AddressInfo } from 'net';
import { connectMongo, disconnectMongo } from '../config/mongo';

/**
 * CAUSECHAIN Phase 3.3.2 / Milestone 5
 * Route Environment Boundary & Production Safety Verification Suite
 *
 * Verifies that the RBAC demonstration router (/api/rbac-test) and authentication
 * test router (/api/auth-test) are strictly mounted in 'development' and 'test',
 * and NEVER exposed when NODE_ENV === 'production'.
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

async function startEphemeralServer(nodeEnv: string): Promise<{
  server: http.Server;
  baseUrl: string;
}> {
  const { createApp } = await import('../server');
  const app = createApp({ nodeEnv });
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address() as AddressInfo;
      const baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve({ server, baseUrl });
    });
  });
}

export async function runRouteBoundaryVerificationSuite(): Promise<boolean> {
  console.log('\n===============================================================');
  console.log('   CAUSECHAIN M5: ROUTE ENVIRONMENT BOUNDARY SUITE             ');
  console.log('===============================================================\n');

  await connectMongo();

  try {
    // =========================================================================
    // 1. DEVELOPMENT ENVIRONMENT
    // =========================================================================
  const devInstance = await startEphemeralServer('development');
  try {
    const resDevHealth = await fetch(`${devInstance.baseUrl}/api/health`);
    const bodyDevHealth = await resDevHealth.json();
    assert(
      resDevHealth.status === 200 && (bodyDevHealth.status === 'ok' || bodyDevHealth.status === 'healthy'),
      '[Development] Core Health Endpoint Accessible',
      `Status: ${resDevHealth.status}`
    );

    const resDevRbacPublic = await fetch(`${devInstance.baseUrl}/api/rbac-test/public`);
    const bodyDevRbacPublic = await resDevRbacPublic.json();
    assert(
      resDevRbacPublic.status === 200 && bodyDevRbacPublic.access === 'public',
      '[Development] RBAC Test Router Mounted',
      `Status: ${resDevRbacPublic.status}`
    );

    const resDevRbacAccess = await fetch(
      `${devInstance.baseUrl}/api/rbac-test/projects/00000000-0000-0000-0000-000000000000/access`
    );
    assert(
      resDevRbacAccess.status === 401,
      '[Development] Project Authorization Protected Endpoints Accessible to Middleware',
      `Status: ${resDevRbacAccess.status} (401 Unauthorized)`
    );

    const resDevAuthPublic = await fetch(`${devInstance.baseUrl}/api/auth-test/public`);
    assert(
      resDevAuthPublic.status === 200,
      '[Development] Auth Test Router Mounted',
      `Status: ${resDevAuthPublic.status}`
    );
  } finally {
    await new Promise<void>((resolve) => devInstance.server.close(() => resolve()));
  }

  // =========================================================================
  // 2. TEST ENVIRONMENT
  // =========================================================================
  const testInstance = await startEphemeralServer('test');
  try {
    const resTestHealth = await fetch(`${testInstance.baseUrl}/api/health`);
    assert(
      resTestHealth.status === 200,
      '[Test] Core Health Endpoint Accessible',
      `Status: ${resTestHealth.status}`
    );

    const resTestRbacPublic = await fetch(`${testInstance.baseUrl}/api/rbac-test/public`);
    assert(
      resTestRbacPublic.status === 200,
      '[Test] RBAC Test Router Mounted',
      `Status: ${resTestRbacPublic.status}`
    );

    const resTestRbacAccess = await fetch(
      `${testInstance.baseUrl}/api/rbac-test/projects/00000000-0000-0000-0000-000000000000/access`
    );
    assert(
      resTestRbacAccess.status === 401,
      '[Test] Project Authorization Protected Endpoints Accessible to Middleware',
      `Status: ${resTestRbacAccess.status} (401 Unauthorized)`
    );

    const resTestAuthPublic = await fetch(`${testInstance.baseUrl}/api/auth-test/public`);
    assert(
      resTestAuthPublic.status === 200,
      '[Test] Auth Test Router Mounted',
      `Status: ${resTestAuthPublic.status}`
    );
  } finally {
    await new Promise<void>((resolve) => testInstance.server.close(() => resolve()));
  }

  // =========================================================================
  // 3. PRODUCTION ENVIRONMENT (BOUNDARY SECURITY CHECK)
  // =========================================================================
  const prodInstance = await startEphemeralServer('production');
  try {
    // 3a. Health route must remain fully operational in production
    const resProdHealth = await fetch(`${prodInstance.baseUrl}/api/health`);
    const bodyProdHealth = await resProdHealth.json();
    assert(
      resProdHealth.status === 200 && (bodyProdHealth.status === 'ok' || bodyProdHealth.status === 'healthy'),
      '[Production] Core Health Endpoint Remains Available (200 OK)',
      `Status: ${resProdHealth.status}`
    );

    // 3b. Demonstration RBAC public endpoint must return 404 Not Found
    const resProdRbacPublic = await fetch(`${prodInstance.baseUrl}/api/rbac-test/public`);
    assert(
      resProdRbacPublic.status === 404,
      '[Production] RBAC Demonstration Router Not Mounted (404 Not Found)',
      `Status: ${resProdRbacPublic.status}`
    );

    // 3c. Demonstration project access endpoint must return 404 Not Found
    const resProdRbacAccess = await fetch(
      `${prodInstance.baseUrl}/api/rbac-test/projects/00000000-0000-0000-0000-000000000000/access`
    );
    assert(
      resProdRbacAccess.status === 404,
      '[Production] Demonstration Project Authorization Endpoint Excluded (404 Not Found)',
      `Status: ${resProdRbacAccess.status}`
    );

    // 3d. Demonstration ownership transfer endpoint must return 404 Not Found
    const resProdTransfer = await fetch(
      `${prodInstance.baseUrl}/api/rbac-test/projects/00000000-0000-0000-0000-000000000000/transfer-ownership`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newOwnerId: '00000000-0000-0000-0000-000000000000' }),
      }
    );
    assert(
      resProdTransfer.status === 404,
      '[Production] Demonstration Ownership-Transfer Endpoint Excluded (404 Not Found)',
      `Status: ${resProdTransfer.status}`
    );

    // 3e. Demonstration member removal endpoint must return 404 Not Found
    const resProdRemoveMember = await fetch(
      `${prodInstance.baseUrl}/api/rbac-test/projects/00000000-0000-0000-0000-000000000000/members/00000000-0000-0000-0000-000000000000`,
      { method: 'DELETE' }
    );
    assert(
      resProdRemoveMember.status === 404,
      '[Production] Demonstration Member-Management Endpoint Excluded (404 Not Found)',
      `Status: ${resProdRemoveMember.status}`
    );

    // 3f. Demonstration role update endpoint must return 404 Not Found
    const resProdRoleUpdate = await fetch(
      `${prodInstance.baseUrl}/api/rbac-test/projects/00000000-0000-0000-0000-000000000000/members/00000000-0000-0000-0000-000000000000/role`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newRole: 'Supervisor' }),
      }
    );
    assert(
      resProdRoleUpdate.status === 404,
      '[Production] Demonstration Role-Update Endpoint Excluded (404 Not Found)',
      `Status: ${resProdRoleUpdate.status}`
    );

    // 3g. Demonstration capability-protected decision endpoint must return 404 Not Found
    const resProdDecisions = await fetch(
      `${prodInstance.baseUrl}/api/rbac-test/projects/00000000-0000-0000-0000-000000000000/decisions`,
      { method: 'POST' }
    );
    assert(
      resProdDecisions.status === 404,
      '[Production] Demonstration Capability-Protected Route Excluded (404 Not Found)',
      `Status: ${resProdDecisions.status}`
    );

    // 3h. Demonstration auth-test router must also return 404 Not Found
    const resProdAuthPublic = await fetch(`${prodInstance.baseUrl}/api/auth-test/public`);
    assert(
      resProdAuthPublic.status === 404,
      '[Production] Auth Test Router Excluded (404 Not Found)',
      `Status: ${resProdAuthPublic.status}`
    );
    } finally {
      await new Promise<void>((resolve) => prodInstance.server.close(() => resolve()));
    }
  } finally {
    await disconnectMongo();
  }

  console.log('\n===============================================================');
  console.log(`   ROUTE BOUNDARY SUITE COMPLETE: ${passedTests}/${totalTests} TESTS PASSED`);
  console.log('===============================================================\n');

  return failedTests === 0;
}

// Allow direct CLI execution: tsx src/tests/verifyRouteBoundary.ts
if (require.main === module) {
  runRouteBoundaryVerificationSuite()
    .then((success) => {
      process.exit(success ? 0 : 1);
    })
    .catch((err) => {
      console.error('Route boundary verification suite fatal error:', err);
      process.exit(1);
    });
}
