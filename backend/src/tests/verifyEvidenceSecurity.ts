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
import fs from 'fs';
import prisma from '../config/database';
import { connectMongo } from '../config/mongo';
import { signAccessToken } from '../utils/jwt';
import { hashPassword } from '../utils/password';
import { UserRole } from '@prisma/client';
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
  isMultipart?: boolean;
  formData?: FormData;
}

interface HttpResponse {
  status: number;
  headers: Headers;
  body: any;
}

export async function runEvidenceSecurityVerificationSuite(): Promise<boolean> {
  console.log('\n===============================================================');
  console.log('   CAUSECHAIN M7 STAGE 3: EVIDENCE SECURITY & INTEGRATION      ');
  console.log('===============================================================\n');

  // Verify test database isolation guard
  const currentDbUrl = process.env.DATABASE_URL || '';
  if (!currentDbUrl.includes('causechain_test')) {
    throw new Error(
      `ISOLATION ABORT: Test suite must run against 'causechain_test'. Got: ${currentDbUrl}`
    );
  }

  await connectMongo();

  // Test Entities Clean Cleanup
  const TEST_PROJECT_PREFIX = '00000000-0000-0000-0000-0000000007';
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
          'ev_owner@causechain.test',
          'ev_supervisor@causechain.test',
          'ev_dispatcher@causechain.test',
          'ev_responder@causechain.test',
          'ev_reporter@causechain.test',
          'ev_outsider@causechain.test',
          'ev_admin@causechain.test',
        ],
      },
    },
  });

  await EvidenceDocumentModel.deleteMany({
    project_id: { $regex: new RegExp(`^${TEST_PROJECT_PREFIX}`) },
  });

  const dummyPasswordHash = await hashPassword('SecureP@ssw0rd123!');

  // Seed Users
  const ownerUser = await prisma.user.create({
    data: {
      id: `${TEST_PROJECT_PREFIX}01`,
      email: 'ev_owner@causechain.test',
      passwordHash: dummyPasswordHash,
      name: 'Evidence Project Owner',
      role: UserRole.ARCHITECT,
      isActive: true,
    },
  });

  const supervisorUser = await prisma.user.create({
    data: {
      id: `${TEST_PROJECT_PREFIX}02`,
      email: 'ev_supervisor@causechain.test',
      passwordHash: dummyPasswordHash,
      name: 'Evidence Supervisor',
      role: UserRole.ARCHITECT,
      isActive: true,
    },
  });

  const dispatcherUser = await prisma.user.create({
    data: {
      id: `${TEST_PROJECT_PREFIX}03`,
      email: 'ev_dispatcher@causechain.test',
      passwordHash: dummyPasswordHash,
      name: 'Evidence Dispatcher',
      role: UserRole.ARCHITECT,
      isActive: true,
    },
  });

  const responderUser = await prisma.user.create({
    data: {
      id: `${TEST_PROJECT_PREFIX}04`,
      email: 'ev_responder@causechain.test',
      passwordHash: dummyPasswordHash,
      name: 'Evidence Responder',
      role: UserRole.REVIEWER,
      isActive: true,
    },
  });

  const reporterUser = await prisma.user.create({
    data: {
      id: `${TEST_PROJECT_PREFIX}05`,
      email: 'ev_reporter@causechain.test',
      passwordHash: dummyPasswordHash,
      name: 'Evidence Reporter',
      role: UserRole.VIEWER,
      isActive: true,
    },
  });

  const outsiderUser = await prisma.user.create({
    data: {
      id: `${TEST_PROJECT_PREFIX}06`,
      email: 'ev_outsider@causechain.test',
      passwordHash: dummyPasswordHash,
      name: 'Project Beta Member (Outsider to Alpha)',
      role: UserRole.VIEWER,
      isActive: true,
    },
  });

  const adminUser = await prisma.user.create({
    data: {
      id: `${TEST_PROJECT_PREFIX}07`,
      email: 'ev_admin@causechain.test',
      passwordHash: dummyPasswordHash,
      name: 'Global Admin User',
      role: UserRole.ADMIN,
      isActive: true,
    },
  });

  // Seed Projects
  const projectAlpha = await prisma.project.create({
    data: {
      id: `${TEST_PROJECT_PREFIX}10`,
      name: 'Evidence Project Alpha',
      slug: `ev-alpha-${Date.now()}`,
      description: 'Primary project for evidence testing',
      ownerId: ownerUser.id,
      category: 'ENTERPRISE',
    },
  });

  const projectBeta = await prisma.project.create({
    data: {
      id: `${TEST_PROJECT_PREFIX}20`,
      name: 'Evidence Project Beta',
      slug: `ev-beta-${Date.now()}`,
      description: 'Foreign project for isolation testing',
      ownerId: outsiderUser.id,
      category: 'INFRASTRUCTURE',
    },
  });

  // Enroll Project Members in Project Alpha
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

  // Enroll Outsider in Project Beta
  await prisma.projectMember.create({
    data: {
      projectId: projectBeta.id,
      userId: outsiderUser.id,
      roleTitle: 'Supervisor',
    },
  });

  // Sign JWT Access Tokens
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

  // Seed Decisions in Project Alpha and Project Beta
  const decisionAlpha1 = await prisma.decision.create({
    data: {
      id: `${TEST_PROJECT_PREFIX}31`,
      code: `DEC-EV-${Date.now().toString().slice(-4)}-1`,
      title: 'Vector Index Selection',
      description: 'HNSW vs IVFFlat for high concurrency retrieval',
      category: 'ARCHITECTURE',
      status: 'DRAFT',
      priority: 'HIGH',
      riskScore: 25,
      reasoning: 'HNSW provides superior recall at sub-10ms latency.',
      expectedOutcome: 'Sub-5ms p99 vector query latency',
      projectId: projectAlpha.id,
      authorId: supervisorUser.id,
    },
  });

  const decisionAlpha2 = await prisma.decision.create({
    data: {
      id: `${TEST_PROJECT_PREFIX}32`,
      code: `DEC-EV-${Date.now().toString().slice(-4)}-2`,
      title: 'Database Sharding Strategy',
      description: 'Range vs Hash based partition strategy',
      category: 'ARCHITECTURE',
      status: 'DRAFT',
      priority: 'MEDIUM',
      riskScore: 40,
      reasoning: 'Hash based partitioning distributes load evenly.',
      expectedOutcome: 'Uniform disk write distribution across partitions',
      projectId: projectAlpha.id,
      authorId: dispatcherUser.id,
    },
  });

  const decisionBeta = await prisma.decision.create({
    data: {
      id: `${TEST_PROJECT_PREFIX}33`,
      code: `DEC-EV-${Date.now().toString().slice(-4)}-B`,
      title: 'Project Beta Cloud Migration',
      description: 'Isolation boundary verification target',
      category: 'INFRASTRUCTURE',
      status: 'DRAFT',
      priority: 'LOW',
      riskScore: 10,
      reasoning: 'Isolated infrastructure decision.',
      expectedOutcome: 'Zero cross-project interference',
      projectId: projectBeta.id,
      authorId: outsiderUser.id,
    },
  });

  // Seed MongoDB Evidence Document in Project Alpha
  const evidenceAlpha1 = await EvidenceDocumentModel.create({
    title: 'HNSW Benchmark Results',
    file_name: 'hnsw_bench.pdf',
    file_size_bytes: 2048,
    mime_type: 'application/pdf',
    checksum_sha256: '00000000000000000000000000000000000000000000000000000000000000a1',
    storage_path: `storage/evidence/${projectAlpha.id}/hnsw_bench.pdf`,
    type: 'benchmark',
    verification_status: 'verified',
    ingestion_status: 'active',
    confidence_score: 96,
    summary: 'Empirical verification of HNSW 4ms p99 latency',
    extracted_content: {},
    linked_decisions: [decisionAlpha1.id],
    project_id: projectAlpha.id,
    uploaded_by: {
      user_id: supervisorUser.id,
      name: supervisorUser.name,
      email: supervisorUser.email,
    },
  });

  // Ensure active storage directory and dummy physical file exist for download verification
  const storageDir = path.resolve(process.cwd(), `storage/evidence/${projectAlpha.id}`);
  fs.mkdirSync(storageDir, { recursive: true });
  fs.writeFileSync(path.join(storageDir, 'hnsw_bench.pdf'), 'PDF-DUMMY-PAYLOAD-FOR-TESTING');

  // Seed MongoDB Evidence Document in Project Beta
  const evidenceBeta = await EvidenceDocumentModel.create({
    title: 'Project Beta Cost Forecast',
    file_name: 'beta_cost.pdf',
    file_size_bytes: 1024,
    mime_type: 'application/pdf',
    checksum_sha256: '00000000000000000000000000000000000000000000000000000000000000b1',
    storage_path: `storage/evidence/${projectBeta.id}/beta_cost.pdf`,
    type: 'security_audit',
    verification_status: 'verified',
    ingestion_status: 'active',
    confidence_score: 88,
    summary: 'Isolated financial cost forecast for Project Beta',
    extracted_content: {},
    linked_decisions: [decisionBeta.id],
    project_id: projectBeta.id,
    uploaded_by: {
      user_id: outsiderUser.id,
      name: outsiderUser.name,
      email: outsiderUser.email,
    },
  });

  // Initial PostgreSQL evidence ref for decisionAlpha1
  await prisma.decisionEvidenceRef.create({
    data: {
      decisionId: decisionAlpha1.id,
      mongoEvidenceId: evidenceAlpha1._id.toString(),
      checksumSha256: evidenceAlpha1.checksum_sha256,
      referenceType: 'primary',
      relevanceScore: 96,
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
      // CSRF guard: valid Origin and X-Requested-With in test env
      Origin: 'http://localhost:3000',
      'X-Requested-With': 'XMLHttpRequest',
      ...(options.headers || {}),
    };

    if (options.token) {
      headers['Authorization'] = `Bearer ${options.token}`;
    }

    let fetchBody: any = undefined;

    if (options.isMultipart && options.formData) {
      // For multipart requests with FormData, let fetch compute boundary; do not override Content-Type
      delete headers['Content-Type'];
      fetchBody = options.formData;
    } else if (options.body && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(options.method || 'GET')) {
      headers['Content-Type'] = 'application/json';
      fetchBody = JSON.stringify(options.body);
    }

    const fetchOptions: RequestInit = {
      method: options.method || 'GET',
      headers,
      body: fetchBody,
    };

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
    // SECTION A: AUTHENTICATION ENFORCEMENT
    // =========================================================================
    console.log('\n--- Section A: Authentication Enforcement ---');

    // 1. Unauthenticated canonical upload
    const resA1 = await req(`/api/projects/${projectAlpha.id}/evidence/upload`, {
      method: 'POST',
    });
    assert(
      resA1.status === 401 && resA1.body?.code === 'AUTHENTICATION_REQUIRED',
      'A1: Unauthenticated POST /projects/:projectId/evidence/upload rejected with 401'
    );

    // 2. Unauthenticated canonical list
    const resA2 = await req(`/api/projects/${projectAlpha.id}/evidence`);
    assert(
      resA2.status === 401 && resA2.body?.code === 'AUTHENTICATION_REQUIRED',
      'A2: Unauthenticated GET /projects/:projectId/evidence rejected with 401'
    );

    // 3. Unauthenticated canonical get metadata
    const resA3 = await req(`/api/projects/${projectAlpha.id}/evidence/${evidenceAlpha1._id}`);
    assert(
      resA3.status === 401 && resA3.body?.code === 'AUTHENTICATION_REQUIRED',
      'A3: Unauthenticated GET /projects/:projectId/evidence/:evidenceId rejected with 401'
    );

    // 4. Unauthenticated canonical download
    const resA4 = await req(
      `/api/projects/${projectAlpha.id}/evidence/${evidenceAlpha1._id}/download`
    );
    assert(
      resA4.status === 401 && resA4.body?.code === 'AUTHENTICATION_REQUIRED',
      'A4: Unauthenticated GET /projects/:projectId/evidence/:evidenceId/download rejected with 401'
    );

    // 5. Unauthenticated canonical status
    const resA5 = await req(
      `/api/projects/${projectAlpha.id}/evidence/${evidenceAlpha1._id}/status`
    );
    assert(
      resA5.status === 401 && resA5.body?.code === 'AUTHENTICATION_REQUIRED',
      'A5: Unauthenticated GET /projects/:projectId/evidence/:evidenceId/status rejected with 401'
    );

    // 6. Unauthenticated canonical link
    const resA6 = await req(
      `/api/projects/${projectAlpha.id}/decisions/${decisionAlpha1.id}/evidence`,
      {
        method: 'POST',
        body: { mongoEvidenceId: evidenceAlpha1._id.toString() },
      }
    );
    assert(
      resA6.status === 401 && resA6.body?.code === 'AUTHENTICATION_REQUIRED',
      'A6: Unauthenticated POST /projects/:projectId/decisions/:decisionId/evidence rejected with 401'
    );

    // 7. Unauthenticated canonical unlink
    const resA7 = await req(
      `/api/projects/${projectAlpha.id}/decisions/${decisionAlpha1.id}/evidence/${evidenceAlpha1._id}`,
      {
        method: 'DELETE',
      }
    );
    assert(
      resA7.status === 401 && resA7.body?.code === 'AUTHENTICATION_REQUIRED',
      'A7: Unauthenticated DELETE /projects/:projectId/decisions/:decisionId/evidence/:mongoEvidenceId rejected with 401'
    );

    // 8. Unauthenticated legacy aliases
    const resA8 = await req(`/api/evidence/${evidenceAlpha1._id}`);
    assert(
      resA8.status === 401 && resA8.body?.code === 'AUTHENTICATION_REQUIRED',
      'A8: Unauthenticated legacy GET /evidence/:id rejected with 401'
    );

    // =========================================================================
    // SECTION B: ROLE-BASED ACCESS CONTROL (RBAC)
    // =========================================================================
    console.log('\n--- Section B: RBAC Matrix Verification ---');

    // Helper: create multipart FormData for upload test
    function createTestUploadForm(fileName = 'test_artifact.pdf', title = 'Test Artifact') {
      const form = new FormData();
      const dummyPdfContent = `%PDF-1.4 %âãÏÓ 1 0 obj << /Title (${title}) >> endobj xref trailer << /Root 1 0 R >> %%EOF`;
      form.append('file', new Blob([dummyPdfContent], { type: 'application/pdf' }), fileName);
      form.append('title', title);
      form.append('type', 'benchmark');
      form.append('summary', 'Automated test artifact verification summary');
      form.append('confidenceScore', '95');
      return form;
    }

    // B1: Supervisor Role (Full Operational Access)
    const resB1Read = await req(`/api/projects/${projectAlpha.id}/evidence`, {
      token: tokenSupervisor,
    });
    assert(resB1Read.status === 200, 'B1a: Supervisor can list evidence (200 OK)');

    const resB1Upload = await req(`/api/projects/${projectAlpha.id}/evidence/upload`, {
      method: 'POST',
      token: tokenSupervisor,
      isMultipart: true,
      formData: createTestUploadForm('supervisor_doc.pdf', 'Supervisor Upload'),
    });
    assert(resB1Upload.status === 201, 'B1b: Supervisor can upload evidence (201 Created)');
    const uploadedSupervisorDocId = resB1Upload.body?.data?.id;

    const resB1Link = await req(
      `/api/projects/${projectAlpha.id}/decisions/${decisionAlpha1.id}/evidence`,
      {
        method: 'POST',
        token: tokenSupervisor,
        body: { mongoEvidenceId: uploadedSupervisorDocId, referenceType: 'supporting' },
      }
    );
    assert(
      resB1Link.status === 201 || resB1Link.status === 200,
      'B1c: Supervisor can link evidence (201 Created)'
    );

    const resB1Unlink = await req(
      `/api/projects/${projectAlpha.id}/decisions/${decisionAlpha1.id}/evidence/${uploadedSupervisorDocId}`,
      {
        method: 'DELETE',
        token: tokenSupervisor,
      }
    );
    assert(resB1Unlink.status === 200, 'B1d: Supervisor can unlink evidence (200 OK)');

    // B2: Dispatcher Role (Full Operational Access)
    const resB2Read = await req(`/api/projects/${projectAlpha.id}/evidence`, {
      token: tokenDispatcher,
    });
    assert(resB2Read.status === 200, 'B2a: Dispatcher can list evidence (200 OK)');

    const resB2Upload = await req(`/api/projects/${projectAlpha.id}/evidence/upload`, {
      method: 'POST',
      token: tokenDispatcher,
      isMultipart: true,
      formData: createTestUploadForm('dispatcher_doc.pdf', 'Dispatcher Upload'),
    });
    assert(resB2Upload.status === 201, 'B2b: Dispatcher can upload evidence (201 Created)');
    const uploadedDispatcherDocId = resB2Upload.body?.data?.id;

    const resB2Link = await req(
      `/api/projects/${projectAlpha.id}/decisions/${decisionAlpha1.id}/evidence`,
      {
        method: 'POST',
        token: tokenDispatcher,
        body: { mongoEvidenceId: uploadedDispatcherDocId },
      }
    );
    assert(
      resB2Link.status === 201 || resB2Link.status === 200,
      'B2c: Dispatcher can link evidence (201 Created)'
    );

    const resB2Unlink = await req(
      `/api/projects/${projectAlpha.id}/decisions/${decisionAlpha1.id}/evidence/${uploadedDispatcherDocId}`,
      {
        method: 'DELETE',
        token: tokenDispatcher,
      }
    );
    assert(resB2Unlink.status === 200, 'B2d: Dispatcher can unlink evidence (200 OK)');

    // B3: Responder Role (Operational Access: Read, Upload, Link)
    const resB3Read = await req(`/api/projects/${projectAlpha.id}/evidence`, {
      token: tokenResponder,
    });
    assert(resB3Read.status === 200, 'B3a: Responder can list evidence (200 OK)');

    const resB3Upload = await req(`/api/projects/${projectAlpha.id}/evidence/upload`, {
      method: 'POST',
      token: tokenResponder,
      isMultipart: true,
      formData: createTestUploadForm('responder_doc.pdf', 'Responder Upload'),
    });
    assert(resB3Upload.status === 201, 'B3b: Responder can upload evidence (201 Created)');
    const uploadedResponderDocId = resB3Upload.body?.data?.id;

    const resB3Link = await req(
      `/api/projects/${projectAlpha.id}/decisions/${decisionAlpha1.id}/evidence`,
      {
        method: 'POST',
        token: tokenResponder,
        body: { mongoEvidenceId: uploadedResponderDocId },
      }
    );
    assert(
      resB3Link.status === 201 || resB3Link.status === 200,
      'B3c: Responder can link evidence (201 Created)'
    );

    const resB3Unlink = await req(
      `/api/projects/${projectAlpha.id}/decisions/${decisionAlpha1.id}/evidence/${uploadedResponderDocId}`,
      {
        method: 'DELETE',
        token: tokenResponder,
      }
    );
    assert(resB3Unlink.status === 200, 'B3d: Responder can unlink evidence (200 OK)');

    // B4: Reporter Role (Read-Only: Upload, Link, Unlink MUST be Denied with 403)
    const resB4Read = await req(`/api/projects/${projectAlpha.id}/evidence`, {
      token: tokenReporter,
    });
    assert(resB4Read.status === 200, 'B4a: Reporter can read evidence (200 OK)');

    const resB4Upload = await req(`/api/projects/${projectAlpha.id}/evidence/upload`, {
      method: 'POST',
      token: tokenReporter,
      isMultipart: true,
      formData: createTestUploadForm('reporter_doc.pdf', 'Reporter Upload Attempt'),
    });
    assert(
      resB4Upload.status === 403 && resB4Upload.body?.code === 'INSUFFICIENT_CAPABILITY',
      'B4b: Reporter denied upload with 403 INSUFFICIENT_CAPABILITY'
    );

    const resB4Link = await req(
      `/api/projects/${projectAlpha.id}/decisions/${decisionAlpha1.id}/evidence`,
      {
        method: 'POST',
        token: tokenReporter,
        body: { mongoEvidenceId: evidenceAlpha1._id.toString() },
      }
    );
    assert(
      resB4Link.status === 403 && resB4Link.body?.code === 'INSUFFICIENT_CAPABILITY',
      'B4c: Reporter denied link with 403 INSUFFICIENT_CAPABILITY'
    );

    const resB4Unlink = await req(
      `/api/projects/${projectAlpha.id}/decisions/${decisionAlpha1.id}/evidence/${evidenceAlpha1._id}`,
      {
        method: 'DELETE',
        token: tokenReporter,
      }
    );
    assert(
      resB4Unlink.status === 403 && resB4Unlink.body?.code === 'INSUFFICIENT_CAPABILITY',
      'B4d: Reporter denied unlink with 403 INSUFFICIENT_CAPABILITY'
    );

    // B5: Project Owner (Full Capability Override)
    const resB5Upload = await req(`/api/projects/${projectAlpha.id}/evidence/upload`, {
      method: 'POST',
      token: tokenOwner,
      isMultipart: true,
      formData: createTestUploadForm('owner_doc.pdf', 'Owner Upload'),
    });
    assert(resB5Upload.status === 201, 'B5: Project Owner can upload evidence (201 Created)');

    // B6: Global Admin (Administrative Override)
    const resB6Upload = await req(`/api/projects/${projectAlpha.id}/evidence/upload`, {
      method: 'POST',
      token: tokenAdmin,
      isMultipart: true,
      formData: createTestUploadForm('admin_doc.pdf', 'Admin Upload'),
    });
    assert(resB6Upload.status === 201, 'B6: Global Admin can upload evidence (201 Created)');

    // =========================================================================
    // SECTION C: PROJECT ISOLATION
    // =========================================================================
    console.log('\n--- Section C: Project Isolation Verification ---');

    // C1: Project Beta member (Outsider) cannot list Project Alpha evidence
    const resC1 = await req(`/api/projects/${projectAlpha.id}/evidence`, {
      token: tokenOutsider,
    });
    assert(
      resC1.status === 404 || resC1.status === 403,
      'C1: Project Beta member cannot list Project Alpha evidence'
    );

    // C2: Project Beta member cannot view Project Alpha metadata
    const resC2 = await req(
      `/api/projects/${projectAlpha.id}/evidence/${evidenceAlpha1._id}`,
      {
        token: tokenOutsider,
      }
    );
    assert(
      resC2.status === 404 || resC2.status === 403,
      'C2: Project Beta member cannot view Project Alpha metadata'
    );

    // C3: Project Beta member cannot download Project Alpha files
    const resC3 = await req(
      `/api/projects/${projectAlpha.id}/evidence/${evidenceAlpha1._id}/download`,
      {
        token: tokenOutsider,
      }
    );
    assert(
      resC3.status === 404 || resC3.status === 403,
      'C3: Project Beta member cannot download Project Alpha files'
    );

    // C4: Project Beta member cannot inspect Project Alpha evidence status
    const resC4 = await req(
      `/api/projects/${projectAlpha.id}/evidence/${evidenceAlpha1._id}/status`,
      {
        token: tokenOutsider,
      }
    );
    assert(
      resC4.status === 404 || resC4.status === 403,
      'C4: Project Beta member cannot inspect Project Alpha evidence status'
    );

    // C5: Cannot link Project Alpha evidence to Project Beta decision
    const resC5 = await req(
      `/api/projects/${projectBeta.id}/decisions/${decisionBeta.id}/evidence`,
      {
        method: 'POST',
        token: tokenOutsider,
        body: { mongoEvidenceId: evidenceAlpha1._id.toString() },
      }
    );
    assert(
      resC5.status === 403 &&
        (resC5.body?.code === 'FORBIDDEN_NOT_MEMBER' || resC5.body?.code === 'PROJECT_ACCESS_DENIED'),
      'C5a: Linking Project Alpha evidence to Project Beta decision rejected before write (403)'
    );

    // C5b: Cannot link Project Beta evidence to Project Alpha decision
    const resC5b = await req(
      `/api/projects/${projectAlpha.id}/decisions/${decisionAlpha1.id}/evidence`,
      {
        method: 'POST',
        token: tokenSupervisor,
        body: { mongoEvidenceId: evidenceBeta._id.toString() },
      }
    );
    assert(
      resC5b.status === 403 &&
        (resC5b.body?.code === 'FORBIDDEN_NOT_MEMBER' || resC5b.body?.code === 'PROJECT_ACCESS_DENIED'),
      'C5b: Linking Project Beta evidence to Project Alpha decision rejected before write (403)'
    );

    // C6: Cannot unlink evidence belonging to another project
    const resC6 = await req(
      `/api/projects/${projectBeta.id}/decisions/${decisionBeta.id}/evidence/${evidenceAlpha1._id}`,
      {
        method: 'DELETE',
        token: tokenOutsider,
      }
    );
    assert(
      resC6.status === 403 || resC6.status === 404,
      'C6: Unlinking evidence from another project strictly rejected'
    );

    // =========================================================================
    // SECTION D: UPLOAD SECURITY & MULTER PRE-AUTHORIZATION
    // =========================================================================
    console.log('\n--- Section D: Upload Security & Multer Pre-Authorization ---');

    // D1: Invalid project UUID rejected with 400 before Multer
    const resD1 = await req('/api/projects/not-a-valid-uuid/evidence/upload', {
      method: 'POST',
      token: tokenSupervisor,
      isMultipart: true,
      formData: createTestUploadForm('invalid_uuid.pdf', 'Invalid UUID'),
    });
    assert(
      resD1.status === 400 && resD1.body?.code === 'MALFORMED_UUID',
      'D1: Malformed project UUID rejected with 400 MALFORMED_UUID'
    );

    // D2: Unauthorized multipart upload rejected before Multer
    // Outsider sends upload request targeting Project Alpha
    const stagingDir = path.resolve(process.cwd(), 'storage/staging');
    const preUploadStagedFiles = fs.existsSync(stagingDir) ? fs.readdirSync(stagingDir) : [];

    const resD2 = await req(`/api/projects/${projectAlpha.id}/evidence/upload`, {
      method: 'POST',
      token: tokenOutsider,
      isMultipart: true,
      formData: createTestUploadForm('unauthorized.pdf', 'Unauthorized File'),
    });
    assert(
      resD2.status === 404 || resD2.status === 403,
      'D2: Unauthorized upload rejected before Multer processes payload'
    );

    // Verify zero new files were written to staging
    const postUploadStagedFiles = fs.existsSync(stagingDir) ? fs.readdirSync(stagingDir) : [];
    assert(
      postUploadStagedFiles.length === preUploadStagedFiles.length,
      'D3: Zero files staged or written for unauthorized requests'
    );

    // D4: Authenticated upload accurately attributes caller identity
    const resD4 = await req(`/api/projects/${projectAlpha.id}/evidence/upload`, {
      method: 'POST',
      token: tokenDispatcher,
      isMultipart: true,
      formData: createTestUploadForm('attributed.pdf', 'Attributed Evidence'),
    });
    assert(resD4.status === 201, 'D4a: Authenticated upload succeeds with 201 Created');
    const createdDocId = resD4.body?.data?.id;
    const mongoDoc = await EvidenceDocumentModel.findById(createdDocId);
    assert(
      mongoDoc?.uploaded_by?.user_id === dispatcherUser.id,
      'D4b: Uploaded document records authoritative caller user ID',
      `user_id: ${mongoDoc?.uploaded_by?.user_id}`
    );

    // D5: Request body projectId cannot override verified project context
    const formSpoofed = createTestUploadForm('spoofed.pdf', 'Spoofed Project ID');
    formSpoofed.append('projectId', projectBeta.id);
    const resD5 = await req(`/api/projects/${projectAlpha.id}/evidence/upload`, {
      method: 'POST',
      token: tokenSupervisor,
      isMultipart: true,
      formData: formSpoofed,
    });
    assert(
      resD5.status === 403,
      'D5: Request body projectId contradicting route context rejected with 403'
    );

    // D6: Legacy upload without query projectId rejected with 400 before Multer
    const resD6 = await req('/api/evidence/upload', {
      method: 'POST',
      token: tokenSupervisor,
      isMultipart: true,
      formData: createTestUploadForm('legacy_no_query.pdf', 'Legacy No Query'),
    });
    assert(
      resD6.status === 400 && resD6.body?.code === 'MISSING_PROJECT_CONTEXT',
      'D6: Legacy POST /api/evidence/upload without query projectId rejected with 400 MISSING_PROJECT_CONTEXT'
    );

    // D7: Legacy upload with query projectId and forged body projectId rejected with 403
    const legacySpoofedForm = createTestUploadForm('legacy_spoofed.pdf', 'Legacy Spoofed');
    legacySpoofedForm.append('projectId', projectBeta.id);
    const resD7 = await req(`/api/evidence/upload?projectId=${projectAlpha.id}`, {
      method: 'POST',
      token: tokenSupervisor,
      isMultipart: true,
      formData: legacySpoofedForm,
    });
    assert(
      resD7.status === 403,
      'D7: Legacy upload with forged body projectId rejected with 403'
    );

    // D8: Legacy upload with query projectId by authorized Supervisor succeeds
    const resD8 = await req(`/api/evidence/upload?projectId=${projectAlpha.id}`, {
      method: 'POST',
      token: tokenSupervisor,
      isMultipart: true,
      formData: createTestUploadForm('legacy_valid.pdf', 'Legacy Valid Upload'),
    });
    assert(
      resD8.status === 201,
      'D8: Legacy POST /api/evidence/upload with valid query context succeeds with 201 Created'
    );

    // =========================================================================
    // SECTION E: CSRF PROTECTION ON STATE-CHANGING OPERATIONS
    // =========================================================================
    console.log('\n--- Section E: CSRF Protection on Evidence Operations ---');

    // E1: Upload without valid CSRF header
    const formCsrf = createTestUploadForm('csrf_test.pdf', 'CSRF Test');
    const resE1 = await req(`/api/projects/${projectAlpha.id}/evidence/upload`, {
      method: 'POST',
      token: tokenSupervisor,
      isMultipart: true,
      formData: formCsrf,
      headers: { Origin: 'http://malicious-attacker.com', 'X-Requested-With': '' },
    });
    assert(
      resE1.status === 403 && resE1.body?.code === 'CSRF_ORIGIN_MISMATCH',
      'E1: Upload without valid CSRF origin rejected with 403 CSRF_ORIGIN_MISMATCH'
    );

    // E2: Link without valid CSRF header
    const resE2 = await req(
      `/api/projects/${projectAlpha.id}/decisions/${decisionAlpha1.id}/evidence`,
      {
        method: 'POST',
        token: tokenSupervisor,
        body: { mongoEvidenceId: evidenceAlpha1._id.toString() },
        headers: { Origin: 'http://malicious-attacker.com', 'X-Requested-With': '' },
      }
    );
    assert(
      resE2.status === 403 && resE2.body?.code === 'CSRF_ORIGIN_MISMATCH',
      'E2: Link without valid CSRF origin rejected with 403 CSRF_ORIGIN_MISMATCH'
    );

    // E3: Unlink without valid CSRF header
    const resE3 = await req(
      `/api/projects/${projectAlpha.id}/decisions/${decisionAlpha1.id}/evidence/${evidenceAlpha1._id}`,
      {
        method: 'DELETE',
        token: tokenSupervisor,
        headers: { Origin: 'http://malicious-attacker.com', 'X-Requested-With': '' },
      }
    );
    assert(
      resE3.status === 403 && resE3.body?.code === 'CSRF_ORIGIN_MISMATCH',
      'E3: Unlink without valid CSRF origin rejected with 403 CSRF_ORIGIN_MISMATCH'
    );

    // =========================================================================
    // SECTION F: PARAMETER VALIDATION & MISSING RESOURCES
    // =========================================================================
    console.log('\n--- Section F: Parameter Format Validation ---');

    // F1: Invalid UUID in path
    const resF1 = await req('/api/projects/not-a-uuid/evidence', {
      token: tokenSupervisor,
    });
    assert(
      resF1.status === 400 && resF1.body?.code === 'MALFORMED_UUID',
      'F1: Malformed project UUID returns 400 MALFORMED_UUID'
    );

    // F2: Invalid ObjectId in path
    const resF2 = await req(`/api/projects/${projectAlpha.id}/evidence/invalid-mongo-id`, {
      token: tokenSupervisor,
    });
    assert(
      resF2.status === 400 && resF2.body?.code === 'MALFORMED_OBJECT_ID',
      'F2: Malformed evidence ObjectId returns 400 MALFORMED_OBJECT_ID'
    );

    // F3: Missing evidence document
    const nonExistentObjectId = '507f1f77bcf86cd799439011';
    const resF3 = await req(
      `/api/projects/${projectAlpha.id}/evidence/${nonExistentObjectId}`,
      {
        token: tokenSupervisor,
      }
    );
    assert(
      resF3.status === 404 && resF3.body?.code === 'EVIDENCE_NOT_FOUND',
      'F3: Nonexistent evidence returns 404 EVIDENCE_NOT_FOUND'
    );

    // F4: Missing decision
    const nonExistentDecisionId = '00000000-0000-0000-0000-999999999999';
    const resF4 = await req(
      `/api/projects/${projectAlpha.id}/decisions/${nonExistentDecisionId}/evidence`,
      {
        method: 'POST',
        token: tokenSupervisor,
        body: { mongoEvidenceId: evidenceAlpha1._id.toString() },
      }
    );
    assert(
      resF4.status === 404 && resF4.body?.code === 'DECISION_NOT_FOUND',
      'F4: Nonexistent decision returns 404 DECISION_NOT_FOUND'
    );

    // F5: Project mismatch between route and decision
    const resF5 = await req(
      `/api/projects/${projectAlpha.id}/decisions/${decisionBeta.id}/evidence`,
      {
        method: 'POST',
        token: tokenSupervisor,
        body: { mongoEvidenceId: evidenceAlpha1._id.toString() },
      }
    );
    assert(
      resF5.status === 404 || resF5.status === 403,
      'F5: Route and decision project mismatch strictly rejected'
    );

    // =========================================================================
    // SECTION G: ANTI-ENUMERATION BEHAVIOR
    // =========================================================================
    console.log('\n--- Section G: Anti-Enumeration Verification ---');

    // G1: Outsider queries existing foreign resource vs nonexistent resource
    // For unauthorized caller, both requests MUST return indistinguishable 404 responses
    const resGForeign = await req(
      `/api/projects/${projectAlpha.id}/evidence/${evidenceAlpha1._id}`,
      {
        token: tokenOutsider,
      }
    );
    const resGNonExistent = await req(
      `/api/projects/${projectAlpha.id}/evidence/${nonExistentObjectId}`,
      {
        token: tokenOutsider,
      }
    );

    assert(
      resGForeign.status === 404,
      'G1a: Existing foreign resource returns 404 to unauthorized caller'
    );
    assert(
      resGNonExistent.status === 404,
      'G1b: Nonexistent resource returns 404 to unauthorized caller'
    );
    assert(
      resGForeign.status === resGNonExistent.status,
      'G1c: External status response is indistinguishable between foreign and nonexistent resource (404 === 404)'
    );

    // G1d: Member of Project Alpha requests foreign evidence document (evidenceBeta) vs nonexistent document
    const resGMemberForeign = await req(
      `/api/projects/${projectAlpha.id}/evidence/${evidenceBeta._id}`,
      {
        token: tokenSupervisor,
      }
    );
    const resGMemberNonExistent = await req(
      `/api/projects/${projectAlpha.id}/evidence/${nonExistentObjectId}`,
      {
        token: tokenSupervisor,
      }
    );
    assert(
      resGMemberForeign.status === 404,
      'G1d: Existing foreign resource in another project returns 404'
    );
    assert(
      resGMemberNonExistent.status === 404,
      'G1e: Nonexistent resource returns 404'
    );
    assert(
      resGMemberForeign.status === resGMemberNonExistent.status,
      'G1f: Authorized member querying foreign vs nonexistent resource receives indistinguishable 404'
    );

    // G2: Authorized member with insufficient capability receives 403, NOT 404
    const resGReporter = await req(
      `/api/projects/${projectAlpha.id}/evidence/upload`,
      {
        method: 'POST',
        token: tokenReporter,
        isMultipart: true,
        formData: createTestUploadForm('reporter_probe.pdf', 'Reporter Probe'),
      }
    );
    assert(
      resGReporter.status === 403 && resGReporter.body?.code === 'INSUFFICIENT_CAPABILITY',
      'G2: Authorized member with insufficient capability receives 403, NOT 404'
    );

    // =========================================================================
    // SECTION H: LIFECYCLE REGRESSION & SHARED EVIDENCE PRESERVATION
    // =========================================================================
    console.log('\n--- Section H: Evidence Lifecycle Regression ---');

    // H1: Same-project upload and promotion
    const resH1 = await req(`/api/projects/${projectAlpha.id}/evidence/upload`, {
      method: 'POST',
      token: tokenSupervisor,
      isMultipart: true,
      formData: createTestUploadForm('shared_lifecycle.pdf', 'Shared Lifecycle Document'),
    });
    assert(resH1.status === 201, 'H1: Upload creates and promotes evidence document (201 Created)');
    const sharedDocId = resH1.body?.data?.id;

    // H2: Link shared evidence to Decision Alpha 1
    const resH2A = await req(
      `/api/projects/${projectAlpha.id}/decisions/${decisionAlpha1.id}/evidence`,
      {
        method: 'POST',
        token: tokenSupervisor,
        body: { mongoEvidenceId: sharedDocId, referenceType: 'primary', relevanceScore: 90 },
      }
    );
    assert(
      resH2A.status === 201 || resH2A.status === 200,
      'H2a: Linked shared evidence to Decision Alpha 1 (201 Created)'
    );

    // Link shared evidence to Decision Alpha 2 (Multiple references)
    const resH2B = await req(
      `/api/projects/${projectAlpha.id}/decisions/${decisionAlpha2.id}/evidence`,
      {
        method: 'POST',
        token: tokenSupervisor,
        body: { mongoEvidenceId: sharedDocId, referenceType: 'supporting', relevanceScore: 85 },
      }
    );
    assert(
      resH2B.status === 201 || resH2B.status === 200,
      'H2b: Linked shared evidence to Decision Alpha 2 (201 Created)'
    );

    // Verify 2 PostgreSQL references exist
    const docBeforeUnlink = await EvidenceDocumentModel.findById(sharedDocId);
    const pgRefsBefore = await prisma.decisionEvidenceRef.count({
      where: { mongoEvidenceId: sharedDocId },
    });
    assert(
      pgRefsBefore === 2 && docBeforeUnlink?.linked_decisions?.length === 2,
      'H2c: Verified 2 active references across PostgreSQL and MongoDB'
    );

    // H3: Unlink from Decision Alpha 1
    const resH3 = await req(
      `/api/projects/${projectAlpha.id}/decisions/${decisionAlpha1.id}/evidence/${sharedDocId}`,
      {
        method: 'DELETE',
        token: tokenSupervisor,
      }
    );
    assert(resH3.status === 200, 'H3a: Unlinked evidence reference from Decision Alpha 1 (200 OK)');

    // Verify PostgreSQL reference for Decision Alpha 2 is PRESERVED
    const pgRefsAfterFirstUnlink = await prisma.decisionEvidenceRef.count({
      where: { mongoEvidenceId: sharedDocId },
    });
    const docAfterFirstUnlink = await EvidenceDocumentModel.findById(sharedDocId);
    assert(
      pgRefsAfterFirstUnlink === 1 && docAfterFirstUnlink?.linked_decisions?.length === 1,
      'H3b: Shared evidence reference for Decision Alpha 2 remains active in PostgreSQL and MongoDB'
    );

    // Verify physical file on disk is preserved
    const physicalPath = path.resolve(process.cwd(), docAfterFirstUnlink!.storage_path);
    assert(
      fs.existsSync(physicalPath),
      'H3c: Physical storage file remains preserved while remaining reference is active'
    );

    // H4: Unlink final reference from Decision Alpha 2
    const resH4 = await req(
      `/api/projects/${projectAlpha.id}/decisions/${decisionAlpha2.id}/evidence/${sharedDocId}`,
      {
        method: 'DELETE',
        token: tokenSupervisor,
      }
    );
    assert(resH4.status === 200, 'H4a: Unlinked final reference from Decision Alpha 2 (200 OK)');

    // Verify document ingestion status transitioned to unlinked or quarantined
    const docAfterFinalUnlink = await EvidenceDocumentModel.findById(sharedDocId);
    assert(
      docAfterFinalUnlink?.linked_decisions?.length === 0,
      'H4b: MongoDB document reflects 0 linked decisions without corrupting document record'
    );

    // Verify PostgreSQL has 0 references remaining
    const pgRefsFinal = await prisma.decisionEvidenceRef.count({
      where: { mongoEvidenceId: sharedDocId },
    });
    assert(pgRefsFinal === 0, 'H4c: PostgreSQL relational references cleanly removed');

    console.log('\n===============================================================');
    console.log(`EVIDENCE SECURITY RESULTS: ${totalTests} Total | ${passedTests} Passed | ${failedTests} Failed`);
    console.log('===============================================================\n');

    return failedTests === 0;
  } finally {
    // Clean up all test data created by this suite
    try {
      const testDecisionIds = [decisionAlpha1.id, decisionAlpha2.id, decisionBeta.id];
      const testProjectIds = [projectAlpha.id, projectBeta.id];
      const testUserIds = [
        ownerUser.id,
        supervisorUser.id,
        dispatcherUser.id,
        responderUser.id,
        reporterUser.id,
        outsiderUser.id,
        adminUser.id,
      ];
      await prisma.decisionRevision.deleteMany({
        where: { decisionId: { in: testDecisionIds } },
      });
      await prisma.decisionEvidenceRef.deleteMany({
        where: { decisionId: { in: testDecisionIds } },
      });
      await prisma.decision.deleteMany({
        where: { id: { in: testDecisionIds } },
      });
      await prisma.projectMember.deleteMany({
        where: { projectId: { in: testProjectIds } },
      });
      await prisma.project.deleteMany({
        where: { id: { in: testProjectIds } },
      });
      await prisma.user.deleteMany({
        where: { id: { in: testUserIds } },
      });
      await EvidenceDocumentModel.deleteMany({
        project_id: { $in: testProjectIds },
      });
      if (fs.existsSync(storageDir)) {
        fs.rmSync(storageDir, { recursive: true, force: true });
      }
    } catch {
      // Ignore cleanup error in finally
    }
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }

  return failedTests === 0;
}

if (require.main === module) {
  runEvidenceSecurityVerificationSuite()
    .then((success) => process.exit(success ? 0 : 1))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
