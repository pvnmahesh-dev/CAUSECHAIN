import express from 'express';
import http from 'http';
import { AddressInfo } from 'net';
import { DecisionStatus } from '../lib/prisma';
import {
  DecisionController,
  ALLOWED_DECISION_STATUS_TRANSITIONS,
  getRequiredCapabilityForStatusTransition,
} from '../controllers/decision.controller';
import { errorHandler } from '../middleware/errorHandler';
import { csrfGuard } from '../middleware/csrfGuard';
import { ROLE_CAPABILITIES, OWNER_CAPABILITIES } from '../types/rbac';

/**
 * CAUSECHAIN Verification Suite: Decision Status Workflow Transitions & RBAC
 * Self-contained Express + Controller test covering transition validation,
 * capability enforcement, cross-project boundary checks, and happy-path transitions.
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

export async function runDecisionStatusWorkflowSuite(): Promise<boolean> {
  console.log('\n===============================================================');
  console.log('   CAUSECHAIN FEATURE TEST: DECISION STATUS WORKFLOW & RBAC    ');
  console.log('===============================================================\n');

  process.env.NODE_ENV = 'test';

  // 1. Pure domain transition map & capability helper checks
  assert(
    ALLOWED_DECISION_STATUS_TRANSITIONS[DecisionStatus.DRAFT].includes(DecisionStatus.UNDER_REVIEW) &&
      !ALLOWED_DECISION_STATUS_TRANSITIONS[DecisionStatus.DRAFT].includes(DecisionStatus.APPROVED),
    '1.1 DRAFT can transition to UNDER_REVIEW but cannot skip directly to APPROVED'
  );
  assert(
    getRequiredCapabilityForStatusTransition(DecisionStatus.APPROVED) === 'DECISION_APPROVE' &&
      getRequiredCapabilityForStatusTransition(DecisionStatus.ARCHIVED) === 'DECISION_APPROVE' &&
      getRequiredCapabilityForStatusTransition(DecisionStatus.UNDER_REVIEW) === 'DECISION_SUBMIT_REVIEW',
    '1.2 Target status maps to exact governance capability'
  );

  // 2. Express + DecisionController integration with deterministic in-memory stub repository
  const projectId = '11111111-1111-4111-8111-111111111111';
  const foreignProjectId = '22222222-2222-4222-8222-222222222222';
  const decisionId = '33333333-3333-4333-8333-333333333333';

  let currentStatus: DecisionStatus = DecisionStatus.DRAFT;
  const mockRepo: any = {
    findById: async (id: string) => {
      if (id !== decisionId) return null;
      return {
        id: decisionId,
        code: 'DEC-401',
        projectId,
        status: currentStatus,
      };
    },
    updateStatus: async (id: string, nextStatus: DecisionStatus) => {
      currentStatus = nextStatus;
      return {
        id,
        code: 'DEC-401',
        projectId,
        status: currentStatus,
      };
    },
  };

  const controller = new DecisionController(mockRepo);
  let activeRole: 'Reporter' | 'Responder' | 'Dispatcher' | 'Owner' = 'Dispatcher';
  let requestProjectId = projectId;

  const app = express();
  app.use(express.json());
  app.patch(
    '/api/projects/:projectId/decisions/:id/status',
    (req, _res, next) => {
      req.user = {
        id: '99999999-9999-4999-8999-999999999999',
        email: 'architect@causechain.test',
        name: 'Test Architect',
        globalRole: 'ARCHITECT',
      };
      const caps =
        activeRole === 'Owner' ? OWNER_CAPABILITIES : ROLE_CAPABILITIES[activeRole];
      req.project = {
        id: requestProjectId,
        slug: 'test-workspace',
        name: 'Test Workspace',
        ownerId: '99999999-9999-4999-8999-999999999999',
        isOwner: activeRole === 'Owner',
        memberRole: activeRole === 'Owner' ? 'Supervisor' : activeRole,
        capabilities: caps,
      };
      next();
    },
    csrfGuard,
    (req, res, next) => controller.updateStatus(req, res, next)
  );
  app.use(errorHandler);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const port = (server.address() as AddressInfo).port;
  const endpoint = `http://localhost:${port}/api/projects/${projectId}/decisions/${decisionId}/status`;

  const patchStatus = async (body: Record<string, unknown>, includeOrigin = true) => {
    const res = await fetch(endpoint, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...(includeOrigin ? { Origin: 'http://localhost:3000' } : {}),
      },
      body: JSON.stringify(body),
    });
    return { status: res.status, body: (await res.json()) as any };
  };

  try {
    // Missing status
    const missing = await patchStatus({});
    assert(
      missing.status === 400 && missing.body.code === 'MISSING_PARAMETER',
      '2.1 Missing status body rejected with 400 MISSING_PARAMETER',
      `Status: ${missing.status}, Code: ${missing.body.code}`
    );

    // Invalid enum status
    const invalidEnum = await patchStatus({ status: 'UNKNOWN_STATE' });
    assert(
      invalidEnum.status === 400 && invalidEnum.body.code === 'INVALID_PARAMETER',
      '2.2 Invalid status enum rejected with 400 INVALID_PARAMETER',
      `Status: ${invalidEnum.status}, Code: ${invalidEnum.body.code}`
    );

    // Disallowed transition DRAFT -> APPROVED
    const skipApprove = await patchStatus({ status: 'APPROVED' });
    assert(
      skipApprove.status === 400 && skipApprove.body.code === 'INVALID_PARAMETER',
      '2.3 Direct DRAFT -> APPROVED transition rejected cleanly',
      `Message: ${skipApprove.body.message}`
    );

    // Reporter lacks DECISION_SUBMIT_REVIEW
    activeRole = 'Reporter';
    const reporterDenied = await patchStatus({ status: 'under-review' });
    assert(
      reporterDenied.status === 403 && reporterDenied.body.code === 'INSUFFICIENT_CAPABILITY',
      '2.4 Reporter rejected on UNDER_REVIEW transition (403 INSUFFICIENT_CAPABILITY)'
    );

    // Responder CAN submit DRAFT -> UNDER_REVIEW (also checks lowercase normalization)
    activeRole = 'Responder';
    const submitReview = await patchStatus({ status: 'under-review' });
    assert(
      submitReview.status === 200 && submitReview.body.data?.decision?.status === DecisionStatus.UNDER_REVIEW,
      '2.5 Responder transitions DRAFT -> UNDER_REVIEW with case/hyphen normalization'
    );

    // Responder CANNOT approve UNDER_REVIEW -> APPROVED
    const responderApproveDenied = await patchStatus({ status: 'APPROVED' });
    assert(
      responderApproveDenied.status === 403 &&
        responderApproveDenied.body.code === 'INSUFFICIENT_CAPABILITY',
      '2.6 Responder blocked from approving decision (403 INSUFFICIENT_CAPABILITY)'
    );

    // Cross-project boundary isolation
    activeRole = 'Dispatcher';
    requestProjectId = foreignProjectId;
    const crossProject = await patchStatus({ status: 'APPROVED' });
    assert(
      crossProject.status === 403 && crossProject.body.code === 'FORBIDDEN_NOT_MEMBER',
      '2.7 Foreign project context rejected before mutating status'
    );
    requestProjectId = projectId;

    // Dispatcher CAN approve UNDER_REVIEW -> APPROVED
    const approved = await patchStatus({ status: 'APPROVED' });
    assert(
      approved.status === 200 && approved.body.data?.decision?.status === DecisionStatus.APPROVED,
      '2.8 Dispatcher transitions UNDER_REVIEW -> APPROVED successfully'
    );

    // Self-transition APPROVED -> APPROVED rejected
    const noOp = await patchStatus({ status: 'APPROVED' });
    assert(
      noOp.status === 400 && noOp.body.code === 'INVALID_PARAMETER',
      '2.9 Redundant self-transition rejected with 400 INVALID_PARAMETER'
    );

    // CSRF guard enforcement on mutating endpoint
    const csrfBlocked = await patchStatus({ status: 'ARCHIVED' }, false);
    assert(
      csrfBlocked.status === 403 && csrfBlocked.body.code === 'CSRF_ORIGIN_MISMATCH',
      '2.10 Uncredentialed cross-site PATCH rejected by csrfGuard (403 CSRF_ORIGIN_MISMATCH)'
    );
  } finally {
    server.close();
  }

  console.log('\n===============================================================');
  console.log(`DECISION STATUS WORKFLOW SUITE: ${totalTests} Total | ${passedTests} Passed | ${failedTests} Failed`);
  console.log('===============================================================\n');

  return failedTests === 0;
}

if (require.main === module) {
  runDecisionStatusWorkflowSuite()
    .then((ok) => process.exit(ok ? 0 : 1))
    .catch((err) => {
      console.error('Fatal suite error:', err);
      process.exit(1);
    });
}
