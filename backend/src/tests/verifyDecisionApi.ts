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
import { connectMongo, disconnectMongo } from '../config/mongo';
import { signAccessToken } from '../utils/jwt';
import { hashPassword } from '../utils/password';
import { UserRole, DecisionStatus } from '@prisma/client';
import { EvidenceDocumentModel } from '../models/evidenceDocument.model';
import { createApp } from '../server';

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

interface RequestOptions {
  method?: string;
  token?: string;
  body?: any;
  headers?: Record<string, string>;
}

interface HttpResponse {
  status: number;
  headers: Headers;
  body: any;
}

export async function runDecisionApiVerificationSuite(): Promise<boolean> {
  console.log('\n===============================================================');
  console.log('   CAUSECHAIN M7 STAGE 2: PRODUCTION DECISION REST API SUITE   ');
  console.log('===============================================================\n');

  // Verify test database isolation guard
  const currentDbUrl = process.env.DATABASE_URL || '';
  if (!currentDbUrl.includes('causechain_test')) {
    throw new Error(
      `ISOLATION ABORT: Test suite must run against 'causechain_test'. Got: ${currentDbUrl}`
    );
  }

  await connectMongo();

  // Clean up existing test data
  await prisma.decisionRevision.deleteMany({});
  await prisma.decisionEvidenceRef.deleteMany({});
  await prisma.assumption.deleteMany({});
  await prisma.alternative.deleteMany({});
  await prisma.decisionReviewer.deleteMany({});
  await prisma.decisionRelationship.deleteMany({});
  await prisma.scenario.deleteMany({});
  await prisma.decision.deleteMany({});
  await prisma.projectMember.deleteMany({});
  await prisma.project.deleteMany({});
  await prisma.user.deleteMany({
    where: {
      email: {
        in: [
          'owner@causechain.test',
          'supervisor@causechain.test',
          'dispatcher@causechain.test',
          'responder@causechain.test',
          'reporter@causechain.test',
          'outsider@causechain.test',
          'admin@causechain.test',
        ],
      },
    },
  });

  await EvidenceDocumentModel.deleteMany({
    project_id: { $regex: /^00000000-0000-0000/ },
  });

  const dummyPasswordHash = await hashPassword('SecureP@ssw0rd123!');

  // Seed Users
  const ownerUser = await prisma.user.create({
    data: {
      id: '00000000-0000-0000-0000-000000000101',
      email: 'owner@causechain.test',
      passwordHash: dummyPasswordHash,
      name: 'Project Owner',
      role: UserRole.ARCHITECT,
      isActive: true,
    },
  });

  const supervisorUser = await prisma.user.create({
    data: {
      id: '00000000-0000-0000-0000-000000000102',
      email: 'supervisor@causechain.test',
      passwordHash: dummyPasswordHash,
      name: 'Project Supervisor',
      role: UserRole.ARCHITECT,
      isActive: true,
    },
  });

  const dispatcherUser = await prisma.user.create({
    data: {
      id: '00000000-0000-0000-0000-000000000103',
      email: 'dispatcher@causechain.test',
      passwordHash: dummyPasswordHash,
      name: 'Project Dispatcher',
      role: UserRole.ARCHITECT,
      isActive: true,
    },
  });

  const responderUser = await prisma.user.create({
    data: {
      id: '00000000-0000-0000-0000-000000000104',
      email: 'responder@causechain.test',
      passwordHash: dummyPasswordHash,
      name: 'Project Responder',
      role: UserRole.REVIEWER,
      isActive: true,
    },
  });

  const reporterUser = await prisma.user.create({
    data: {
      id: '00000000-0000-0000-0000-000000000105',
      email: 'reporter@causechain.test',
      passwordHash: dummyPasswordHash,
      name: 'Project Reporter',
      role: UserRole.VIEWER,
      isActive: true,
    },
  });

  const outsiderUser = await prisma.user.create({
    data: {
      id: '00000000-0000-0000-0000-000000000106',
      email: 'outsider@causechain.test',
      passwordHash: dummyPasswordHash,
      name: 'Outsider User',
      role: UserRole.VIEWER,
      isActive: true,
    },
  });

  const adminUser = await prisma.user.create({
    data: {
      id: '00000000-0000-0000-0000-000000000107',
      email: 'admin@causechain.test',
      passwordHash: dummyPasswordHash,
      name: 'Global Administrator',
      role: UserRole.ADMIN,
      isActive: true,
    },
  });

  // Seed Projects
  const projectAlpha = await prisma.project.create({
    data: {
      id: '00000000-0000-0000-0000-000000000201',
      name: 'Project Alpha',
      slug: 'project-alpha',
      description: 'Alpha workspace for decision testing',
      ownerId: ownerUser.id,
      category: 'ENTERPRISE',
    },
  });

  const projectBeta = await prisma.project.create({
    data: {
      id: '00000000-0000-0000-0000-000000000202',
      name: 'Project Beta',
      slug: 'project-beta',
      description: 'Beta workspace for cross-project isolation testing',
      ownerId: outsiderUser.id,
      category: 'INFRASTRUCTURE',
    },
  });

  // Enroll Members in Project Alpha
  await prisma.projectMember.createMany({
    data: [
      {
        projectId: projectAlpha.id,
        userId: supervisorUser.id,
        roleTitle: 'Supervisor',
      },
      {
        projectId: projectAlpha.id,
        userId: dispatcherUser.id,
        roleTitle: 'Dispatcher',
      },
      {
        projectId: projectAlpha.id,
        userId: responderUser.id,
        roleTitle: 'Responder',
      },
      {
        projectId: projectAlpha.id,
        userId: reporterUser.id,
        roleTitle: 'Reporter',
      },
    ],
  });

  // Generate Access Tokens with strictly scoped claims
  const tokenOwner = signAccessToken({
    sub: ownerUser.id,
    email: ownerUser.email,
    name: ownerUser.name,
    globalRole: ownerUser.role,
  });
  const tokenSupervisor = signAccessToken({
    sub: supervisorUser.id,
    email: supervisorUser.email,
    name: supervisorUser.name,
    globalRole: supervisorUser.role,
  });
  const tokenDispatcher = signAccessToken({
    sub: dispatcherUser.id,
    email: dispatcherUser.email,
    name: dispatcherUser.name,
    globalRole: dispatcherUser.role,
  });
  const tokenResponder = signAccessToken({
    sub: responderUser.id,
    email: responderUser.email,
    name: responderUser.name,
    globalRole: responderUser.role,
  });
  const tokenReporter = signAccessToken({
    sub: reporterUser.id,
    email: reporterUser.email,
    name: reporterUser.name,
    globalRole: reporterUser.role,
  });
  const tokenOutsider = signAccessToken({
    sub: outsiderUser.id,
    email: outsiderUser.email,
    name: outsiderUser.name,
    globalRole: outsiderUser.role,
  });
  const tokenAdmin = signAccessToken({
    sub: adminUser.id,
    email: adminUser.email,
    name: adminUser.name,
    globalRole: adminUser.role,
  });

  // Seed MongoDB Evidence Document for cross-database isolation check
  const evidenceDoc = await EvidenceDocumentModel.create({
    title: 'Benchmark Proof',
    file_name: 'benchmark.pdf',
    file_size_bytes: 1048576,
    mime_type: 'application/pdf',
    checksum_sha256: 'a1b2c3d4e5f678901234567890abcdef1234567890abcdef1234567890abcdef',
    storage_path: `storage/evidence/${projectAlpha.id}/benchmark.pdf`,
    type: 'benchmark',
    verification_status: 'verified',
    ingestion_status: 'active',
    confidence_score: 95,
    summary: 'Vector index latency benchmarking proof',
    extracted_content: {},
    linked_decisions: [],
    project_id: projectAlpha.id,
    uploaded_by: {
      user_id: supervisorUser.id,
      name: supervisorUser.name,
      email: supervisorUser.email,
    },
  });

  // Start Express Test App using production server factory
  const app = createApp({ nodeEnv: 'test' });
  const server = http.createServer(app);

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });

  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  async function req(routePath: string, options: RequestOptions = {}): Promise<HttpResponse> {
    const url = `${baseUrl}${routePath}`;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      // CSRF guard: valid Origin and X-Requested-With in test env
      Origin: 'http://localhost:3000',
      'X-Requested-With': 'XMLHttpRequest',
      ...(options.headers || {}),
    };

    if (options.token) {
      headers['Authorization'] = `Bearer ${options.token}`;
    }

    const fetchOptions: RequestInit = {
      method: options.method || 'GET',
      headers,
    };

    if (options.body && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(fetchOptions.method!)) {
      fetchOptions.body = JSON.stringify(options.body);
    }

    const res = await fetch(url, fetchOptions);
    let body: any = null;
    const text = await res.text();
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }

    return {
      status: res.status,
      headers: res.headers,
      body,
    };
  }

  try {
    // =========================================================================
    // 1. Unauthenticated decision list rejected (401)
    // =========================================================================
    {
      const res = await req(`/api/projects/${projectAlpha.id}/decisions`);
      assert(
        res.status === 401 && res.body?.code === 'AUTHENTICATION_REQUIRED',
        'Scenario 1: Unauthenticated decision list is rejected with 401 AUTHENTICATION_REQUIRED',
        `Status: ${res.status}, Code: ${res.body?.code}`
      );
    }

    // =========================================================================
    // 2. Unauthenticated decision creation rejected (401)
    // =========================================================================
    {
      const res = await req(`/api/projects/${projectAlpha.id}/decisions`, {
        method: 'POST',
        body: {
          code: 'DEC-001',
          title: 'Unauthenticated ADR',
          description: 'Should fail',
          reasoning: 'None',
          expectedOutcome: 'None',
        },
      });
      assert(
        res.status === 401 && res.body?.code === 'AUTHENTICATION_REQUIRED',
        'Scenario 2: Unauthenticated decision creation is rejected with 401 AUTHENTICATION_REQUIRED',
        `Status: ${res.status}, Code: ${res.body?.code}`
      );
    }

    // =========================================================================
    // 3. Reporter can read decisions (200), but cannot create (403 INSUFFICIENT_CAPABILITY)
    // =========================================================================
    {
      const resList = await req(`/api/projects/${projectAlpha.id}/decisions`, {
        token: tokenReporter,
      });
      assert(
        resList.status === 200 && Array.isArray(resList.body?.data?.decisions),
        'Scenario 3A: Reporter can read decisions (200 OK)',
        `Status: ${resList.status}`
      );

      const resCreate = await req(`/api/projects/${projectAlpha.id}/decisions`, {
        method: 'POST',
        token: tokenReporter,
        body: {
          code: 'DEC-REPORTER',
          title: 'Reporter Decision',
          description: 'Should be rejected',
          reasoning: 'Lack DECISION_CREATE',
          expectedOutcome: 'Forbidden',
        },
      });
      assert(
        resCreate.status === 403 && resCreate.body?.code === 'INSUFFICIENT_CAPABILITY',
        'Scenario 3B: Reporter cannot create decisions (403 INSUFFICIENT_CAPABILITY)',
        `Status: ${resCreate.status}, Code: ${resCreate.body?.code}`
      );
    }

    // =========================================================================
    // 4. Responder cannot create decisions (403 INSUFFICIENT_CAPABILITY)
    // =========================================================================
    {
      const res = await req(`/api/projects/${projectAlpha.id}/decisions`, {
        method: 'POST',
        token: tokenResponder,
        body: {
          code: 'DEC-RESPONDER',
          title: 'Responder Decision',
          description: 'Should be rejected',
          reasoning: 'Responders only review',
          expectedOutcome: 'Forbidden',
        },
      });
      assert(
        res.status === 403 && res.body?.code === 'INSUFFICIENT_CAPABILITY',
        'Scenario 4: Responder cannot create decisions (403 INSUFFICIENT_CAPABILITY)',
        `Status: ${res.status}, Code: ${res.body?.code}`
      );
    }

    // =========================================================================
    // 5. Dispatcher can create a decision (201)
    // =========================================================================
    let decisionAlpha1Id = '';
    {
      const res = await req(`/api/projects/${projectAlpha.id}/decisions`, {
        method: 'POST',
        token: tokenDispatcher,
        body: {
          code: 'DEC-101',
          title: 'Adopt PostgreSQL for Relational Metadata',
          description: 'Evaluate PostgreSQL as primary ACID ledger for architecture decisions.',
          category: 'ARCHITECTURE',
          priority: 'HIGH',
          riskScore: 25,
          reasoning: 'PostgreSQL provides robust ACID guarantees and JSONB support.',
          expectedOutcome: 'High throughput, zero drift in decision records.',
          assumptions: [
            { statement: 'Team is familiar with relational schema modeling' },
          ],
          alternatives: [
            {
              name: 'DynamoDB',
              pros: ['Managed service', 'Infinite horizontal scale'],
              cons: ['Eventual consistency complexities', 'Higher query cost'],
              rejectionReason: 'Strict relational ACID guarantees required for governance.',
            },
          ],
        },
      });

      assert(
        res.status === 201 &&
          res.body?.data?.decision?.code === 'DEC-101' &&
          res.body?.data?.decision?.status === 'DRAFT',
        'Scenario 5: Dispatcher can create a decision (201 Created)',
        `Status: ${res.status}, Decision Code: ${res.body?.data?.decision?.code}`
      );
      decisionAlpha1Id = res.body?.data?.decision?.id;
    }

    // =========================================================================
    // 6. Author identity is derived strictly from req.user.id
    // =========================================================================
    {
      const res = await req(
        `/api/projects/${projectAlpha.id}/decisions/${decisionAlpha1Id}`,
        {
          token: tokenDispatcher,
        }
      );
      assert(
        res.status === 200 &&
          res.body?.data?.decision?.authorId === dispatcherUser.id &&
          res.body?.data?.decision?.author?.email === dispatcherUser.email,
        'Scenario 6: Author identity is strictly derived from req.user.id',
        `AuthorId: ${res.body?.data?.decision?.authorId}`
      );
    }

    // =========================================================================
    // 7. Client cannot spoof authorId in body
    // =========================================================================
    {
      const res = await req(`/api/projects/${projectAlpha.id}/decisions`, {
        method: 'POST',
        token: tokenDispatcher,
        body: {
          code: 'DEC-SPOOF-AUTHOR',
          title: 'Spoofed Author Attempt',
          description: 'Client sends admin user ID in request body',
          reasoning: 'Testing author spoofing resistance',
          expectedOutcome: 'Server ignores spoofed body authorId',
          authorId: adminUser.id, // Attacker tries to impersonate Admin as author
        },
      });

      assert(
        res.status === 201 &&
          res.body?.data?.decision?.authorId === dispatcherUser.id &&
          res.body?.data?.decision?.authorId !== adminUser.id,
        'Scenario 7: Client cannot spoof authorId; server strictly uses req.user.id',
        `AuthorId recorded: ${res.body?.data?.decision?.authorId} (Dispatcher: ${dispatcherUser.id})`
      );
    }

    // =========================================================================
    // 8. Client cannot spoof projectId in body or query
    // =========================================================================
    {
      const res = await req(
        `/api/projects/${projectAlpha.id}/decisions?projectId=${projectBeta.id}`,
        {
          method: 'POST',
          token: tokenDispatcher,
          body: {
            code: 'DEC-SPOOF-PROJECT',
            title: 'Spoofed Project Attempt',
            description: 'Client passes Beta project in query and body',
            reasoning: 'Testing project spoofing resistance',
            expectedOutcome: 'Server ignores query/body and uses route/verified project',
            projectId: projectBeta.id, // Attacker tries to inject into Project Beta
          },
        }
      );

      assert(
        res.status === 201 &&
          res.body?.data?.decision?.projectId === projectAlpha.id &&
          res.body?.data?.decision?.projectId !== projectBeta.id,
        'Scenario 8: Client cannot spoof projectId; server strictly uses verified req.project.id',
        `ProjectId recorded: ${res.body?.data?.decision?.projectId} (Alpha: ${projectAlpha.id})`
      );
    }

    // Seed a decision in Project Beta for cross-project isolation tests
    const decisionBeta = await prisma.decision.create({
      data: {
        code: 'DEC-BETA-01',
        title: 'Project Beta Standalone Decision',
        description: 'Belongs strictly to Project Beta',
        reasoning: 'Cross-project boundary verification',
        expectedOutcome: 'Isolated',
        projectId: projectBeta.id,
        authorId: outsiderUser.id,
        status: DecisionStatus.DRAFT,
      },
    });

    // =========================================================================
    // 9. Cross-project decision retrieval rejected
    // =========================================================================
    {
      const res = await req(
        `/api/projects/${projectAlpha.id}/decisions/${decisionBeta.id}`,
        {
          token: tokenDispatcher,
        }
      );
      assert(
        res.status === 403 && res.body?.code === 'FORBIDDEN_NOT_MEMBER',
        'Scenario 9: Cross-project decision retrieval is rejected with 403 FORBIDDEN_NOT_MEMBER',
        `Status: ${res.status}, Code: ${res.body?.code}`
      );
    }

    // =========================================================================
    // 10. Cross-project decision update rejected
    // =========================================================================
    {
      const res = await req(
        `/api/projects/${projectAlpha.id}/decisions/${decisionBeta.id}`,
        {
          method: 'PUT',
          token: tokenAdmin,
          body: {
            title: 'Tampered Title on Beta Decision',
          },
        }
      );
      assert(
        res.status === 403 && res.body?.code === 'FORBIDDEN_NOT_MEMBER',
        'Scenario 10: Cross-project decision update is rejected with 403 FORBIDDEN_NOT_MEMBER',
        `Status: ${res.status}, Code: ${res.body?.code}`
      );
    }

    // =========================================================================
    // 11. Cross-project decision deletion rejected
    // =========================================================================
    {
      const res = await req(
        `/api/projects/${projectAlpha.id}/decisions/${decisionBeta.id}`,
        {
          method: 'DELETE',
          token: tokenOwner,
        }
      );
      assert(
        res.status === 403 && res.body?.code === 'FORBIDDEN_NOT_MEMBER',
        'Scenario 11: Cross-project decision deletion is rejected with 403 FORBIDDEN_NOT_MEMBER',
        `Status: ${res.status}, Code: ${res.body?.code}`
      );
    }

    // =========================================================================
    // 12. Draft author can edit their own draft (200)
    // =========================================================================
    {
      const res = await req(
        `/api/projects/${projectAlpha.id}/decisions/${decisionAlpha1Id}`,
        {
          method: 'PUT',
          token: tokenDispatcher,
          body: {
            title: 'Adopt PostgreSQL for Relational Metadata (Author Revision 1)',
            reasoning: 'Updated reasoning with detailed latency benchmarks.',
            changeSummary: 'Clarified latency constraints in reasoning',
          },
        }
      );

      assert(
        res.status === 200 &&
          res.body?.data?.decision?.title ===
            'Adopt PostgreSQL for Relational Metadata (Author Revision 1)' &&
          res.body?.data?.revision !== undefined,
        'Scenario 12: Draft author can edit their own draft (200 OK with revision)',
        `Status: ${res.status}, Revision Version: ${res.body?.data?.revision?.version}`
      );
    }

    // Seed a second decision in Alpha authored by Project Owner
    const decisionAlphaByOwner = await prisma.decision.create({
      data: {
        code: 'DEC-OWNER-01',
        title: 'Project Owner Draft Decision',
        description: 'Authored strictly by Owner',
        reasoning: 'Owner author governance test',
        expectedOutcome: 'Only Owner or Supervisor can edit',
        projectId: projectAlpha.id,
        authorId: ownerUser.id,
        status: DecisionStatus.DRAFT,
      },
    });

    // =========================================================================
    // 13. Dispatcher cannot edit another author's draft (403 FORBIDDEN_NOT_AUTHOR)
    // =========================================================================
    {
      const res = await req(
        `/api/projects/${projectAlpha.id}/decisions/${decisionAlphaByOwner.id}`,
        {
          method: 'PUT',
          token: tokenDispatcher,
          body: {
            title: 'Unauthorized Dispatcher Edit',
          },
        }
      );

      assert(
        res.status === 403 && res.body?.code === 'FORBIDDEN_NOT_AUTHOR',
        "Scenario 13: Dispatcher cannot edit another author's draft (403 FORBIDDEN_NOT_AUTHOR)",
        `Status: ${res.status}, Code: ${res.body?.code}`
      );
    }

    // =========================================================================
    // 14. Supervisor can edit another author's draft (200)
    // =========================================================================
    {
      const res = await req(
        `/api/projects/${projectAlpha.id}/decisions/${decisionAlpha1Id}`,
        {
          method: 'PUT',
          token: tokenSupervisor,
          body: {
            title: 'Adopt PostgreSQL for Relational Metadata (Supervisor Review)',
            reasoning: 'Supervisor appended disaster recovery SLAs.',
            changeSummary: 'Appended DR SLAs and recovery point objectives',
          },
        }
      );

      assert(
        res.status === 200 &&
          res.body?.data?.decision?.title ===
            'Adopt PostgreSQL for Relational Metadata (Supervisor Review)' &&
          res.body?.data?.revision?.authorId === supervisorUser.id,
        "Scenario 14: Supervisor can edit another author's draft (200 OK)",
        `Status: ${res.status}, Revision Author: ${res.body?.data?.revision?.authorId}`
      );
    }

    // Seed an APPROVED decision in Alpha to test immutability invariants
    const approvedDecision = await prisma.decision.create({
      data: {
        code: 'DEC-APPROVED-01',
        title: 'Approved Canonical Architecture',
        description: 'This decision has completed review and is approved.',
        reasoning: 'Full council sign-off',
        expectedOutcome: 'Production deploy',
        projectId: projectAlpha.id,
        authorId: ownerUser.id,
        status: DecisionStatus.APPROVED,
      },
    });

    // =========================================================================
    // 15. Non-draft decision core fields cannot be modified (409 DECISION_NOT_DRAFT)
    // =========================================================================
    {
      const res = await req(
        `/api/projects/${projectAlpha.id}/decisions/${approvedDecision.id}`,
        {
          method: 'PUT',
          token: tokenSupervisor,
          body: {
            title: 'Attempted Modification of Approved Decision',
          },
        }
      );

      assert(
        res.status === 409 && res.body?.code === 'DECISION_NOT_DRAFT',
        'Scenario 15: Non-draft decision modification rejected (409 DECISION_NOT_DRAFT)',
        `Status: ${res.status}, Code: ${res.body?.code}`
      );
    }

    // =========================================================================
    // 16. Update creates an immutable revision snapshot
    // =========================================================================
    {
      const revisions = await prisma.decisionRevision.findMany({
        where: { decisionId: decisionAlpha1Id },
        orderBy: { createdAt: 'asc' },
      });

      assert(
        revisions.length >= 2,
        'Scenario 16A: Atomic update creates revision entries in decision_revisions',
        `Revision count: ${revisions.length}`
      );

      const firstRevision = revisions[0];
      const snapshot = firstRevision.snapshot as any;
      assert(
        snapshot &&
          snapshot.title === 'Adopt PostgreSQL for Relational Metadata' &&
          firstRevision.version === 'v1.1' &&
          firstRevision.authorId === dispatcherUser.id,
        'Scenario 16B: Revision snapshot preserves historical pre-update state',
        `Version: ${firstRevision.version}, Snapshot title: '${snapshot?.title}'`
      );
    }

    // =========================================================================
    // 17. Revision history is project-scoped
    // =========================================================================
    {
      const res = await req(
        `/api/projects/${projectAlpha.id}/decisions/${decisionAlpha1Id}/revisions`,
        {
          token: tokenReporter,
        }
      );

      assert(
        res.status === 200 &&
          Array.isArray(res.body?.data?.revisions) &&
          res.body?.data?.revisions.length >= 2,
        'Scenario 17A: Project member can list revision history (200 OK)',
        `Revisions listed: ${res.body?.data?.revisions?.length}`
      );

      const resCross = await req(
        `/api/projects/${projectBeta.id}/decisions/${decisionAlpha1Id}/revisions`,
        {
          token: tokenOutsider,
        }
      );

      assert(
        resCross.status === 403 && resCross.body?.code === 'FORBIDDEN_NOT_MEMBER',
        'Scenario 17B: Cross-project revision retrieval is rejected with 403 FORBIDDEN_NOT_MEMBER',
        `Status: ${resCross.status}, Code: ${resCross.body?.code}`
      );
    }

    // =========================================================================
    // 18. Reporter / Responder / Dispatcher cannot delete a decision (403 FORBIDDEN_NOT_SUPERVISOR)
    // =========================================================================
    {
      const resReporter = await req(
        `/api/projects/${projectAlpha.id}/decisions/${decisionAlpha1Id}`,
        {
          method: 'DELETE',
          token: tokenReporter,
        }
      );
      assert(
        resReporter.status === 403 &&
          resReporter.body?.code === 'FORBIDDEN_NOT_SUPERVISOR',
        'Scenario 18A: Reporter cannot delete decision (403 FORBIDDEN_NOT_SUPERVISOR)',
        `Status: ${resReporter.status}, Code: ${resReporter.body?.code}`
      );

      const resResponder = await req(
        `/api/projects/${projectAlpha.id}/decisions/${decisionAlpha1Id}`,
        {
          method: 'DELETE',
          token: tokenResponder,
        }
      );
      assert(
        resResponder.status === 403 &&
          resResponder.body?.code === 'FORBIDDEN_NOT_SUPERVISOR',
        'Scenario 18B: Responder cannot delete decision (403 FORBIDDEN_NOT_SUPERVISOR)',
        `Status: ${resResponder.status}, Code: ${resResponder.body?.code}`
      );

      const resDispatcher = await req(
        `/api/projects/${projectAlpha.id}/decisions/${decisionAlpha1Id}`,
        {
          method: 'DELETE',
          token: tokenDispatcher,
        }
      );
      assert(
        resDispatcher.status === 403 &&
          resDispatcher.body?.code === 'FORBIDDEN_NOT_SUPERVISOR',
        'Scenario 18C: Dispatcher cannot delete decision (403 FORBIDDEN_NOT_SUPERVISOR)',
        `Status: ${resDispatcher.status}, Code: ${resDispatcher.body?.code}`
      );
    }

    // =========================================================================
    // 19. Unauthorized user cannot enumerate project decisions
    // =========================================================================
    {
      const res = await req(`/api/projects/${projectAlpha.id}/decisions`, {
        token: tokenOutsider,
      });
      assert(
        res.status === 403 && res.body?.code === 'FORBIDDEN_NOT_MEMBER',
        'Scenario 19: Non-member cannot enumerate project decisions (403 FORBIDDEN_NOT_MEMBER)',
        `Status: ${res.status}, Code: ${res.body?.code}`
      );
    }

    // =========================================================================
    // 20. Invalid UUIDs do not reach repository (400 MALFORMED_UUID)
    // =========================================================================
    {
      const resProjectUuid = await req(`/api/projects/not-a-valid-uuid/decisions`, {
        token: tokenSupervisor,
      });
      assert(
        resProjectUuid.status === 400 && resProjectUuid.body?.code === 'MALFORMED_UUID',
        'Scenario 20A: Invalid project UUID rejected fast with 400 MALFORMED_UUID',
        `Status: ${resProjectUuid.status}, Code: ${resProjectUuid.body?.code}`
      );

      const resDecisionUuid = await req(
        `/api/projects/${projectAlpha.id}/decisions/malformed-id-123`,
        {
          token: tokenSupervisor,
        }
      );
      assert(
        resDecisionUuid.status === 400 &&
          resDecisionUuid.body?.code === 'MALFORMED_UUID',
        'Scenario 20B: Invalid decision UUID rejected fast with 400 MALFORMED_UUID',
        `Status: ${resDecisionUuid.status}, Code: ${resDecisionUuid.body?.code}`
      );

      const resDeleteUuid = await req(
        `/api/projects/${projectAlpha.id}/decisions/invalid-uuid-delete`,
        {
          method: 'DELETE',
          token: tokenSupervisor,
        }
      );
      assert(
        resDeleteUuid.status === 400 && resDeleteUuid.body?.code === 'MALFORMED_UUID',
        'Scenario 20C: Invalid decision delete UUID rejected fast with 400 MALFORMED_UUID',
        `Status: ${resDeleteUuid.status}, Code: ${resDeleteUuid.body?.code}`
      );
    }

    // =========================================================================
    // 21. Approved decision deletion rejected (409 CANNOT_DELETE_APPROVED_DECISION)
    // =========================================================================
    {
      const res = await req(
        `/api/projects/${projectAlpha.id}/decisions/${approvedDecision.id}`,
        {
          method: 'DELETE',
          token: tokenSupervisor,
        }
      );
      assert(
        res.status === 409 &&
          res.body?.code === 'CANNOT_DELETE_APPROVED_DECISION',
        'Scenario 21: Supervisor cannot delete APPROVED decision (409 CANNOT_DELETE_APPROVED_DECISION)',
        `Status: ${res.status}, Code: ${res.body?.code}`
      );

      // Verify approved decision still exists in PostgreSQL
      const stillExists = await prisma.decision.findUnique({
        where: { id: approvedDecision.id },
      });
      assert(
        stillExists !== null,
        'Scenario 21B: Approved decision is preserved intact in database'
      );
    }

    // =========================================================================
    // 22. Deletion cascades relational entities but NEVER deletes MongoDB evidence
    // =========================================================================
    {
      // 1. Create a draft decision linked to the MongoDB evidence document
      const decisionWithEvidence = await prisma.decision.create({
        data: {
          code: 'DEC-EVIDENCE-LINKED',
          title: 'Linked Evidence Test Decision',
          description: 'Testing cascade and MongoDB document preservation',
          reasoning: 'Cascade test',
          expectedOutcome: 'Safe deletion',
          projectId: projectAlpha.id,
          authorId: supervisorUser.id,
          status: DecisionStatus.DRAFT,
          assumptions: {
            create: [{ statement: 'Assumption to cascade' }],
          },
          alternatives: {
            create: [
              {
                name: 'Alternative to cascade',
                pros: ['Pro'],
                cons: ['Con'],
                rejectionReason: 'Rejected',
              },
            ],
          },
          evidenceRefs: {
            create: [
              {
                mongoEvidenceId: String(evidenceDoc._id),
                checksumSha256: evidenceDoc.checksum_sha256,
                referenceType: 'benchmark_proof',
                relevanceScore: 98,
              },
            ],
          },
        },
      });

      // Confirm existence of sub-entities and Mongo document before deletion
      const mongoDocsBefore = await EvidenceDocumentModel.countDocuments({
        _id: evidenceDoc._id,
      });
      const pgEvidenceRefBefore = await prisma.decisionEvidenceRef.findMany({
        where: { decisionId: decisionWithEvidence.id },
      });
      const pgAssumptionsBefore = await prisma.assumption.findMany({
        where: { decisionId: decisionWithEvidence.id },
      });

      assert(
        mongoDocsBefore === 1 &&
          pgEvidenceRefBefore.length === 1 &&
          pgAssumptionsBefore.length === 1,
        'Scenario 22A: Pre-deletion verification of linked PostgreSQL and MongoDB records',
        `PG EvidenceRefs: ${pgEvidenceRefBefore.length}, Mongo count: ${mongoDocsBefore}`
      );

      // 2. Perform deletion as Supervisor
      const resDelete = await req(
        `/api/projects/${projectAlpha.id}/decisions/${decisionWithEvidence.id}`,
        {
          method: 'DELETE',
          token: tokenSupervisor,
        }
      );

      assert(
        resDelete.status === 200 &&
          resDelete.body?.data?.id === decisionWithEvidence.id,
        'Scenario 22B: Supervisor successfully deleted unapproved draft decision (200 OK)',
        `Status: ${resDelete.status}`
      );

      // 3. Verify PostgreSQL cascades
      const decisionAfter = await prisma.decision.findUnique({
        where: { id: decisionWithEvidence.id },
      });
      const pgEvidenceRefAfter = await prisma.decisionEvidenceRef.findMany({
        where: { decisionId: decisionWithEvidence.id },
      });
      const pgAssumptionsAfter = await prisma.assumption.findMany({
        where: { decisionId: decisionWithEvidence.id },
      });

      assert(
        decisionAfter === null &&
          pgEvidenceRefAfter.length === 0 &&
          pgAssumptionsAfter.length === 0,
        'Scenario 22C: PostgreSQL decision and relational children are completely removed by cascade'
      );

      // 4. CRITICAL INVARIANT: Verify MongoDB evidence document is 100% UNTOUCHED
      const mongoDocsAfter = await EvidenceDocumentModel.countDocuments({
        _id: evidenceDoc._id,
      });
      const mongoDocContent = await EvidenceDocumentModel.findById(evidenceDoc._id);

      assert(
        mongoDocsAfter === 1 &&
          mongoDocContent !== null &&
          mongoDocContent.checksum_sha256 === evidenceDoc.checksum_sha256,
        'Scenario 22D: MongoDB evidence document is 100% PRESERVED and untouched after decision deletion',
        `Mongo Doc Count: ${mongoDocsAfter}, ID: ${mongoDocContent?._id}`
      );
    }
  } finally {
    // Teardown ephemeral server
    await new Promise<void>((resolve) => server.close(() => resolve()));

    // Cleanup test data
    await prisma.decisionRevision.deleteMany({});
    await prisma.decisionEvidenceRef.deleteMany({});
    await prisma.assumption.deleteMany({});
    await prisma.alternative.deleteMany({});
    await prisma.decisionReviewer.deleteMany({});
    await prisma.decisionRelationship.deleteMany({});
    await prisma.scenario.deleteMany({});
    await prisma.decision.deleteMany({});
    await prisma.projectMember.deleteMany({});
    await prisma.project.deleteMany({});
    await prisma.user.deleteMany({
      where: {
        email: {
          in: [
            'owner@causechain.test',
            'supervisor@causechain.test',
            'dispatcher@causechain.test',
            'responder@causechain.test',
            'reporter@causechain.test',
            'outsider@causechain.test',
            'admin@causechain.test',
          ],
        },
      },
    });

    await EvidenceDocumentModel.deleteMany({
      project_id: { $regex: /^00000000-0000-0000/ },
    });

    await disconnectMongo();
  }

  console.log('\n===============================================================');
  console.log(
    `RESULTS: ${totalTests} Total | ${passedTests} Passed | ${failedTests} Failed`
  );
  console.log('===============================================================\n');

  return failedTests === 0;
}

if (require.main === module) {
  runDecisionApiVerificationSuite()
    .then((success) => process.exit(success ? 0 : 1))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
