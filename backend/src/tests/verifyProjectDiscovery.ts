import dotenv from 'dotenv';
import path from 'path';

// Force load .env and switch to test database before loading Prisma, Mongo, or Express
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
import { createApp } from '../server';
import { signAccessToken } from '../utils/jwt';
import { hashPassword } from '../utils/password';
import { projectRepository } from '../repositories/project.repository';
import { UserRole } from '@prisma/client';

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

export async function runProjectDiscoverySuite(): Promise<boolean> {
  console.log('\n===============================================================');
  console.log('   CAUSECHAIN PHASE 5.3.2: SECURE PROJECT DISCOVERY SUITE      ');
  console.log('===============================================================\n');

  const app = createApp({ nodeEnv: 'test' });
  const server = http.createServer(app);

  await new Promise<void>((resolve) => server.listen(0, resolve));
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://localhost:${port}`;

  // Unique timestamp for test isolation
  const runId = Date.now();

  // Test Entities
  let userA: any;
  let userB: any;
  let userC: any; // User with 0 projects
  let adminUser: any;

  let tokenA: string;
  let tokenB: string;
  let tokenC: string;
  let tokenAdmin: string;

  let projectA1: any;
  let projectA2: any;
  let projectB1: any;

  try {
    // -------------------------------------------------------------------------
    // Setup Test Users and Cryptographic Access Tokens
    // -------------------------------------------------------------------------
    const pwdHash = await hashPassword('ValidPassphrase123#');

    userA = await prisma.user.create({
      data: {
        email: `architect.a.${runId}@causechain.test`,
        name: 'Architect Alice',
        passwordHash: pwdHash,
        role: UserRole.ARCHITECT,
      },
    });

    userB = await prisma.user.create({
      data: {
        email: `architect.b.${runId}@causechain.test`,
        name: 'Architect Bob',
        passwordHash: pwdHash,
        role: UserRole.ARCHITECT,
      },
    });

    userC = await prisma.user.create({
      data: {
        email: `isolated.c.${runId}@causechain.test`,
        name: 'Viewer Charlie',
        passwordHash: pwdHash,
        role: UserRole.VIEWER,
      },
    });

    adminUser = await prisma.user.create({
      data: {
        email: `global.admin.${runId}@causechain.test`,
        name: 'Global Supervisor Admin',
        passwordHash: pwdHash,
        role: UserRole.ADMIN,
      },
    });

    tokenA = signAccessToken({
      sub: userA.id,
      email: userA.email,
      name: userA.name,
      globalRole: userA.role,
    });

    tokenB = signAccessToken({
      sub: userB.id,
      email: userB.email,
      name: userB.name,
      globalRole: userB.role,
    });

    tokenC = signAccessToken({
      sub: userC.id,
      email: userC.email,
      name: userC.name,
      globalRole: userC.role,
    });

    tokenAdmin = signAccessToken({
      sub: adminUser.id,
      email: adminUser.email,
      name: adminUser.name,
      globalRole: adminUser.role,
    });

    // -------------------------------------------------------------------------
    // Setup Initial Projects
    // -------------------------------------------------------------------------
    projectA1 = await projectRepository.create({
      slug: `alice-primary-${runId}`,
      name: 'Alice Primary Workspace',
      description: 'Zero-trust ingress proxy architecture',
      category: 'Security & Auth',
      ownerId: userA.id,
    });
    await projectRepository.addMember(projectA1.id, userA.id, 'Supervisor');

    projectA2 = await projectRepository.create({
      slug: `alice-secondary-${runId}`,
      name: 'Alice Secondary Workspace',
      description: 'Distributed ledger sharding kernel',
      category: 'Database & Search',
      ownerId: userA.id,
    });
    await projectRepository.addMember(projectA2.id, userA.id, 'Supervisor');

    projectB1 = await projectRepository.create({
      slug: `bob-core-${runId}`,
      name: 'Bob Core Payment Network',
      description: 'High-frequency transaction coordinator',
      category: 'Data Pipeline',
      ownerId: userB.id,
    });
    await projectRepository.addMember(projectB1.id, userB.id, 'Supervisor');

    // =========================================================================
    // TEST 1: Unauthenticated Access Rejection (HTTP 401)
    // =========================================================================
    {
      const res = await fetch(`${baseUrl}/api/projects`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      const body: any = await res.json();

      assert(
        res.status === 401 && body.code === 'AUTHENTICATION_REQUIRED',
        'Unauthenticated access rejected with HTTP 401 and AUTHENTICATION_REQUIRED code',
        `Status: ${res.status}, Code: ${body.code}`
      );
    }

    // =========================================================================
    // TEST 2: User with Zero Projects Returns Empty Array
    // =========================================================================
    {
      const res = await fetch(`${baseUrl}/api/projects`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${tokenC}`,
          Accept: 'application/json',
        },
      });
      const body: any = await res.json();

      assert(
        res.status === 200 &&
          body.status === 'success' &&
          Array.isArray(body.data?.projects) &&
          body.data.projects.length === 0 &&
          body.data.total === 0,
        'User with zero projects receives empty array without error',
        `Projects count: ${body.data?.projects?.length}, Total: ${body.data?.total}`
      );
    }

    // =========================================================================
    // TEST 3: Authenticated Listing of Multiple Authorized Projects (User A)
    // =========================================================================
    {
      const res = await fetch(`${baseUrl}/api/projects`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${tokenA}`,
          Accept: 'application/json',
        },
      });
      const body: any = await res.json();

      const projects = body.data?.projects || [];
      const hasA1 = projects.some((p: any) => p.id === projectA1.id);
      const hasA2 = projects.some((p: any) => p.id === projectA2.id);

      assert(
        res.status === 200 &&
          body.status === 'success' &&
          projects.length === 2 &&
          hasA1 &&
          hasA2,
        'User A correctly retrieves all and only their 2 authorized projects',
        `Returned count: ${projects.length}, IDs found: ${hasA1 && hasA2}`
      );

      // Verify schema and field projection
      const sample = projects[0];
      const hasExpectedFields =
        typeof sample.id === 'string' &&
        typeof sample.name === 'string' &&
        typeof sample.description === 'string' &&
        typeof sample.category === 'string' &&
        typeof sample.status === 'string' &&
        typeof sample.healthScore === 'number' &&
        sample.owner &&
        Array.isArray(sample.teamMembers) &&
        typeof sample.decisionCount === 'number';

      assert(
        hasExpectedFields,
        'Project listing returns strongly typed structure adhering to frontend contracts',
        `Sample: ${sample.name} (${sample.id})`
      );
    }

    // =========================================================================
    // TEST 4: Cross-User Project Isolation
    // =========================================================================
    {
      // User A must NOT see Bob's project
      const resA = await fetch(`${baseUrl}/api/projects`, {
        headers: { Authorization: `Bearer ${tokenA}`, Accept: 'application/json' },
      });
      const bodyA: any = await resA.json();
      const userAProjects = bodyA.data?.projects || [];
      const userASeesBob = userAProjects.some((p: any) => p.id === projectB1.id);

      // User B must NOT see Alice's projects
      const resB = await fetch(`${baseUrl}/api/projects`, {
        headers: { Authorization: `Bearer ${tokenB}`, Accept: 'application/json' },
      });
      const bodyB: any = await resB.json();
      const userBProjects = bodyB.data?.projects || [];
      const userBSeesAlice = userBProjects.some(
        (p: any) => p.id === projectA1.id || p.id === projectA2.id
      );

      assert(
        !userASeesBob && !userBSeesAlice,
        'Cross-user project boundary strictly isolated (zero data leakage)',
        `User A sees Bob: ${userASeesBob}, User B sees Alice: ${userBSeesAlice}`
      );
    }

    // =========================================================================
    // TEST 5: Project Membership Grants Discovery
    // =========================================================================
    {
      // Add User B as collaborator to Alice's project A1
      await projectRepository.addMember(projectA1.id, userB.id, 'Lead Reviewer');

      const res = await fetch(`${baseUrl}/api/projects`, {
        headers: { Authorization: `Bearer ${tokenB}`, Accept: 'application/json' },
      });
      const body: any = await res.json();
      const projects = body.data?.projects || [];

      const seesA1 = projects.some((p: any) => p.id === projectA1.id);
      const seesB1 = projects.some((p: any) => p.id === projectB1.id);
      const seesA2 = projects.some((p: any) => p.id === projectA2.id);

      assert(
        seesA1 && seesB1 && !seesA2 && projects.length === 2,
        'Collaborator membership correctly grants project visibility while preserving unshared isolation',
        `User B total: ${projects.length}, Shared A1: ${seesA1}, Non-shared A2: ${seesA2}`
      );
    }

    // =========================================================================
    // TEST 6: Removed Membership Immediately Revokes Visibility
    // =========================================================================
    {
      // Remove User B from project A1
      await projectRepository.removeMember(projectA1.id, userB.id);

      const res = await fetch(`${baseUrl}/api/projects`, {
        headers: { Authorization: `Bearer ${tokenB}`, Accept: 'application/json' },
      });
      const body: any = await res.json();
      const projects = body.data?.projects || [];

      const seesA1 = projects.some((p: any) => p.id === projectA1.id);

      assert(
        !seesA1 && projects.length === 1 && projects[0].id === projectB1.id,
        'Removed membership immediately revokes project discovery in real time',
        `Sees A1 after deletion: ${seesA1}, Remaining count: ${projects.length}`
      );
    }

    // =========================================================================
    // TEST 7: Global Administrator Visibility
    // =========================================================================
    {
      const res = await fetch(`${baseUrl}/api/projects`, {
        headers: { Authorization: `Bearer ${tokenAdmin}`, Accept: 'application/json' },
      });
      const body: any = await res.json();
      const projects = body.data?.projects || [];

      // Global admin should see all projects
      const seesA1 = projects.some((p: any) => p.id === projectA1.id);
      const seesA2 = projects.some((p: any) => p.id === projectA2.id);
      const seesB1 = projects.some((p: any) => p.id === projectB1.id);

      assert(
        seesA1 && seesA2 && seesB1,
        'Global Administrator role successfully traverses platform workspaces for governance oversight',
        `Total visible to admin: ${projects.length}`
      );
    }

    // =========================================================================
    // TEST 8: Pagination Validation & Boundaries
    // =========================================================================
    {
      // Negative page
      const resNegPage = await fetch(`${baseUrl}/api/projects?page=-1`, {
        headers: { Authorization: `Bearer ${tokenA}`, Accept: 'application/json' },
      });
      const bodyNegPage: any = await resNegPage.json();

      assert(
        resNegPage.status === 400 && bodyNegPage.code === 'INVALID_PAGINATION',
        'Negative page parameter rejected with HTTP 400 and INVALID_PAGINATION',
        `Status: ${resNegPage.status}, Code: ${bodyNegPage.code}`
      );

      // Oversized limit (>100)
      const resOverLimit = await fetch(`${baseUrl}/api/projects?limit=999`, {
        headers: { Authorization: `Bearer ${tokenA}`, Accept: 'application/json' },
      });
      const bodyOverLimit: any = await resOverLimit.json();

      assert(
        resOverLimit.status === 400 && bodyOverLimit.code === 'INVALID_PAGINATION',
        'Oversized limit parameter (>100) rejected with HTTP 400 and INVALID_PAGINATION',
        `Status: ${resOverLimit.status}, Code: ${bodyOverLimit.code}`
      );

      // Valid pagination query
      const resValidPage = await fetch(`${baseUrl}/api/projects?page=1&limit=1`, {
        headers: { Authorization: `Bearer ${tokenA}`, Accept: 'application/json' },
      });
      const bodyValidPage: any = await resValidPage.json();

      assert(
        resValidPage.status === 200 &&
          bodyValidPage.data?.projects.length === 1 &&
          bodyValidPage.data?.total === 2 &&
          bodyValidPage.data?.totalPages === 2,
        'Valid pagination query returns exact slice and totalPages metadata',
        `Page count: ${bodyValidPage.data?.projects.length}, Total: ${bodyValidPage.data?.total}`
      );
    }

    // =========================================================================
    // TEST 9: Authenticated Project Creation (POST /api/projects)
    // =========================================================================
    {
      const payload = {
        name: `New Cryptographic Workspace ${runId}`,
        description: 'Post-quantum key encapsulation mechanism',
        category: 'Security & Auth',
      };

      const res = await fetch(`${baseUrl}/api/projects`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${tokenA}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const body: any = await res.json();

      assert(
        res.status === 201 &&
          body.status === 'success' &&
          body.data?.project?.id &&
          body.data.project.ownerId === userA.id,
        'Authenticated user can create project and automatically becomes owner & supervisor',
        `Created ID: ${body.data?.project?.id}, Owner: ${body.data?.project?.ownerId}`
      );

      // Verify created project appears in subsequent GET /api/projects
      const resList = await fetch(`${baseUrl}/api/projects`, {
        headers: { Authorization: `Bearer ${tokenA}`, Accept: 'application/json' },
      });
      const bodyList: any = await resList.json();
      const projects = bodyList.data?.projects || [];
      const hasNewProject = projects.some((p: any) => p.id === body.data?.project?.id);

      assert(
        hasNewProject && projects.length === 3,
        'Newly created workspace is immediately discoverable in project listing',
        `User A total projects now: ${projects.length}`
      );
    }

    // =========================================================================
    // TEST 10: Invalid Project Creation Payload Rejection
    // =========================================================================
    {
      const res = await fetch(`${baseUrl}/api/projects`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${tokenA}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({ name: 'A' }), // Sub-3 characters
      });
      const body: any = await res.json();

      assert(
        res.status === 400 && body.code === 'INVALID_PROJECT_NAME',
        'Sub-3 character project name rejected with HTTP 400 and INVALID_PROJECT_NAME',
        `Status: ${res.status}, Code: ${body.code}`
      );
    }
  } finally {
    // Teardown test server
    server.close();

    // Clean up created entities
    try {
      if (userA) {
        await prisma.decision.deleteMany({ where: { authorId: userA.id } });
        await prisma.projectMember.deleteMany({ where: { userId: userA.id } });
        await prisma.project.deleteMany({ where: { ownerId: userA.id } });
        await prisma.user.delete({ where: { id: userA.id } }).catch(() => {});
      }
      if (userB) {
        await prisma.decision.deleteMany({ where: { authorId: userB.id } });
        await prisma.projectMember.deleteMany({ where: { userId: userB.id } });
        await prisma.project.deleteMany({ where: { ownerId: userB.id } });
        await prisma.user.delete({ where: { id: userB.id } }).catch(() => {});
      }
      if (userC) {
        await prisma.user.delete({ where: { id: userC.id } }).catch(() => {});
      }
      if (adminUser) {
        await prisma.user.delete({ where: { id: adminUser.id } }).catch(() => {});
      }
    } catch {
      // Ignore cleanup error
    }
  }

  console.log('\n===============================================================');
  console.log(`PROJECT DISCOVERY SUITE: ${totalTests} Total | ${passedTests} Passed | ${failedTests} Failed`);
  console.log('===============================================================\n');

  return failedTests === 0;
}

// Auto-run if invoked directly via tsx
if (require.main === module) {
  runProjectDiscoverySuite()
    .then((success) => process.exit(success ? 0 : 1))
    .catch((err) => {
      console.error('Fatal suite execution error:', err);
      process.exit(1);
    });
}
