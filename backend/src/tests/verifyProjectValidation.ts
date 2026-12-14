import express from 'express';
import http from 'http';
import { AddressInfo } from 'net';
import { ProjectStatus } from '../lib/prisma';
import { ProjectController } from '../controllers/project.controller';
import { validateUuidParam } from '../middleware/validateParams';
import { errorHandler } from '../middleware/errorHandler';

/**
 * CAUSECHAIN Regression Suite: Project Status Filter & Ownership Transfer UUID Validation
 * Verifies:
 * 1. GET /api/projects normalizes lowercase/hyphenated status filters to ProjectStatus enum.
 * 2. GET /api/projects rejects unknown status filters with 400 INVALID_PARAMETER before DB query.
 * 3. POST /api/projects/:projectId/transfer-ownership rejects malformed projectId & newOwnerId UUIDs
 *    with 400 MALFORMED_UUID before reaching SQL/Prisma execution.
 */

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function assert(condition: boolean, testName: string, detail?: string): void {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`✅ PASS - ${testName}${detail ? ` (${detail})` : ''}`);
  } else {
    failedTests++;
    console.error(`❌ FAIL - ${testName}${detail ? ` (${detail})` : ''}`);
  }
}

export async function runProjectValidationRegressionSuite(): Promise<boolean> {
  console.log('\n===============================================================');
  console.log('   CAUSECHAIN REGRESSION TEST: PROJECT VALIDATION HARDENING    ');
  console.log('===============================================================\n');

  process.env.NODE_ENV = 'test';

  let lastRepoStatusFilter: unknown = undefined;
  let findManyCalls = 0;
  let transferCalls = 0;
  let lastTransferTarget: string | undefined;

  const stubRepo: any = {
    findManyForUser: async (_userId: string, _isAdmin: boolean, options: any) => {
      findManyCalls++;
      lastRepoStatusFilter = options.status;
      return { projects: [], total: 0 };
    },
    transferOwnershipSafe: async (
      projectId: string,
      _currentUserId: string,
      newOwnerId: string
    ) => {
      transferCalls++;
      lastTransferTarget = newOwnerId;
      return { id: projectId, ownerId: newOwnerId };
    },
  };

  const controller = new ProjectController(stubRepo);
  const projectId = '11111111-1111-4111-8111-111111111111';
  const validNewOwnerId = '22222222-2222-4222-8222-222222222222';

  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.user = {
      id: '99999999-9999-4999-8999-999999999999',
      email: 'owner@causechain.test',
      name: 'Owner User',
      globalRole: 'ARCHITECT',
    };
    next();
  });

  app.get('/api/projects', (req, res, next) => controller.list(req, res, next));
  app.post(
    '/api/projects/:projectId/transfer-ownership',
    validateUuidParam('projectId'),
    (req, _res, next) => {
      req.project = {
        id: req.params.projectId as string,
        slug: 'test-ws',
        name: 'Test Workspace',
        ownerId: '99999999-9999-4999-8999-999999999999',
        isOwner: true,
        memberRole: 'Supervisor',
        capabilities: [],
      };
      next();
    },
    (req, res, next) => controller.transferOwnership(req, res, next)
  );
  app.use(errorHandler);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://localhost:${port}`;

  try {
    // 1. Lowercase 'active' status filter normalizes to ProjectStatus.ACTIVE
    const activeRes = await fetch(`${baseUrl}/api/projects?status=active`);
    const activeBody: any = await activeRes.json();
    assert(
      activeRes.status === 200 &&
        activeBody.status === 'success' &&
        lastRepoStatusFilter === ProjectStatus.ACTIVE,
      '1.1 Lowercase ?status=active normalizes to ProjectStatus.ACTIVE',
      `Received repo filter: ${String(lastRepoStatusFilter)}`
    );

    // 2. Hyphenated 'in-review' normalizes to ProjectStatus.IN_REVIEW
    const inReviewRes = await fetch(`${baseUrl}/api/projects?status=in-review`);
    assert(
      inReviewRes.status === 200 && lastRepoStatusFilter === ProjectStatus.IN_REVIEW,
      '1.2 Hyphenated ?status=in-review normalizes to ProjectStatus.IN_REVIEW',
      `Received repo filter: ${String(lastRepoStatusFilter)}`
    );

    // 3. Invalid status rejected before repository invocation
    const callsBeforeInvalid = findManyCalls;
    const invalidStatusRes = await fetch(`${baseUrl}/api/projects?status=not_a_real_status`);
    const invalidStatusBody: any = await invalidStatusRes.json();
    assert(
      invalidStatusRes.status === 400 &&
        invalidStatusBody.code === 'INVALID_PARAMETER' &&
        findManyCalls === callsBeforeInvalid,
      '1.3 Invalid ?status rejected with 400 INVALID_PARAMETER prior to DB query',
      `Status: ${invalidStatusRes.status}, Code: ${invalidStatusBody.code}`
    );

    // 4. Malformed :projectId param rejected by validateUuidParam
    const badProjRes = await fetch(`${baseUrl}/api/projects/not-a-uuid/transfer-ownership`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ newOwnerId: validNewOwnerId }),
    });
    const badProjBody: any = await badProjRes.json();
    assert(
      badProjRes.status === 400 &&
        badProjBody.code === 'MALFORMED_UUID' &&
        transferCalls === 0,
      '2.1 Malformed :projectId on transfer-ownership rejected with 400 MALFORMED_UUID',
      `Status: ${badProjRes.status}, Code: ${badProjBody.code}`
    );

    // 5. Missing newOwnerId preserves MISSING_NEW_OWNER_ID 400 error
    const missingOwnerRes = await fetch(
      `${baseUrl}/api/projects/${projectId}/transfer-ownership`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newOwnerId: '   ' }),
      }
    );
    const missingOwnerBody: any = await missingOwnerRes.json();
    assert(
      missingOwnerRes.status === 400 &&
        missingOwnerBody.code === 'MISSING_NEW_OWNER_ID' &&
        transferCalls === 0,
      '2.2 Blank newOwnerId rejected with 400 MISSING_NEW_OWNER_ID',
      `Status: ${missingOwnerRes.status}, Code: ${missingOwnerBody.code}`
    );

    // 6. Malformed newOwnerId rejected with MALFORMED_UUID before DB query
    const badOwnerRes = await fetch(
      `${baseUrl}/api/projects/${projectId}/transfer-ownership`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newOwnerId: 'not-a-valid-uuid' }),
      }
    );
    const badOwnerBody: any = await badOwnerRes.json();
    assert(
      badOwnerRes.status === 400 &&
        badOwnerBody.code === 'MALFORMED_UUID' &&
        transferCalls === 0,
      '2.3 Non-UUID newOwnerId rejected with 400 MALFORMED_UUID prior to DB query',
      `Status: ${badOwnerRes.status}, Code: ${badOwnerBody.code}`
    );

    // 7. Valid UUID newOwnerId succeeds cleanly
    const validOwnerRes = await fetch(
      `${baseUrl}/api/projects/${projectId}/transfer-ownership`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ newOwnerId: ` ${validNewOwnerId} ` }),
      }
    );
    const validOwnerBody: any = await validOwnerRes.json();
    assert(
      validOwnerRes.status === 200 &&
        validOwnerBody.project?.ownerId === validNewOwnerId &&
        transferCalls === 1 &&
        lastTransferTarget === validNewOwnerId,
      '2.4 Valid trimmed UUID newOwnerId completes ownership transfer cleanly'
    );
  } finally {
    server.close();
  }

  console.log('\n===============================================================');
  console.log(`PROJECT VALIDATION SUITE: ${totalTests} Total | ${passedTests} Passed | ${failedTests} Failed`);
  console.log('===============================================================\n');

  return failedTests === 0;
}

if (require.main === module) {
  runProjectValidationRegressionSuite()
    .then((ok) => process.exit(ok ? 0 : 1))
    .catch((err) => {
      console.error('Fatal suite error:', err);
      process.exit(1);
    });
}
