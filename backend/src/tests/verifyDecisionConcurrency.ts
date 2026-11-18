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
import { UserRole, DecisionStatus, DecisionCategory, DecisionPriority } from '@prisma/client';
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

export async function runDecisionConcurrencyVerificationSuite(): Promise<boolean> {
  console.log('\n===============================================================');
  console.log('   CAUSECHAIN M7 STAGE 2: DECISION CONCURRENCY HARDENING SUITE  ');
  console.log('===============================================================\n');

  // Verify test database isolation guard
  const currentDbUrl = process.env.DATABASE_URL || '';
  if (!currentDbUrl.includes('causechain_test')) {
    throw new Error(
      `ISOLATION ABORT: Test suite must run against 'causechain_test'. Got: ${currentDbUrl}`
    );
  }

  await connectMongo();

  // Clean up existing test records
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
          'conc-owner@causechain.test',
          'conc-supervisor@causechain.test',
          'conc-dispatcher@causechain.test',
          'conc-responder@causechain.test',
          'conc-reporter@causechain.test',
          'conc-admin@causechain.test',
        ],
      },
    },
  });

  await EvidenceDocumentModel.deleteMany({
    project_id: { $regex: /^00000000-0000-0000-0000-000000000888/ },
  });

  const dummyPasswordHash = await hashPassword('SecureP@ssw0rd123!');

  // Seed Users
  const ownerUser = await prisma.user.create({
    data: {
      id: '00000000-0000-0000-0000-000000000801',
      email: 'conc-owner@causechain.test',
      passwordHash: dummyPasswordHash,
      name: 'Concurrency Owner',
      role: UserRole.ARCHITECT,
      isActive: true,
    },
  });

  const supervisorUser = await prisma.user.create({
    data: {
      id: '00000000-0000-0000-0000-000000000802',
      email: 'conc-supervisor@causechain.test',
      passwordHash: dummyPasswordHash,
      name: 'Concurrency Supervisor',
      role: UserRole.ARCHITECT,
      isActive: true,
    },
  });

  const dispatcherUser = await prisma.user.create({
    data: {
      id: '00000000-0000-0000-0000-000000000803',
      email: 'conc-dispatcher@causechain.test',
      passwordHash: dummyPasswordHash,
      name: 'Concurrency Dispatcher',
      role: UserRole.ARCHITECT,
      isActive: true,
    },
  });

  const responderUser = await prisma.user.create({
    data: {
      id: '00000000-0000-0000-0000-000000000804',
      email: 'conc-responder@causechain.test',
      passwordHash: dummyPasswordHash,
      name: 'Concurrency Responder',
      role: UserRole.REVIEWER,
      isActive: true,
    },
  });

  const reporterUser = await prisma.user.create({
    data: {
      id: '00000000-0000-0000-0000-000000000805',
      email: 'conc-reporter@causechain.test',
      passwordHash: dummyPasswordHash,
      name: 'Concurrency Reporter',
      role: UserRole.VIEWER,
      isActive: true,
    },
  });

  const adminUser = await prisma.user.create({
    data: {
      id: '00000000-0000-0000-0000-000000000806',
      email: 'conc-admin@causechain.test',
      passwordHash: dummyPasswordHash,
      name: 'Concurrency Admin',
      role: UserRole.ADMIN,
      isActive: true,
    },
  });

  // Seed Project
  const testProject = await prisma.project.create({
    data: {
      id: '00000000-0000-0000-0000-000000000888',
      name: 'Concurrency Verification Project',
      slug: 'conc-verify-project',
      description: 'Project context for verifying concurrency and race condition invariants',
      category: 'ENTERPRISE',
      ownerId: ownerUser.id,
      status: 'ACTIVE',
    },
  });

  // Seed Memberships
  await prisma.projectMember.createMany({
    data: [
      {
        projectId: testProject.id,
        userId: ownerUser.id,
        roleTitle: 'Supervisor',
      },
      {
        projectId: testProject.id,
        userId: supervisorUser.id,
        roleTitle: 'Supervisor',
      },
      {
        projectId: testProject.id,
        userId: dispatcherUser.id,
        roleTitle: 'Dispatcher',
      },
      {
        projectId: testProject.id,
        userId: responderUser.id,
        roleTitle: 'Responder',
      },
      {
        projectId: testProject.id,
        userId: reporterUser.id,
        roleTitle: 'Reporter',
      },
    ],
  });

  // Generate Access Tokens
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
  const tokenAdmin = signAccessToken({
    sub: adminUser.id,
    email: adminUser.email,
    name: adminUser.name,
    globalRole: adminUser.role,
  });

  // Start Express Test App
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
    // SCENARIO 1: SEC-01 — Draft update racing with approval
    // =========================================================================
    console.log('\n--- Scenario 1: SEC-01 Draft Update Racing with Approval ---');
    const decision1 = await prisma.decision.create({
      data: {
        code: 'DEC-CONC-001',
        title: 'Draft Update Race Subject',
        description: 'Testing transactional row lock serialization between update and approval',
        category: DecisionCategory.ARCHITECTURE,
        status: DecisionStatus.DRAFT,
        priority: DecisionPriority.HIGH,
        riskScore: 35,
        reasoning: 'Initial draft reasoning for race verification',
        expectedOutcome: 'Deterministic rejection if approval commits first',
        projectId: testProject.id,
        authorId: supervisorUser.id,
      },
    });

    // We start an explicit PostgreSQL transaction that locks the decision row FOR UPDATE,
    // transitions status to APPROVED, and holds the lock briefly.
    let lockAcquired1 = false;
    let updateRes1: HttpResponse | null = null;

    const approvalTx1 = prisma.$transaction(async (tx) => {
      // 1. Acquire exclusive row lock on decision
      await tx.$queryRaw`
        SELECT id, status FROM decisions WHERE id = ${decision1.id}::uuid FOR UPDATE
      `;
      lockAcquired1 = true;
      // Hold lock to ensure HTTP update request arrives and blocks on row lock
      await new Promise((resolve) => setTimeout(resolve, 250));
      // Transition to APPROVED under the lock
      await tx.decision.update({
        where: { id: decision1.id },
        data: { status: DecisionStatus.APPROVED },
      });
    });

    // Wait until transaction holds the exclusive lock
    while (!lockAcquired1) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }

    // Concurrently dispatch HTTP draft update request
    const updatePromise1 = req(`/api/projects/${testProject.id}/decisions/${decision1.id}`, {
      method: 'PUT',
      token: tokenSupervisor,
      body: {
        title: 'Concurrent Race Modification Attempt',
        reasoning: 'Updated reasoning under race condition',
      },
    }).then((res) => {
      updateRes1 = res;
    });

    await Promise.all([approvalTx1, updatePromise1]);

    assert(
      updateRes1!.status === 409,
      'Scenario 1A: Concurrent update racing behind approval transaction is rejected with 409',
      `Status: ${updateRes1!.status}`
    );
    assert(
      updateRes1!.body?.code === 'DECISION_NOT_DRAFT',
      "Scenario 1B: Rejection error code is strictly 'DECISION_NOT_DRAFT'",
      `Code: ${updateRes1!.body?.code}`
    );

    const check1 = await prisma.decision.findUnique({ where: { id: decision1.id } });
    assert(
      check1?.status === DecisionStatus.APPROVED && check1?.title === 'Draft Update Race Subject',
      'Scenario 1C: Decision status is APPROVED and title was untouched by blocked update',
      `Status: ${check1?.status}, Title: ${check1?.title}`
    );

    // =========================================================================
    // SCENARIO 2: SEC-01 — Approval racing with draft update (Already Approved)
    // =========================================================================
    console.log('\n--- Scenario 2: Direct Rejection of Draft Updates on Approved Decision ---');
    const updateRes2 = await req(`/api/projects/${testProject.id}/decisions/${decision1.id}`, {
      method: 'PUT',
      token: tokenSupervisor,
      body: {
        title: 'Illegal Update on Approved Decision',
      },
    });

    assert(
      updateRes2.status === 409,
      'Scenario 2A: Update on approved decision rejected with 409 Conflict',
      `Status: ${updateRes2.status}`
    );
    assert(
      updateRes2.body?.code === 'DECISION_NOT_DRAFT',
      "Scenario 2B: Error code is strictly 'DECISION_NOT_DRAFT'",
      `Code: ${updateRes2.body?.code}`
    );

    // =========================================================================
    // SCENARIO 3: SEC-02 — Approved decision deletion racing with approval
    // =========================================================================
    console.log('\n--- Scenario 3: SEC-02 Approved Decision Deletion Racing with Approval ---');
    const decision3 = await prisma.decision.create({
      data: {
        code: 'DEC-CONC-003',
        title: 'Deletion Race Subject',
        description: 'Testing transactional row lock serialization between delete and approval',
        category: DecisionCategory.ARCHITECTURE,
        status: DecisionStatus.DRAFT,
        priority: DecisionPriority.MEDIUM,
        riskScore: 20,
        reasoning: 'Initial draft reasoning for delete race verification',
        expectedOutcome: 'Deterministic rejection of delete once approved commits',
        projectId: testProject.id,
        authorId: supervisorUser.id,
      },
    });

    let lockAcquired3 = false;
    let deleteRes3: HttpResponse | null = null;

    const approvalTx3 = prisma.$transaction(async (tx) => {
      await tx.$queryRaw`
        SELECT id, status FROM decisions WHERE id = ${decision3.id}::uuid FOR UPDATE
      `;
      lockAcquired3 = true;
      await new Promise((resolve) => setTimeout(resolve, 250));
      await tx.decision.update({
        where: { id: decision3.id },
        data: { status: DecisionStatus.APPROVED },
      });
    });

    while (!lockAcquired3) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }

    // Concurrently dispatch HTTP delete request
    const deletePromise3 = req(`/api/projects/${testProject.id}/decisions/${decision3.id}`, {
      method: 'DELETE',
      token: tokenSupervisor,
    }).then((res) => {
      deleteRes3 = res;
    });

    await Promise.all([approvalTx3, deletePromise3]);

    assert(
      deleteRes3!.status === 409,
      'Scenario 3A: Concurrent deletion racing behind approval transaction is rejected with 409',
      `Status: ${deleteRes3!.status}`
    );
    assert(
      deleteRes3!.body?.code === 'CANNOT_DELETE_APPROVED_DECISION',
      "Scenario 3B: Rejection error code is strictly 'CANNOT_DELETE_APPROVED_DECISION'",
      `Code: ${deleteRes3!.body?.code}`
    );

    const check3 = await prisma.decision.findUnique({ where: { id: decision3.id } });
    assert(
      check3 !== null && check3.status === DecisionStatus.APPROVED,
      'Scenario 3C: Approved decision survived concurrent deletion attempt intact',
      `Exists: ${check3 !== null}, Status: ${check3?.status}`
    );

    // =========================================================================
    // SCENARIO 4: Concurrent Deletion Attempts (Exactly one 200, second 404)
    // =========================================================================
    console.log('\n--- Scenario 4: Concurrent Deletion Attempts for Same Draft ---');
    const decision4 = await prisma.decision.create({
      data: {
        code: 'DEC-CONC-004',
        title: 'Concurrent Deletion Subject',
        description: 'Two simultaneous delete requests against same draft',
        category: DecisionCategory.INFRASTRUCTURE,
        status: DecisionStatus.DRAFT,
        priority: DecisionPriority.LOW,
        riskScore: 10,
        reasoning: 'Draft to be deleted concurrently',
        expectedOutcome: 'Exactly one 200 OK and one 404 DECISION_NOT_FOUND',
        projectId: testProject.id,
        authorId: supervisorUser.id,
      },
    });

    const [delA, delB] = await Promise.all([
      req(`/api/projects/${testProject.id}/decisions/${decision4.id}`, { method: 'DELETE', token: tokenSupervisor }),
      req(`/api/projects/${testProject.id}/decisions/${decision4.id}`, { method: 'DELETE', token: tokenSupervisor }),
    ]);

    const statuses = [delA.status, delB.status].sort();
    assert(
      statuses[0] === 200 && statuses[1] === 404,
      'Scenario 4A: Exactly one concurrent delete succeeds (200) and one receives 404',
      `Statuses: [${statuses.join(', ')}]`
    );

    const notFoundRes = delA.status === 404 ? delA : delB;
    assert(
      notFoundRes.body?.code === 'DECISION_NOT_FOUND',
      "Scenario 4B: Second deletion returns code 'DECISION_NOT_FOUND'",
      `Code: ${notFoundRes.body?.code}`
    );

    const check4 = await prisma.decision.findUnique({ where: { id: decision4.id } });
    assert(
      check4 === null,
      'Scenario 4C: Decision record is completely deleted from PostgreSQL',
      `Record: ${check4}`
    );

    // =========================================================================
    // SCENARIOS 5 & 6: SEC-03 — Simultaneous Updates & Sequential Revision Versions
    // =========================================================================
    console.log('\n--- Scenarios 5 & 6: SEC-03 Simultaneous Updates & Sequential Revision Versions ---');
    const decision5 = await prisma.decision.create({
      data: {
        code: 'DEC-CONC-005',
        title: 'Original Baseline Title',
        description: 'Original Baseline Description',
        category: DecisionCategory.SECURITY,
        status: DecisionStatus.DRAFT,
        priority: DecisionPriority.CRITICAL,
        riskScore: 50,
        reasoning: 'Original Baseline Reasoning',
        expectedOutcome: 'Original Expected Outcome',
        projectId: testProject.id,
        authorId: supervisorUser.id,
      },
    });

    // Concurrently fire 3 update requests without explicit version string
    const [upd1, upd2, upd3] = await Promise.all([
      req(`/api/projects/${testProject.id}/decisions/${decision5.id}`, {
        method: 'PUT',
        token: tokenSupervisor,
        body: { title: 'Update Sequence One', changeSummary: 'First Concurrent Edit' },
      }),
      req(`/api/projects/${testProject.id}/decisions/${decision5.id}`, {
        method: 'PUT',
        token: tokenSupervisor,
        body: { title: 'Update Sequence Two', changeSummary: 'Second Concurrent Edit' },
      }),
      req(`/api/projects/${testProject.id}/decisions/${decision5.id}`, {
        method: 'PUT',
        token: tokenSupervisor,
        body: { title: 'Update Sequence Three', changeSummary: 'Third Concurrent Edit' },
      }),
    ]);

    assert(
      upd1.status === 200 && upd2.status === 200 && upd3.status === 200,
      'Scenario 5A: All 3 simultaneous updates succeeded (200 OK) under transactional row locking',
      `Statuses: ${upd1.status}, ${upd2.status}, ${upd3.status}`
    );

    const revisions5 = await prisma.decisionRevision.findMany({
      where: { decisionId: decision5.id },
      orderBy: { createdAt: 'asc' },
    });

    assert(
      revisions5.length === 3,
      'Scenario 5B: Exactly 3 revision records were created in decision_revisions',
      `Count: ${revisions5.length}`
    );

    const versionList = revisions5.map((r) => r.version);
    const expectedVersions = ['v1.1', 'v1.2', 'v1.3'];
    const isStrictlySequential =
      versionList.length === 3 &&
      versionList.every((v, i) => v === expectedVersions[i]);

    assert(
      isStrictlySequential,
      'Scenario 6A: Revision versions are strictly sequential with zero duplicates',
      `Versions generated: [${versionList.join(', ')}]`
    );

    // Test explicit duplicate version conflict handling (P2002 -> 409 Conflict)
    const duplicateVersionRes = await req(`/api/projects/${testProject.id}/decisions/${decision5.id}`, {
      method: 'PUT',
      token: tokenSupervisor,
      body: {
        title: 'Collision Attempt With Existing Version',
        version: 'v1.1',
        changeSummary: 'Should fail with REVISION_VERSION_CONFLICT',
      },
    });

    assert(
      duplicateVersionRes.status === 409,
      'Scenario 6B: Explicit duplicate version request rejected with 409 Conflict',
      `Status: ${duplicateVersionRes.status}`
    );
    assert(
      duplicateVersionRes.body?.code === 'REVISION_VERSION_CONFLICT',
      "Scenario 6C: Duplicate version error code is strictly 'REVISION_VERSION_CONFLICT'",
      `Code: ${duplicateVersionRes.body?.code}`
    );

    // =========================================================================
    // SCENARIO 7: Historical Snapshots Preserve Correct Pre-Update State
    // =========================================================================
    console.log('\n--- Scenario 7: Historical Snapshot Integrity Verification ---');
    const firstRevision = revisions5[0];
    const firstSnapshot = firstRevision.snapshot as any;

    assert(
      firstSnapshot !== null && typeof firstSnapshot === 'object',
      'Scenario 7A: Revision snapshot is a valid serialized object',
      `Type: ${typeof firstSnapshot}`
    );
    assert(
      firstSnapshot.title === 'Original Baseline Title' &&
        firstSnapshot.description === 'Original Baseline Description' &&
        firstSnapshot.reasoning === 'Original Baseline Reasoning',
      'Scenario 7B: First revision snapshot accurately preserves pre-update state',
      `Snapshot Title: '${firstSnapshot.title}'`
    );

    const secondRevision = revisions5[1];
    const secondSnapshot = secondRevision.snapshot as any;
    assert(
      ['Update Sequence One', 'Update Sequence Two', 'Update Sequence Three'].includes(
        secondSnapshot.title
      ),
      'Scenario 7C: Subsequent revision snapshot captures previous intermediate state',
      `Intermediate Snapshot Title: '${secondSnapshot.title}'`
    );

    // =========================================================================
    // SCENARIO 8: Author and Supervisor Governance Invariants Enforced
    // =========================================================================
    console.log('\n--- Scenario 8: Author and Supervisor Governance Invariants ---');
    const supervisorDecision = await prisma.decision.create({
      data: {
        code: 'DEC-CONC-008A',
        title: 'Authored by Supervisor',
        description: 'Testing non-author permission barriers',
        category: DecisionCategory.DATA,
        status: DecisionStatus.DRAFT,
        priority: DecisionPriority.HIGH,
        riskScore: 40,
        reasoning: 'Testing author isolation',
        expectedOutcome: 'Dispatcher cannot edit supervisor draft',
        projectId: testProject.id,
        authorId: supervisorUser.id,
      },
    });

    const dispatcherEditRes = await req(`/api/projects/${testProject.id}/decisions/${supervisorDecision.id}`, {
      method: 'PUT',
      token: tokenDispatcher,
      body: { title: 'Unauthorized Dispatcher Edit' },
    });

    assert(
      dispatcherEditRes.status === 403,
      'Scenario 8A: Dispatcher cannot edit draft authored by Supervisor (403 Forbidden)',
      `Status: ${dispatcherEditRes.status}`
    );
    assert(
      dispatcherEditRes.body?.code === 'FORBIDDEN_NOT_AUTHOR',
      "Scenario 8B: Rejection error code is strictly 'FORBIDDEN_NOT_AUTHOR'",
      `Code: ${dispatcherEditRes.body?.code}`
    );

    // Create draft authored by Dispatcher
    const dispatcherDecision = await prisma.decision.create({
      data: {
        code: 'DEC-CONC-008B',
        title: 'Authored by Dispatcher',
        description: 'Testing supervisor administrative override',
        category: DecisionCategory.COMPLIANCE,
        status: DecisionStatus.DRAFT,
        priority: DecisionPriority.LOW,
        riskScore: 15,
        reasoning: 'Testing supervisor governance authority',
        expectedOutcome: 'Supervisor can edit dispatcher draft',
        projectId: testProject.id,
        authorId: dispatcherUser.id,
      },
    });

    const supervisorOverrideRes = await req(`/api/projects/${testProject.id}/decisions/${dispatcherDecision.id}`, {
      method: 'PUT',
      token: tokenSupervisor,
      body: {
        title: 'Supervisor Governance Override Applied',
        changeSummary: 'Supervisor updated dispatcher draft',
      },
    });

    assert(
      supervisorOverrideRes.status === 200,
      'Scenario 8C: Supervisor can edit draft authored by Dispatcher (200 OK override)',
      `Status: ${supervisorOverrideRes.status}`
    );

    const dispatcherDeleteRes = await req(`/api/projects/${testProject.id}/decisions/${dispatcherDecision.id}`, {
      method: 'DELETE',
      token: tokenDispatcher,
    });

    assert(
      dispatcherDeleteRes.status === 403,
      'Scenario 8D: Dispatcher cannot delete decisions (403 FORBIDDEN_NOT_SUPERVISOR)',
      `Status: ${dispatcherDeleteRes.status}, Code: ${dispatcherDeleteRes.body?.code}`
    );

    // =========================================================================
    // SCENARIO 9: Evidence References and MongoDB Evidence Survive Deletion
    // =========================================================================
    console.log('\n--- Scenario 9: MongoDB Evidence Preservation on Decision Deletion ---');
    const decision9 = await prisma.decision.create({
      data: {
        code: 'DEC-CONC-009',
        title: 'Decision Linked to MongoDB Artifact',
        description: 'Verifying relational cascade does not affect MongoDB document store',
        category: DecisionCategory.COMPLIANCE,
        status: DecisionStatus.DRAFT,
        priority: DecisionPriority.MEDIUM,
        riskScore: 25,
        reasoning: 'Testing cross-database isolation during deletion',
        expectedOutcome: 'PostgreSQL record deleted, MongoDB evidence remains untouched',
        projectId: testProject.id,
        authorId: supervisorUser.id,
      },
    });

    // Seed document in MongoDB
    const mongoDoc = await EvidenceDocumentModel.create({
      title: 'Performance Benchmark Audit Log',
      file_name: 'benchmark_audit.pdf',
      file_size_bytes: 2097152,
      mime_type: 'application/pdf',
      checksum_sha256: '9f8e7d6c5b4a32109f8e7d6c5b4a32109f8e7d6c5b4a32109f8e7d6c5b4a3210',
      storage_path: `storage/evidence/${testProject.id}/benchmark_audit.pdf`,
      type: 'security_audit',
      verification_status: 'verified',
      ingestion_status: 'active',
      confidence_score: 99,
      summary: 'Audit log benchmark proof',
      extracted_content: {},
      linked_decisions: [],
      project_id: testProject.id,
      uploaded_by: {
        user_id: supervisorUser.id,
        name: supervisorUser.name,
        email: supervisorUser.email,
      },
    });

    // Add PostgreSQL evidence ref
    await prisma.decisionEvidenceRef.create({
      data: {
        decisionId: decision9.id,
        mongoEvidenceId: mongoDoc._id.toString(),
        checksumSha256: mongoDoc.checksum_sha256,
        referenceType: 'SUPPORTING',
        relevanceScore: 90,
      },
    });

    // Verify linkage before deletion
    const pgRefsBefore = await prisma.decisionEvidenceRef.count({
      where: { decisionId: decision9.id },
    });
    const mongoCountBefore = await EvidenceDocumentModel.countDocuments({
      _id: mongoDoc._id,
    });
    assert(
      pgRefsBefore === 1 && mongoCountBefore === 1,
      'Scenario 9A: Pre-deletion verification confirms PostgreSQL reference and MongoDB document',
      `PG Refs: ${pgRefsBefore}, Mongo Docs: ${mongoCountBefore}`
    );

    // Delete decision as Supervisor
    const delRes9 = await req(`/api/projects/${testProject.id}/decisions/${decision9.id}`, {
      method: 'DELETE',
      token: tokenSupervisor,
    });

    assert(
      delRes9.status === 200,
      'Scenario 9B: Supervisor successfully deleted draft decision (200 OK)',
      `Status: ${delRes9.status}`
    );

    // Verify PostgreSQL deletion and cascade
    const checkDecision9 = await prisma.decision.findUnique({ where: { id: decision9.id } });
    const pgRefsAfter = await prisma.decisionEvidenceRef.count({
      where: { decisionId: decision9.id },
    });
    assert(
      checkDecision9 === null && pgRefsAfter === 0,
      'Scenario 9C: PostgreSQL decision and relational evidence reference removed completely',
      `Decision Exists: ${checkDecision9 !== null}, PG Refs: ${pgRefsAfter}`
    );

    // Verify MongoDB document remains 100% intact
    const mongoDocAfter = await EvidenceDocumentModel.findById(mongoDoc._id);
    assert(
      mongoDocAfter !== null &&
        mongoDocAfter.checksum_sha256 === mongoDoc.checksum_sha256 &&
        mongoDocAfter.file_size_bytes === 2097152,
      'Scenario 9D: MongoDB evidence document is 100% preserved and untouched',
      `Mongo Doc Exists: ${mongoDocAfter !== null}, Checksum: ${mongoDocAfter?.checksum_sha256}`
    );

    // =========================================================================
    // SCENARIO 10: Approved Decision Invariant Preserved Under Multiple Roles
    // =========================================================================
    console.log('\n--- Scenario 10: Approved Decision Invariant Preserved ---');
    const decision10 = await prisma.decision.create({
      data: {
        code: 'DEC-CONC-010',
        title: 'Approved Governance Invariant Subject',
        description: 'Direct deletion attempts against approved decisions must always fail',
        category: DecisionCategory.SECURITY,
        status: DecisionStatus.APPROVED,
        priority: DecisionPriority.CRITICAL,
        riskScore: 75,
        reasoning: 'Testing absolute protection of approved audit history',
        expectedOutcome: 'Owner, Supervisor and Admin fail to delete approved decision',
        projectId: testProject.id,
        authorId: supervisorUser.id,
      },
    });

    // Owner attempt
    const ownerDelRes10 = await req(`/api/projects/${testProject.id}/decisions/${decision10.id}`, {
      method: 'DELETE',
      token: tokenOwner,
    });

    assert(
      ownerDelRes10.status === 409,
      'Scenario 10A: Project Owner cannot delete APPROVED decision (409 Conflict)',
      `Status: ${ownerDelRes10.status}`
    );
    assert(
      ownerDelRes10.body?.code === 'CANNOT_DELETE_APPROVED_DECISION',
      "Scenario 10B: Owner rejection error code is strictly 'CANNOT_DELETE_APPROVED_DECISION'",
      `Code: ${ownerDelRes10.body?.code}`
    );

    // Supervisor attempt
    const supDelRes10 = await req(`/api/projects/${testProject.id}/decisions/${decision10.id}`, {
      method: 'DELETE',
      token: tokenSupervisor,
    });

    assert(
      supDelRes10.status === 409,
      'Scenario 10C: Supervisor cannot delete APPROVED decision (409 Conflict)',
      `Status: ${supDelRes10.status}`
    );
    assert(
      supDelRes10.body?.code === 'CANNOT_DELETE_APPROVED_DECISION',
      "Scenario 10D: Rejection error code is strictly 'CANNOT_DELETE_APPROVED_DECISION'",
      `Code: ${supDelRes10.body?.code}`
    );

    // Admin attempt
    const adminDelRes10 = await req(`/api/projects/${testProject.id}/decisions/${decision10.id}`, {
      method: 'DELETE',
      token: tokenAdmin,
    });

    assert(
      adminDelRes10.status === 409,
      'Scenario 10E: Global Admin cannot delete APPROVED decision (409 Conflict)',
      `Status: ${adminDelRes10.status}`
    );
    assert(
      adminDelRes10.body?.code === 'CANNOT_DELETE_APPROVED_DECISION',
      "Scenario 10F: Admin rejection error code is strictly 'CANNOT_DELETE_APPROVED_DECISION'",
      `Code: ${adminDelRes10.body?.code}`
    );

    const check10 = await prisma.decision.findUnique({ where: { id: decision10.id } });
    assert(
      check10 !== null && check10.status === DecisionStatus.APPROVED,
      'Scenario 10G: Approved decision record remains untouched in PostgreSQL',
      `Exists: ${check10 !== null}, Status: ${check10?.status}`
    );
  } finally {
    // Teardown
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
    await disconnectMongo();
    await prisma.$disconnect();
  }

  console.log('\n===============================================================');
  console.log(`CONCURRENCY RESULTS: ${totalTests} Total | ${passedTests} Passed | ${failedTests} Failed`);
  console.log('===============================================================\n');

  return failedTests === 0;
}

// Direct execution support
if (require.main === module) {
  runDecisionConcurrencyVerificationSuite()
    .then((success) => {
      process.exit(success ? 0 : 1);
    })
    .catch((err) => {
      console.error('Fatal execution error:', err);
      process.exit(1);
    });
}
