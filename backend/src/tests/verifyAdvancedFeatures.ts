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
import { connectMongo } from '../config/mongo';
import { signAccessToken } from '../utils/jwt';
import { hashPassword } from '../utils/password';
import {
  UserRole,
  DecisionStatus,
  DecisionCategory,
  DecisionPriority,
} from '@prisma/client';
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

export async function runAdvancedFeaturesVerificationSuite(): Promise<boolean> {
  console.log('\n===============================================================');
  console.log('   CAUSECHAIN PHASE 3.3.3: BUSINESS API VERIFICATION SUITE     ');
  console.log('===============================================================\n');

  // Verify test database isolation guard
  const currentDbUrl = process.env.DATABASE_URL || '';
  if (!currentDbUrl.includes('causechain_test')) {
    throw new Error(
      `ISOLATION ABORT: Test suite must run against 'causechain_test'. Got: ${currentDbUrl}`
    );
  }

  await connectMongo();

  // Test UUID prefixes for clean isolation
  const U_OWNER = '00000000-0000-0000-0000-000000000301';
  const U_SUPERVISOR = '00000000-0000-0000-0000-000000000302';
  const U_DISPATCHER = '00000000-0000-0000-0000-000000000303';
  const U_RESPONDER = '00000000-0000-0000-0000-000000000304';
  const U_OUTSIDER = '00000000-0000-0000-0000-000000000305';

  const P_ALPHA = '00000000-0000-0000-0000-000000000401';
  const P_BETA = '00000000-0000-0000-0000-000000000402';
  const P_EMPTY = '00000000-0000-0000-0000-000000000403';

  const D_ALPHA_1 = '00000000-0000-0000-0000-000000000501';
  const D_ALPHA_2 = '00000000-0000-0000-0000-000000000502';
  const D_ALPHA_3 = '00000000-0000-0000-0000-000000000503';
  const D_BETA_1 = '00000000-0000-0000-0000-000000000504';

  // Clean up any existing records from previous test runs
  await prisma.decisionRelationship.deleteMany({
    where: {
      OR: [
        { sourceDecisionId: { in: [D_ALPHA_1, D_ALPHA_2, D_ALPHA_3, D_BETA_1] } },
        { targetDecisionId: { in: [D_ALPHA_1, D_ALPHA_2, D_ALPHA_3, D_BETA_1] } },
      ],
    },
  });
  await prisma.scenario.deleteMany({
    where: { decisionId: { in: [D_ALPHA_1, D_ALPHA_2, D_ALPHA_3, D_BETA_1] } },
  });
  await prisma.decisionRevision.deleteMany({
    where: { decisionId: { in: [D_ALPHA_1, D_ALPHA_2, D_ALPHA_3, D_BETA_1] } },
  });
  await prisma.decisionEvidenceRef.deleteMany({
    where: { decisionId: { in: [D_ALPHA_1, D_ALPHA_2, D_ALPHA_3, D_BETA_1] } },
  });
  await prisma.assumption.deleteMany({
    where: { decisionId: { in: [D_ALPHA_1, D_ALPHA_2, D_ALPHA_3, D_BETA_1] } },
  });
  await prisma.alternative.deleteMany({
    where: { decisionId: { in: [D_ALPHA_1, D_ALPHA_2, D_ALPHA_3, D_BETA_1] } },
  });
  await prisma.decision.deleteMany({
    where: { id: { in: [D_ALPHA_1, D_ALPHA_2, D_ALPHA_3, D_BETA_1] } },
  });
  await prisma.projectMember.deleteMany({
    where: { projectId: { in: [P_ALPHA, P_BETA, P_EMPTY] } },
  });
  await prisma.project.deleteMany({
    where: { id: { in: [P_ALPHA, P_BETA, P_EMPTY] } },
  });
  await prisma.user.deleteMany({
    where: { id: { in: [U_OWNER, U_SUPERVISOR, U_DISPATCHER, U_RESPONDER, U_OUTSIDER] } },
  });
  await EvidenceDocumentModel.deleteMany({
    project_id: { $in: [P_ALPHA, P_BETA, P_EMPTY] },
  });

  const dummyPasswordHash = await hashPassword('SecureP@ssw0rd123!');

  // Seed Users
  await prisma.user.createMany({
    data: [
      { id: U_OWNER, email: 'adv_owner@causechain.test', passwordHash: dummyPasswordHash, name: 'Adv Owner', role: UserRole.ARCHITECT, isActive: true },
      { id: U_SUPERVISOR, email: 'adv_supervisor@causechain.test', passwordHash: dummyPasswordHash, name: 'Adv Supervisor', role: UserRole.ARCHITECT, isActive: true },
      { id: U_DISPATCHER, email: 'adv_dispatcher@causechain.test', passwordHash: dummyPasswordHash, name: 'Adv Dispatcher', role: UserRole.ARCHITECT, isActive: true },
      { id: U_RESPONDER, email: 'adv_responder@causechain.test', passwordHash: dummyPasswordHash, name: 'Adv Responder', role: UserRole.REVIEWER, isActive: true },
      { id: U_OUTSIDER, email: 'adv_outsider@causechain.test', passwordHash: dummyPasswordHash, name: 'Adv Outsider', role: UserRole.VIEWER, isActive: true },
    ],
  });

  // Seed Projects
  await prisma.project.createMany({
    data: [
      { id: P_ALPHA, name: 'Project Advanced Alpha', slug: 'project-adv-alpha', description: 'Primary test workspace', category: 'ARCHITECTURE', ownerId: U_OWNER },
      { id: P_BETA, name: 'Project Advanced Beta', slug: 'project-adv-beta', description: 'Foreign test workspace', category: 'ARCHITECTURE', ownerId: U_OUTSIDER },
      { id: P_EMPTY, name: 'Project Advanced Empty', slug: 'project-adv-empty', description: 'Zero metrics workspace', category: 'ARCHITECTURE', ownerId: U_OWNER },
    ],
  });

  // Seed Memberships
  await prisma.projectMember.createMany({
    data: [
      { projectId: P_ALPHA, userId: U_OWNER, roleTitle: 'Supervisor' },
      { projectId: P_ALPHA, userId: U_SUPERVISOR, roleTitle: 'Supervisor' },
      { projectId: P_ALPHA, userId: U_DISPATCHER, roleTitle: 'Dispatcher' },
      { projectId: P_ALPHA, userId: U_RESPONDER, roleTitle: 'Responder' },
      { projectId: P_BETA, userId: U_OUTSIDER, roleTitle: 'Supervisor' },
      { projectId: P_EMPTY, userId: U_OWNER, roleTitle: 'Supervisor' },
      { projectId: P_EMPTY, userId: U_SUPERVISOR, roleTitle: 'Supervisor' },
    ],
  });

  // Tokens
  const tokenSupervisor = signAccessToken({ sub: U_SUPERVISOR, email: 'adv_supervisor@causechain.test', name: 'Adv Supervisor', globalRole: 'ARCHITECT' });
  const tokenDispatcher = signAccessToken({ sub: U_DISPATCHER, email: 'adv_dispatcher@causechain.test', name: 'Adv Dispatcher', globalRole: 'ARCHITECT' });
  const tokenResponder = signAccessToken({ sub: U_RESPONDER, email: 'adv_responder@causechain.test', name: 'Adv Responder', globalRole: 'REVIEWER' });
  const tokenOutsider = signAccessToken({ sub: U_OUTSIDER, email: 'adv_outsider@causechain.test', name: 'Adv Outsider', globalRole: 'VIEWER' });

  // Seed Decisions
  await prisma.decision.create({
    data: {
      id: D_ALPHA_1,
      code: 'ADV-101',
      title: 'Adopt PostgreSQL pgvector for Knowledge Ledger',
      description: 'Foundational architecture decision for vector search',
      category: DecisionCategory.ARCHITECTURE,
      status: DecisionStatus.APPROVED,
      priority: DecisionPriority.CRITICAL,
      riskScore: 25,
      reasoning: 'Zero egress compliance mandated in-VPC vector representation.',
      expectedOutcome: 'Sub-10ms retrieval latency across ledger shards.',
      actualOutcome: 'Validated in staging: 6.1ms p99 latency achieved.',
      projectId: P_ALPHA,
      authorId: U_SUPERVISOR,
      assumptions: {
        create: [
          { statement: 'IOPS headroom remains >= 35%', status: 'VALID' },
          { statement: 'Vector memory fits in 16GB buffer pool', status: 'VALID' },
        ],
      },
    },
  });

  await prisma.decision.create({
    data: {
      id: D_ALPHA_2,
      code: 'ADV-102',
      title: 'Declarative Shard Partitioning Strategy',
      description: 'Monthly partition rollout for transaction ledger',
      category: DecisionCategory.DATA,
      status: DecisionStatus.DRAFT,
      priority: DecisionPriority.HIGH,
      riskScore: 45,
      reasoning: 'Partitioning isolates vacuum maintenance to inactive historical shards.',
      expectedOutcome: 'Zero autovacuum locking on hot ingest shards.',
      projectId: P_ALPHA,
      authorId: U_DISPATCHER,
      assumptions: {
        create: [
          { statement: 'Shard table count will not exceed 48 tables', status: 'UNTESTED' },
        ],
      },
    },
  });

  await prisma.decision.create({
    data: {
      id: D_ALPHA_3,
      code: 'ADV-103',
      title: 'Asymmetric Token Signatures for Gateway Handshakes',
      description: 'Ed25519 token signatures across edge proxies',
      category: DecisionCategory.SECURITY,
      status: DecisionStatus.UNDER_REVIEW,
      priority: DecisionPriority.MEDIUM,
      riskScore: 80,
      reasoning: 'Drastically reduces TLS gateway CPU load.',
      expectedOutcome: '4x faster handshake verification.',
      projectId: P_ALPHA,
      authorId: U_RESPONDER,
    },
  });

  // Foreign decision in Project Beta
  await prisma.decision.create({
    data: {
      id: D_BETA_1,
      code: 'ADV-BETA-1',
      title: 'Isolated Beta Architecture Decision',
      description: 'Strict multi-tenant boundary decision',
      category: DecisionCategory.INFRASTRUCTURE,
      status: DecisionStatus.DRAFT,
      priority: DecisionPriority.LOW,
      riskScore: 10,
      reasoning: 'Beta workspace decision for tenant isolation testing.',
      expectedOutcome: 'Zero cross-tenant boundary leakage.',
      projectId: P_BETA,
      authorId: U_OUTSIDER,
    },
  });

  // Seed MongoDB Evidence Document for Project Alpha
  await EvidenceDocumentModel.create({
    title: 'HNSW Latency Benchmark',
    file_name: 'hnsw_benchmark.pdf',
    file_size_bytes: 2048576,
    mime_type: 'application/pdf',
    checksum_sha256: '9999888877776666555544443333222211110000aaaabbbbccccddddeeeeffff',
    storage_path: `storage/evidence/${P_ALPHA}/hnsw_benchmark.pdf`,
    type: 'benchmark',
    verification_status: 'verified',
    ingestion_status: 'active',
    confidence_score: 96,
    summary: 'Vector index latency benchmark results',
    extracted_content: { raw_text: 'HNSW p99 latency 6.1ms across 4M vectors' },
    linked_decisions: [D_ALPHA_1],
    project_id: P_ALPHA,
    uploaded_by: { user_id: U_SUPERVISOR, name: 'Adv Supervisor', email: 'adv_supervisor@causechain.test' },
  });

  // Link evidence reference in PostgreSQL
  await prisma.decisionEvidenceRef.create({
    data: {
      decisionId: D_ALPHA_1,
      mongoEvidenceId: '6afd81fccbc313aef007d999',
      checksumSha256: '9999888877776666555544443333222211110000aaaabbbbccccddddeeeeffff',
      referenceType: 'primary_proof',
      relevanceScore: 98,
    },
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
      headers.Authorization = `Bearer ${options.token}`;
    }

    const response = await fetch(url, {
      method: options.method || 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });

    let body: any = null;
    const text = await response.text();
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }

    return {
      status: response.status,
      headers: response.headers,
      body,
    };
  }

  try {
    // ========================================================================
    // SECTION A: RELATIONSHIPS & GRAPH CYCLES
    // ========================================================================
    console.log('\n--- Section A: Decision Relationships & Causal Cycles ---');

    // A1: Valid relationship creation
    const resA1 = await req(`/api/projects/${P_ALPHA}/relationships`, {
      method: 'POST',
      token: tokenSupervisor,
      body: {
        sourceDecisionId: D_ALPHA_1,
        targetDecisionId: D_ALPHA_2,
        type: 'LEADS_TO',
        rationale: 'PostgreSQL choice mandates declarative table partitioning.',
        weight: 1.0,
      },
    });
    assert(resA1.status === 201, 'A1: Valid relationship creation returns 201 Created');
    assert(resA1.body?.data?.relationship?.id !== undefined, 'A1: Relationship record contains valid UUID');
    const rel1Id = resA1.body?.data?.relationship?.id;

    // A2: Self-link rejection
    const resA2 = await req(`/api/projects/${P_ALPHA}/relationships`, {
      method: 'POST',
      token: tokenSupervisor,
      body: {
        sourceDecisionId: D_ALPHA_1,
        targetDecisionId: D_ALPHA_1,
        type: 'LEADS_TO',
      },
    });
    assert(resA2.status === 400, 'A2: Self-relationship rejected with 400 Bad Request');
    assert(resA2.body?.code === 'SELF_RELATIONSHIP_NOT_ALLOWED', 'A2: Error code is strictly SELF_RELATIONSHIP_NOT_ALLOWED');

    // A3: Duplicate relationship rejection (409)
    const resA3 = await req(`/api/projects/${P_ALPHA}/relationships`, {
      method: 'POST',
      token: tokenSupervisor,
      body: {
        sourceDecisionId: D_ALPHA_1,
        targetDecisionId: D_ALPHA_2,
        type: 'LEADS_TO',
      },
    });
    assert(resA3.status === 409, 'A3: Duplicate relationship rejected with 409 Conflict');
    assert(resA3.body?.code === 'RELATIONSHIP_ALREADY_EXISTS', 'A3: Error code is strictly RELATIONSHIP_ALREADY_EXISTS');

    // A4: Cross-project relationship rejection
    const resA4 = await req(`/api/projects/${P_ALPHA}/relationships`, {
      method: 'POST',
      token: tokenSupervisor,
      body: {
        sourceDecisionId: D_ALPHA_1,
        targetDecisionId: D_BETA_1, // Belongs to Project Beta!
        type: 'LEADS_TO',
      },
    });
    assert(resA4.status === 400, 'A4: Cross-project relationship rejected with 400 Bad Request');
    assert(resA4.body?.code === 'CROSS_PROJECT_RELATIONSHIP', 'A4: Error code is strictly CROSS_PROJECT_RELATIONSHIP');

    // Add intermediate edge D_ALPHA_2 -> D_ALPHA_3 (LEADS_TO)
    const resA5a = await req(`/api/projects/${P_ALPHA}/relationships`, {
      method: 'POST',
      token: tokenDispatcher,
      body: {
        sourceDecisionId: D_ALPHA_2,
        targetDecisionId: D_ALPHA_3,
        type: 'LEADS_TO',
        rationale: 'Sharded data requires distributed token validation.',
      },
    });
    assert(resA5a.status === 201, 'A5a: Intermediate chain edge created (D1 -> D2 -> D3)');

    // A5: Causal cycle prevention (attempt D_ALPHA_3 -> D_ALPHA_1)
    const resA5b = await req(`/api/projects/${P_ALPHA}/relationships`, {
      method: 'POST',
      token: tokenSupervisor,
      body: {
        sourceDecisionId: D_ALPHA_3,
        targetDecisionId: D_ALPHA_1,
        type: 'LEADS_TO',
        rationale: 'Invalid cyclical edge',
      },
    });
    assert(resA5b.status === 409, 'A5b: Circular causal dependency rejected with 409 Conflict');
    assert(resA5b.body?.code === 'CYCLIC_DEPENDENCY_DETECTED', 'A5b: Error code is strictly CYCLIC_DEPENDENCY_DETECTED');

    // A6: List relationships for project
    const resA6 = await req(`/api/projects/${P_ALPHA}/relationships`, {
      token: tokenResponder,
    });
    assert(resA6.status === 200, 'A6: List project relationships returns 200 OK');
    assert(resA6.body?.data?.relationships?.length === 2, 'A6: Exactly 2 relationships listed for project Alpha');

    // A7: Get relationship by ID
    const resA7 = await req(`/api/projects/${P_ALPHA}/relationships/${rel1Id}`, {
      token: tokenResponder,
    });
    assert(resA7.status === 200, 'A7: Get relationship by ID returns 200 OK');
    assert(resA7.body?.data?.relationship?.id === rel1Id, 'A7: Returned correct relationship record');

    // A8: Foreign project member cannot access relationship (anti-enumeration 404/403)
    const resA8 = await req(`/api/projects/${P_ALPHA}/relationships/${rel1Id}`, {
      token: tokenOutsider,
    });
    assert(resA8.status === 403 || resA8.status === 404, 'A8: Non-member denied relationship access');

    // A9: Authorized deletion
    const resA9 = await req(`/api/projects/${P_ALPHA}/relationships/${rel1Id}`, {
      method: 'DELETE',
      token: tokenSupervisor,
    });
    assert(resA9.status === 200, 'A9: Authorized relationship deletion returns 200 OK');

    // Re-create D1 -> D2 for subsequent graph tests
    await req(`/api/projects/${P_ALPHA}/relationships`, {
      method: 'POST',
      token: tokenSupervisor,
      body: {
        sourceDecisionId: D_ALPHA_1,
        targetDecisionId: D_ALPHA_2,
        type: 'LEADS_TO',
        rationale: 'Restored edge for blast radius test',
      },
    });

    // ========================================================================
    // SECTION B: CAUSAL GRAPH & RECURSIVE IMPACT ENGINE
    // ========================================================================
    console.log('\n--- Section B: Causal Graph & Impact Engine ---');

    // B1: Fetch project graph
    const resB1 = await req(`/api/projects/${P_ALPHA}/graph`, {
      token: tokenResponder,
    });
    assert(resB1.status === 200, 'B1: Get project graph returns 200 OK');
    assert(resB1.body?.data?.nodes?.length === 3, 'B1: Graph contains 3 decision nodes');
    assert(resB1.body?.data?.edges?.length === 2, 'B1: Graph contains 2 relationship edges');
    assert(resB1.body?.data?.meta?.decisionCount === 3, 'B1: Graph meta accurately reflects decision count');

    // B2: Blast radius downstream traversal (D1 -> D2 -> D3)
    const resB2 = await req(`/api/projects/${P_ALPHA}/decisions/${D_ALPHA_1}/blast-radius`, {
      token: tokenResponder,
    });
    assert(resB2.status === 200, 'B2: Downstream blast radius returns 200 OK');
    assert(resB2.body?.data?.totalAffected === 2, 'B2: Exactly 2 downstream decisions affected (D2 at depth 1, D3 at depth 2)');
    assert(resB2.body?.data?.maxDepthReached === 2, 'B2: Traversal reached maximum depth 2');

    // B3: Blast radius bounded maxDepth
    const resB3 = await req(`/api/projects/${P_ALPHA}/decisions/${D_ALPHA_1}/blast-radius?maxDepth=1`, {
      token: tokenResponder,
    });
    assert(resB3.status === 200, 'B3: Bounded maxDepth returns 200 OK');
    assert(resB3.body?.data?.totalAffected === 1, 'B3: Clamped at depth 1 (only D2 returned)');

    // B4: Lineage upstream traversal (from D3 back to D2, D1)
    const resB4 = await req(`/api/projects/${P_ALPHA}/decisions/${D_ALPHA_3}/lineage`, {
      token: tokenResponder,
    });
    assert(resB4.status === 200, 'B4: Upstream lineage returns 200 OK');
    assert(resB4.body?.data?.totalAncestors === 2, 'B4: Found 2 upstream causal ancestors (D2, D1)');

    // ========================================================================
    // SECTION C: DECISION TIME MACHINE & REVISION DIFFS
    // ========================================================================
    console.log('\n--- Section C: Decision Time Machine & Revision Diffs ---');

    // Create revision v1.0 and v1.1 for D_ALPHA_2
    const resC1a = await req(`/api/projects/${P_ALPHA}/decisions/${D_ALPHA_2}`, {
      method: 'PATCH',
      token: tokenDispatcher,
      body: {
        title: 'Declarative Shard Partitioning (Revision 1.1)',
        reasoning: 'Updated rationale: Added strict autovacuum concurrency bounds.',
        version: 'v1.1',
        changeSummary: 'Refined autovacuum boundaries',
      },
    });
    assert(resC1a.status === 200, 'C1a: Decision updated with revision v1.1 (200 OK)');

    const resC1b = await req(`/api/projects/${P_ALPHA}/decisions/${D_ALPHA_2}`, {
      method: 'PATCH',
      token: tokenDispatcher,
      body: {
        title: 'Declarative Shard Partitioning (Revision 1.2)',
        riskScore: 60,
        version: 'v1.2',
        changeSummary: 'Elevated risk score following staging benchmark',
      },
    });
    assert(resC1b.status === 200, 'C1b: Decision updated with revision v1.2 (200 OK)');

    // C2: List historical revisions
    const resC2 = await req(`/api/projects/${P_ALPHA}/decisions/${D_ALPHA_2}/revisions`, {
      token: tokenResponder,
    });
    assert(resC2.status === 200, 'C2: List revisions returns 200 OK');
    assert(resC2.body?.data?.revisions?.length === 2, 'C2: Exactly 2 revisions listed');

    // C3: Fetch specific revision snapshot by version code
    const resC3 = await req(`/api/projects/${P_ALPHA}/decisions/${D_ALPHA_2}/revisions/v1.1`, {
      token: tokenResponder,
    });
    assert(resC3.status === 200, 'C3: Fetch snapshot by version code returns 200 OK');
    assert(resC3.body?.data?.revision?.version === 'v1.1', 'C3: Version matches v1.1');
    assert(resC3.body?.data?.revision?.snapshot !== undefined, 'C3: Contains immutable JSON snapshot');

    // C4: Compare revisions (static compare route before dynamic :version)
    const resC4 = await req(
      `/api/projects/${P_ALPHA}/decisions/${D_ALPHA_2}/revisions/compare?from=v1.1&to=v1.2`,
      {
        token: tokenResponder,
      }
    );
    assert(resC4.status === 200, 'C4: Compare revisions returns 200 OK');
    assert(resC4.body?.data?.fieldDeltas?.length > 0, 'C4: Accurately computed property-level field changes');
    assert(resC4.body?.data?.from?.version === 'v1.1', 'C4: Compares from v1.1');
    assert(resC4.body?.data?.to?.version === 'v1.2', 'C4: Compares to v1.2');

    // C5: Missing revision returns 404
    const resC5 = await req(`/api/projects/${P_ALPHA}/decisions/${D_ALPHA_2}/revisions/v9.9`, {
      token: tokenResponder,
    });
    assert(resC5.status === 404, 'C5: Nonexistent revision returns 404 NOT_FOUND');

    // ========================================================================
    // SECTION D: WHAT-IF COUNTERFACTUAL SCENARIOS
    // ========================================================================
    console.log('\n--- Section D: What-If Counterfactual Scenarios ---');

    // D1: Create scenario
    const resD1 = await req(`/api/projects/${P_ALPHA}/decisions/${D_ALPHA_1}/scenarios`, {
      method: 'POST',
      token: tokenDispatcher,
      body: {
        name: 'Managed Pinecone Alternative Branch',
        description: 'Simulate offloading vector storage to SaaS provider',
        divergencePoint: 'DEC-101 In-VPC mandate',
        impactScore: 85,
        riskAssessment: 'High egress exposure, zero local autovacuum contention.',
        estimatedCostChange: '+$4,200/mo',
        pros: ['Zero PostgreSQL write amplification', 'Managed indexing'],
        cons: ['Violates banking regulatory data sovereignty'],
        recommendationLevel: 'DISCOURAGED',
      },
    });
    assert(resD1.status === 201, 'D1: Scenario created successfully (201 Created)');
    assert(resD1.body?.data?.scenario?.id !== undefined, 'D1: Scenario record contains UUID');
    const scenarioId = resD1.body?.data?.scenario?.id;

    // D2: List scenarios for decision
    const resD2 = await req(`/api/projects/${P_ALPHA}/decisions/${D_ALPHA_1}/scenarios`, {
      token: tokenResponder,
    });
    assert(resD2.status === 200, 'D2: List scenarios returns 200 OK');
    assert(resD2.body?.data?.scenarios?.length === 1, 'D2: Exactly 1 scenario listed');

    // D3: Get scenario by ID
    const resD3 = await req(`/api/projects/${P_ALPHA}/scenarios/${scenarioId}`, {
      token: tokenResponder,
    });
    assert(resD3.status === 200, 'D3: Get scenario by ID returns 200 OK');
    assert(resD3.body?.data?.scenario?.name === 'Managed Pinecone Alternative Branch', 'D3: Returned correct scenario');

    // D4: Update scenario by creator (Dispatcher is creator)
    const resD4 = await req(`/api/projects/${P_ALPHA}/scenarios/${scenarioId}`, {
      method: 'PATCH',
      token: tokenDispatcher,
      body: {
        impactScore: 90,
        riskAssessment: 'Updated risk: Egress penalty escalated to Critical.',
      },
    });
    assert(resD4.status === 200, 'D4: Creator can update scenario (200 OK)');
    assert(resD4.body?.data?.scenario?.impactScore === 90, 'D4: Impact score updated to 90');

    // D5: Non-author Responder attempting edit is rejected with 403 (cannot bypass RBAC capability)
    const resD5 = await req(`/api/projects/${P_ALPHA}/scenarios/${scenarioId}`, {
      method: 'PATCH',
      token: tokenResponder,
      body: {
        impactScore: 50,
      },
    });
    assert(resD5.status === 403, 'D5: Non-author Responder rejected with 403');
    assert(resD5.body?.code === 'INSUFFICIENT_CAPABILITY', 'D5: Author role cannot bypass DECISION_EDIT_DRAFT capability');

    // D5b: Foreign-project scenario access returns anti-enumerated 404
    const resD5b = await req(`/api/projects/${P_BETA}/scenarios/${scenarioId}`, {
      token: tokenOutsider,
    });
    assert(resD5b.status === 404, 'D5b: Foreign-project scenario returns 404 NOT_FOUND');
    assert(resD5b.body?.code === 'SCENARIO_NOT_FOUND', 'D5b: Error code is strictly SCENARIO_NOT_FOUND (Anti-Enumeration)');

    // D6: Supervisor governance (Supervisor CAN update or delete author scenario)
    const resD6 = await req(`/api/projects/${P_ALPHA}/scenarios/${scenarioId}`, {
      method: 'PATCH',
      token: tokenSupervisor,
      body: {
        recommendationLevel: 'RECOMMENDED',
      },
    });
    assert(resD6.status === 200, 'D6: Supervisor can govern scenario across authors (200 OK)');

    // D7: Delete scenario by Supervisor
    const resD7 = await req(`/api/projects/${P_ALPHA}/scenarios/${scenarioId}`, {
      method: 'DELETE',
      token: tokenSupervisor,
    });
    assert(resD7.status === 200, 'D7: Scenario deleted successfully (200 OK)');

    // ========================================================================
    // SECTION E: ANALYTICS ENGINE
    // ========================================================================
    console.log('\n--- Section E: Multi-Database Analytics Engine ---');

    // E1: Project Alpha Analytics
    const resE1 = await req(`/api/projects/${P_ALPHA}/analytics`, {
      token: tokenResponder,
    });
    assert(resE1.status === 200, 'E1: Project analytics returns 200 OK');
    assert(resE1.body?.data?.summary?.totalDecisions === 3, 'E1: Total decisions count matches exact DB rows (3)');
    assert(resE1.body?.data?.summary?.approvedDecisions === 1, 'E1: Approved decisions count is 1');
    assert(resE1.body?.data?.summary?.draftDecisions === 1, 'E1: Draft decisions count is 1');
    assert(resE1.body?.data?.summary?.underReviewDecisions === 1, 'E1: Under-review decisions count is 1');
    assert(resE1.body?.data?.summary?.realizedOutcomes === 1, 'E1: Realized outcomes count is 1 (D1 has actualOutcome)');
    assert(resE1.body?.data?.summary?.evidenceCoveragePct === 33, 'E1: Evidence coverage is 33% (1 of 3 decisions has verified evidence)');
    assert(resE1.body?.data?.riskDistribution?.length === 4, 'E1: Risk distribution histogram contains 4 buckets');
    assert(resE1.body?.data?.riskDistribution[0]?.range === '0-25 (Low)', 'E1: Risk bucket 1 is 0-25 (Low)');
    assert(resE1.body?.data?.riskDistribution[1]?.range === '26-50 (Moderate)', 'E1: Risk bucket 2 is 26-50 (Moderate)');
    assert(resE1.body?.data?.riskDistribution[2]?.range === '51-75 (Elevated)', 'E1: Risk bucket 3 is 51-75 (Elevated)');
    assert(resE1.body?.data?.riskDistribution[3]?.range === '76-100 (Critical)', 'E1: Risk bucket 4 is 76-100 (Critical)');
    assert(resE1.body?.data?.evidenceMetrics?.totalDocuments === 1, 'E1: MongoDB evidence metric aggregated 1 document');
    assert(resE1.body?.data?.evidenceMetrics?.verificationStatus?.verified === 1, 'E1: MongoDB verified evidence count is 1');

    // E2: Empty project analytics (zero metrics, no division-by-zero)
    const resE2 = await req(`/api/projects/${P_EMPTY}/analytics`, {
      token: tokenSupervisor,
    });
    assert(resE2.status === 200, 'E2: Empty project analytics returns 200 OK');
    assert(resE2.body?.data?.summary?.totalDecisions === 0, 'E2: Zero decisions handled cleanly');
    assert(resE2.body?.data?.summary?.evidenceCoveragePct === 0, 'E2: Evidence coverage percentage is 0% without division-by-zero');

    // E3: Causal impact centrality
    const resE3 = await req(`/api/projects/${P_ALPHA}/analytics/causal-impact`, {
      token: tokenResponder,
    });
    assert(resE3.status === 200, 'E3: Causal impact analytics returns 200 OK');
    assert(resE3.body?.data?.foundationalDecisions !== undefined, 'E3: Contains foundational incoming centrality metrics');
    assert(resE3.body?.data?.highBlastRadiusDecisions !== undefined, 'E3: Contains outgoing blast radius centrality metrics');

    // ========================================================================
    // SECTION F: ADVANCED SEARCH, FILTERING & GROUP-BY
    // ========================================================================
    console.log('\n--- Section F: Advanced Search, Filtering & Grouping ---');

    // F1: Group-by category
    const resF1 = await req(`/api/projects/${P_ALPHA}/decisions/group-by?field=category`, {
      token: tokenResponder,
    });
    assert(resF1.status === 200, 'F1: Group-by category returns 200 OK');
    assert(resF1.body?.data?.groups?.length >= 3, 'F1: Correctly aggregated counts across categories');

    // F2: Group-by status
    const resF2 = await req(`/api/projects/${P_ALPHA}/decisions/group-by?field=status`, {
      token: tokenResponder,
    });
    assert(resF2.status === 200, 'F2: Group-by status returns 200 OK');
    assert(resF2.body?.data?.groups?.some((g: any) => g.key === 'APPROVED'), 'F2: Contains APPROVED group');

    // F3: Invalid group-by field rejected
    const resF3 = await req(`/api/projects/${P_ALPHA}/decisions/group-by?field=invalid_field`, {
      token: tokenResponder,
    });
    assert(resF3.status === 400, 'F3: Invalid group-by field rejected with 400 Bad Request');

    // F4: Faceted Search (search query + category filter)
    const resF4 = await req(
      `/api/projects/${P_ALPHA}/search?q=PostgreSQL&category=ARCHITECTURE&type=all`,
      {
        token: tokenResponder,
      }
    );
    assert(resF4.status === 200, 'F4: Faceted search returns 200 OK');
    assert(resF4.body?.data?.results?.decisions?.length === 1, 'F4: Found matching decision D1');
    assert(resF4.body?.data?.results?.decisions[0]?.code === 'ADV-101', 'F4: Matching code is ADV-101');

    // F5: Faceted Search bounded pagination
    const resF5 = await req(`/api/projects/${P_ALPHA}/search?limit=1&page=1`, {
      token: tokenResponder,
    });
    assert(resF5.status === 200, 'F5: Bounded pagination returns 200 OK');
    assert(resF5.body?.data?.results?.decisions?.length === 1, 'F5: Exactly 1 decision returned per limit');
    assert(resF5.body?.data?.pagination?.totalPages === 3, 'F5: Total pages is 3');

    // F6: Search isolation: Project Beta decisions NOT leaked in Alpha search
    const resF6 = await req(`/api/projects/${P_ALPHA}/search?q=Beta`, {
      token: tokenResponder,
    });
    assert(resF6.status === 200, 'F6: Search isolation returns 200 OK');
    assert(resF6.body?.data?.results?.decisions?.length === 0, 'F6: Project Beta decisions strictly isolated from Alpha');

    // ========================================================================
    // TEARDOWN
    // ========================================================================
    console.log('\n--- Teardown: Cleansing Advanced Verification Fixtures ---');
    await prisma.decisionRelationship.deleteMany({
      where: {
        OR: [
          { sourceDecisionId: { in: [D_ALPHA_1, D_ALPHA_2, D_ALPHA_3, D_BETA_1] } },
          { targetDecisionId: { in: [D_ALPHA_1, D_ALPHA_2, D_ALPHA_3, D_BETA_1] } },
        ],
      },
    });
    await prisma.scenario.deleteMany({
      where: { decisionId: { in: [D_ALPHA_1, D_ALPHA_2, D_ALPHA_3, D_BETA_1] } },
    });
    await prisma.decisionRevision.deleteMany({
      where: { decisionId: { in: [D_ALPHA_1, D_ALPHA_2, D_ALPHA_3, D_BETA_1] } },
    });
    await prisma.decisionEvidenceRef.deleteMany({
      where: { decisionId: { in: [D_ALPHA_1, D_ALPHA_2, D_ALPHA_3, D_BETA_1] } },
    });
    await prisma.assumption.deleteMany({
      where: { decisionId: { in: [D_ALPHA_1, D_ALPHA_2, D_ALPHA_3, D_BETA_1] } },
    });
    await prisma.decision.deleteMany({
      where: { id: { in: [D_ALPHA_1, D_ALPHA_2, D_ALPHA_3, D_BETA_1] } },
    });
    await prisma.projectMember.deleteMany({
      where: { projectId: { in: [P_ALPHA, P_BETA, P_EMPTY] } },
    });
    await prisma.project.deleteMany({
      where: { id: { in: [P_ALPHA, P_BETA, P_EMPTY] } },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [U_OWNER, U_SUPERVISOR, U_DISPATCHER, U_RESPONDER, U_OUTSIDER] } },
    });
    await EvidenceDocumentModel.deleteMany({
      project_id: { $in: [P_ALPHA, P_BETA, P_EMPTY] },
    });
    console.log('✅ PASS - Teardown complete');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }

  console.log('\n===============================================================');
  console.log(`ADVANCED FEATURES RESULTS: ${totalTests} Total | ${passedTests} Passed | ${failedTests} Failed`);
  console.log('===============================================================\n');

  return failedTests === 0;
}

if (require.main === module) {
  runAdvancedFeaturesVerificationSuite()
    .then((success) => {
      process.exit(success ? 0 : 1);
    })
    .catch((err) => {
      console.error('Fatal suite failure:', err);
      process.exit(1);
    });
}
