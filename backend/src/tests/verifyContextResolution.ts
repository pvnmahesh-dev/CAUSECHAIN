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
import express, { Request, Response } from 'express';
import prisma from '../config/database';
import { connectMongo, disconnectMongo } from '../config/mongo';
import { signAccessToken } from '../utils/jwt';
import { hashPassword } from '../utils/password';
import { UserRole } from '@prisma/client';
import {
  isValidUuid,
  validateUuid,
  isValidObjectId,
  validateObjectId,
  validateRequiredString,
  validateOptionalString,
  validateUuidParam,
  validateObjectIdParam,
  validateParams,
} from '../middleware/validateParams';
import {
  resolveDecisionProject,
  resolveEvidenceProject,
} from '../middleware/resolveResourceProject';
import { authenticate } from '../middleware/authenticate';
import { requireProjectAccess } from '../middleware/authorizeProject';
import { errorHandler } from '../middleware/errorHandler';
import { EvidenceDocumentModel } from '../models/evidenceDocument.model';
import { DecisionRepository } from '../repositories/decision.repository';
import { EvidenceDocumentRepository } from '../repositories/mongo/evidenceDocument.repository';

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

export async function runContextResolutionVerificationSuite(): Promise<boolean> {
  console.log('\n===============================================================');
  console.log('   CAUSECHAIN M7 STAGE 1: CONTEXT RESOLUTION & VALIDATION SUITE');
  console.log('===============================================================\n');

  // Verify test database isolation guard
  const currentDbUrl = process.env.DATABASE_URL || '';
  if (!currentDbUrl.includes('causechain_test')) {
    throw new Error(
      `ISOLATION ABORT: Test suite must run against 'causechain_test'. Got: ${currentDbUrl}`
    );
  }

  // Connect to MongoDB
  await connectMongo();

  // ---------------------------------------------------------------------------
  // PART 1: Format Validation Helpers Unit Verification
  // ---------------------------------------------------------------------------
  console.log('--- Part 1: Parameter Validation Helpers (Unit Tests) ---');

  // 1a. UUID Validation
  const validUuid = '31dece34-87dc-4185-9d82-3b14ae158e1e';
  const uppercaseUuid = '31DECE34-87DC-4185-9D82-3B14AE158E1E';
  assert(isValidUuid(validUuid), 'Valid UUID returns true');
  assert(isValidUuid(uppercaseUuid), 'Uppercase UUID returns true');
  assert(!isValidUuid('not-a-uuid'), 'Non-UUID string returns false');
  assert(!isValidUuid('31dece34-87dc-4185-9d82-3b14ae158e1g'), 'UUID with invalid hex digit returns false');
  assert(!isValidUuid(` ${validUuid} `), 'UUID with leading/trailing whitespace returns false (strict)');
  assert(!isValidUuid('31dece34-87dc-4185-9d82'), 'Truncated UUID returns false');
  assert(!isValidUuid(12345), 'Non-string number returns false');
  assert(!isValidUuid(null), 'Null returns false');
  assert(!isValidUuid(undefined), 'Undefined returns false');

  assert(validateUuid(validUuid) === validUuid, 'validateUuid returns exact valid UUID');
  let uuidThrew = false;
  try {
    validateUuid('malformed');
  } catch (err: any) {
    uuidThrew = true;
    assert(err.code === 'MALFORMED_UUID' && err.statusCode === 400, 'validateUuid throws MalformedUuidError (400)');
  }
  assert(uuidThrew, 'validateUuid threw on malformed input');

  // 1b. MongoDB ObjectId Validation
  const validObjectId = '507f1f77bcf86cd799439011';
  const uppercaseObjectId = '507F1F77BCF86CD799439011';
  assert(isValidObjectId(validObjectId), 'Valid ObjectId returns true');
  assert(isValidObjectId(uppercaseObjectId), 'Uppercase ObjectId returns true');
  assert(!isValidObjectId('not-an-object-id'), 'Non-ObjectId string returns false');
  assert(!isValidObjectId('507f1f77bcf86cd79943901z'), 'ObjectId with invalid hex char returns false');
  assert(!isValidObjectId('507f1f77bcf86cd79943901'), '23-character ObjectId returns false');
  assert(!isValidObjectId('507f1f77bcf86cd7994390112'), '25-character ObjectId returns false');
  assert(!isValidObjectId(` ${validObjectId} `), 'ObjectId with whitespace returns false (strict)');
  assert(!isValidObjectId(null), 'Null returns false for ObjectId');

  assert(validateObjectId(validObjectId) === validObjectId, 'validateObjectId returns exact valid ObjectId');
  let objIdThrew = false;
  try {
    validateObjectId('bad-id');
  } catch (err: any) {
    objIdThrew = true;
    assert(err.code === 'MALFORMED_OBJECT_ID' && err.statusCode === 400, 'validateObjectId throws MalformedObjectIdError (400)');
  }
  assert(objIdThrew, 'validateObjectId threw on malformed input');

  // 1c. String Validation Helpers
  assert(validateRequiredString('hello', 'test') === 'hello', 'validateRequiredString accepts valid string');
  assert(validateRequiredString('  spaced  ', 'test') === 'spaced', 'validateRequiredString trims by default');
  let emptyStrThrew = false;
  try {
    validateRequiredString('   ', 'emptyTest');
  } catch (err: any) {
    emptyStrThrew = true;
    assert(err.code === 'MISSING_PARAMETER', 'validateRequiredString rejects whitespace-only string');
  }
  assert(emptyStrThrew, 'validateRequiredString threw on empty string');

  assert(validateOptionalString(undefined, 'opt') === undefined, 'validateOptionalString handles undefined');
  assert(validateOptionalString('', 'opt') === undefined, 'validateOptionalString handles empty string');
  assert(validateOptionalString('content', 'opt') === 'content', 'validateOptionalString returns valid content');

  // ---------------------------------------------------------------------------
  // PART 2: Database Query Elimination on Malformed IDs
  // ---------------------------------------------------------------------------
  console.log('\n--- Part 2: Database Query Elimination on Malformed IDs ---');

  let decisionQueriesExecuted = 0;
  const mockDecisionRepo = {
    async findById(_id: string) {
      decisionQueriesExecuted++;
      return null;
    },
  } as unknown as DecisionRepository;

  let evidenceQueriesExecuted = 0;
  const mockEvidenceRepo = {
    async findById(_id: string) {
      evidenceQueriesExecuted++;
      return null;
    },
  } as unknown as EvidenceDocumentRepository;

  // Set up mock test app
  const mockApp = express();
  mockApp.use(express.json());
  // Pre-populate dummy user to test resolution format guard
  mockApp.use((req, _res, next) => {
    req.user = { id: '00000000-0000-0000-0000-000000000001', email: 'test@causechain.network', name: 'Tester', globalRole: 'ARCHITECT' as any };
    next();
  });

  mockApp.get(
    '/mock/decisions/:id',
    resolveDecisionProject({ decisionRepository: mockDecisionRepo }),
    (_req, res) => res.json({ ok: true })
  );
  mockApp.get(
    '/mock/evidence/:id',
    resolveEvidenceProject({ evidenceRepository: mockEvidenceRepo }),
    (_req, res) => res.json({ ok: true })
  );
  mockApp.use(errorHandler);

  let mockServer: http.Server | null = null;
  let mockBaseUrl = '';

  await new Promise<void>((resolve) => {
    const s = mockApp.listen(0, '127.0.0.1', () => {
      mockServer = s;
      const addr = s.address() as AddressInfo;
      mockBaseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });

  try {
    const resMalformedDecision = await fetch(`${mockBaseUrl}/mock/decisions/not-a-valid-uuid`);
    const bodyMalformedDecision = await resMalformedDecision.json();
    assert(resMalformedDecision.status === 400, 'Malformed decision UUID rejected with 400');
    assert(bodyMalformedDecision.code === 'MALFORMED_UUID', 'Malformed decision UUID returns MALFORMED_UUID code');
    assert(decisionQueriesExecuted === 0, 'Zero database queries executed for malformed decision UUID');

    const resMalformedEvidence = await fetch(`${mockBaseUrl}/mock/evidence/not-a-valid-object-id`);
    const bodyMalformedEvidence = await resMalformedEvidence.json();
    assert(resMalformedEvidence.status === 400, 'Malformed evidence ObjectId rejected with 400');
    assert(bodyMalformedEvidence.code === 'MALFORMED_OBJECT_ID', 'Malformed evidence ObjectId returns MALFORMED_OBJECT_ID code');
    assert(evidenceQueriesExecuted === 0, 'Zero database queries executed for malformed evidence ObjectId');
  } finally {
    if (mockServer) {
      await new Promise<void>((r) => (mockServer as http.Server).close(() => r()));
    }
  }

  // ---------------------------------------------------------------------------
  // PART 3: End-to-End Integration Verification Against Real causechain_test DB
  // ---------------------------------------------------------------------------
  console.log('\n--- Part 3: End-to-End Database Integration & Authorization ---');

  const timestamp = Date.now();
  const dummyPasswordHash = await hashPassword('CorrectHorseBatteryStaple123!');

  // Track created entities for clean teardown
  const createdUserIds: string[] = [];
  const createdProjectIds: string[] = [];
  const createdDecisionIds: string[] = [];
  const createdEvidenceIds: string[] = [];

  // Setup Test Express Server with Real Middleware Pipeline
  const testApp = express();
  testApp.use(express.json());

  // Test routes for parameter validation
  testApp.get('/test/validate-uuid/:id', validateUuidParam('id'), (req: Request, res: Response) => {
    res.json({ status: 'success', id: req.params.id });
  });

  testApp.get('/test/validate-objectid/:id', validateObjectIdParam('id'), (req: Request, res: Response) => {
    res.json({ status: 'success', id: req.params.id });
  });

  testApp.get(
    '/test/validate-composite/:decisionId/:mongoEvidenceId',
    validateParams({ uuids: ['decisionId'], objectIds: ['mongoEvidenceId'] }),
    (req: Request, res: Response) => {
      res.json({ status: 'success', decisionId: req.params.decisionId, mongoEvidenceId: req.params.mongoEvidenceId });
    }
  );

  // 1. Direct Decision Route
  testApp.get(
    '/test/decisions/:id',
    authenticate,
    resolveDecisionProject(),
    requireProjectAccess(),
    (req: Request, res: Response) => {
      res.json({
        status: 'success',
        resolvedDecisionId: req.resolvedDecision?.id,
        projectId: req.project?.id,
        memberRole: req.project?.memberRole,
        isOwner: req.project?.isOwner,
      });
    }
  );

  testApp.post(
    '/test/decisions/:id',
    authenticate,
    resolveDecisionProject(),
    requireProjectAccess(),
    (req: Request, res: Response) => {
      res.json({
        status: 'success',
        resolvedDecisionId: req.resolvedDecision?.id,
        projectId: req.project?.id,
      });
    }
  );

  // 2. Direct Decision Route with Payload & Query Echo (to test non-mutating preservation)
  testApp.post(
    '/test/decisions/:id/echo',
    authenticate,
    resolveDecisionProject(),
    requireProjectAccess(),
    (req: Request, res: Response) => {
      res.json({
        status: 'success',
        resolvedDecisionId: req.resolvedDecision?.id,
        projectId: req.project?.id,
        receivedBody: req.body,
        receivedQuery: req.query,
      });
    }
  );

  // 3. Direct Decision Route with Anti-Enumeration
  testApp.get(
    '/test/decisions-anti-enum/:id',
    authenticate,
    resolveDecisionProject(),
    requireProjectAccess({ antiEnumeration: true }),
    (req: Request, res: Response) => {
      res.json({ status: 'success', projectId: req.project?.id });
    }
  );

  // 4. Project-Scoped Decision Route
  testApp.get(
    '/test/projects/:projectId/decisions/:id',
    authenticate,
    resolveDecisionProject(),
    requireProjectAccess(),
    (req: Request, res: Response) => {
      res.json({
        status: 'success',
        resolvedDecisionId: req.resolvedDecision?.id,
        projectId: req.project?.id,
      });
    }
  );

  testApp.post(
    '/test/projects/:projectId/decisions/:id',
    authenticate,
    resolveDecisionProject(),
    requireProjectAccess(),
    (req: Request, res: Response) => {
      res.json({
        status: 'success',
        resolvedDecisionId: req.resolvedDecision?.id,
        projectId: req.project?.id,
      });
    }
  );

  // 5. Project-Scoped Decision Route with Anti-Enumeration
  testApp.get(
    '/test/projects/:projectId/decisions-anti-enum/:id',
    authenticate,
    resolveDecisionProject({ antiEnumeration: true }),
    requireProjectAccess({ antiEnumeration: true }),
    (req: Request, res: Response) => {
      res.json({
        status: 'success',
        projectId: req.project?.id,
      });
    }
  );

  // 6. Direct Evidence Route
  testApp.get(
    '/test/evidence/:id',
    authenticate,
    resolveEvidenceProject(),
    requireProjectAccess(),
    (req: Request, res: Response) => {
      res.json({
        status: 'success',
        resolvedEvidenceId: req.resolvedEvidence?._id.toString(),
        projectId: req.project?.id,
        memberRole: req.project?.memberRole,
        isOwner: req.project?.isOwner,
      });
    }
  );

  testApp.post(
    '/test/evidence/:id',
    authenticate,
    resolveEvidenceProject(),
    requireProjectAccess(),
    (req: Request, res: Response) => {
      res.json({
        status: 'success',
        resolvedEvidenceId: req.resolvedEvidence?._id.toString(),
        projectId: req.project?.id,
      });
    }
  );

  // 7. Direct Evidence Route with Payload & Query Echo
  testApp.post(
    '/test/evidence/:id/echo',
    authenticate,
    resolveEvidenceProject(),
    requireProjectAccess(),
    (req: Request, res: Response) => {
      res.json({
        status: 'success',
        resolvedEvidenceId: req.resolvedEvidence?._id.toString(),
        projectId: req.project?.id,
        receivedBody: req.body,
        receivedQuery: req.query,
      });
    }
  );

  // 8. Project-Scoped Evidence Route
  testApp.get(
    '/test/projects/:projectId/evidence/:id',
    authenticate,
    resolveEvidenceProject(),
    requireProjectAccess(),
    (req: Request, res: Response) => {
      res.json({
        status: 'success',
        resolvedEvidenceId: req.resolvedEvidence?._id.toString(),
        projectId: req.project?.id,
      });
    }
  );

  testApp.post(
    '/test/projects/:projectId/evidence/:id',
    authenticate,
    resolveEvidenceProject(),
    requireProjectAccess(),
    (req: Request, res: Response) => {
      res.json({
        status: 'success',
        resolvedEvidenceId: req.resolvedEvidence?._id.toString(),
        projectId: req.project?.id,
      });
    }
  );

  // 9. Project-Scoped Evidence Route with Anti-Enumeration
  testApp.get(
    '/test/projects/:projectId/evidence-anti-enum/:id',
    authenticate,
    resolveEvidenceProject({ antiEnumeration: true }),
    requireProjectAccess({ antiEnumeration: true }),
    (req: Request, res: Response) => {
      res.json({
        status: 'success',
        projectId: req.project?.id,
      });
    }
  );

  testApp.use(errorHandler);

  let realServer: http.Server | null = null;
  let baseUrl = '';

  await new Promise<void>((resolve) => {
    const s = testApp.listen(0, '127.0.0.1', () => {
      realServer = s;
      const addr = s.address() as AddressInfo;
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });

  try {
    // -------------------------------------------------------------------------
    // Setup Test Data in PostgreSQL and MongoDB
    // -------------------------------------------------------------------------
    // 1. Users
    const aliceOwner = await prisma.user.create({
      data: {
        email: `alice.owner.${timestamp}@causechain.network`,
        name: 'Alice Project Owner',
        role: UserRole.ARCHITECT,
        isActive: true,
        passwordHash: dummyPasswordHash,
      },
    });
    createdUserIds.push(aliceOwner.id);

    const bobMember = await prisma.user.create({
      data: {
        email: `bob.member.${timestamp}@causechain.network`,
        name: 'Bob Supervisor',
        role: UserRole.ARCHITECT,
        isActive: true,
        passwordHash: dummyPasswordHash,
      },
    });
    createdUserIds.push(bobMember.id);

    const malloryOutsider = await prisma.user.create({
      data: {
        email: `mallory.outsider.${timestamp}@causechain.network`,
        name: 'Mallory Non-Member',
        role: UserRole.ARCHITECT,
        isActive: true,
        passwordHash: dummyPasswordHash,
      },
    });
    createdUserIds.push(malloryOutsider.id);

    // 2. Project Alpha (Owned by Alice, Bob is Supervisor)
    const projectAlpha = await prisma.project.create({
      data: {
        name: 'Project Alpha M7 Test',
        slug: `alpha-m7-${timestamp}`,
        description: 'Test project for context resolution',
        category: 'GOVERNANCE',
        ownerId: aliceOwner.id,
      },
    });
    createdProjectIds.push(projectAlpha.id);

    await prisma.projectMember.createMany({
      data: [
        { projectId: projectAlpha.id, userId: aliceOwner.id, roleTitle: 'Supervisor' },
        { projectId: projectAlpha.id, userId: bobMember.id, roleTitle: 'Supervisor' },
      ],
    });

    // 3. Project Beta (Owned by Mallory, strictly isolated from Project Alpha)
    const projectBeta = await prisma.project.create({
      data: {
        name: 'Project Beta Isolation Test',
        slug: `beta-m7-${timestamp}`,
        description: 'Separate project for cross-project tests',
        category: 'FINANCIAL',
        ownerId: malloryOutsider.id,
      },
    });
    createdProjectIds.push(projectBeta.id);

    await prisma.projectMember.create({
      data: {
        projectId: projectBeta.id,
        userId: malloryOutsider.id,
        roleTitle: 'Supervisor',
      },
    });

    // 4. Decision in Project Alpha (Authored by Bob)
    const decisionAlpha = await prisma.decision.create({
      data: {
        code: `DEC-M7-${timestamp.toString().slice(-4)}`,
        title: 'Kafka vs RabbitMQ for Event Spine',
        description: 'Architectural decision regarding messaging infrastructure.',
        category: 'ARCHITECTURE',
        status: 'DRAFT',
        priority: 'HIGH',
        riskScore: 35,
        reasoning: 'Decoupled event streams with persistent replay log.',
        expectedOutcome: 'Sub-millisecond pub-sub with at-least-once semantics.',
        projectId: projectAlpha.id,
        authorId: bobMember.id,
      },
    });
    createdDecisionIds.push(decisionAlpha.id);

    // 5. Evidence Document in Project Alpha (Stored in MongoDB)
    const evidenceDocAlpha = await EvidenceDocumentModel.create({
      title: 'Kafka Benchmark Report',
      file_name: 'kafka_benchmark.pdf',
      file_size_bytes: 1048576,
      mime_type: 'application/pdf',
      storage_path: `storage/evidence/${projectAlpha.id}/bench.pdf`,
      checksum_sha256: `a${timestamp.toString().padStart(63, '0').slice(-63)}`,
      type: 'benchmark',
      verification_status: 'verified',
      ingestion_status: 'active',
      confidence_score: 98,
      summary: 'Kafka cluster achieved 1.2M msg/sec with p99 latency of 4ms.',
      linked_decisions: [decisionAlpha.id],
      project_id: projectAlpha.id,
      uploaded_by: {
        user_id: bobMember.id,
        name: bobMember.name,
        email: bobMember.email,
      },
    });
    createdEvidenceIds.push(evidenceDocAlpha._id.toString());

    // 6. Access Tokens
    const aliceToken = signAccessToken({
      sub: aliceOwner.id,
      email: aliceOwner.email,
      name: aliceOwner.name,
      globalRole: aliceOwner.role,
    });
    const bobToken = signAccessToken({
      sub: bobMember.id,
      email: bobMember.email,
      name: bobMember.name,
      globalRole: bobMember.role,
    });
    const malloryToken = signAccessToken({
      sub: malloryOutsider.id,
      email: malloryOutsider.email,
      name: malloryOutsider.name,
      globalRole: malloryOutsider.role,
    });

    // -------------------------------------------------------------------------
    // Scenario 1: Parameter Validation Middleware (validateUuidParam & validateObjectIdParam)
    // -------------------------------------------------------------------------
    console.log('\n--- Scenario 1: Parameter Validation Middleware ---');

    const resValidUuidRoute = await fetch(`${baseUrl}/test/validate-uuid/${validUuid}`);
    assert(resValidUuidRoute.status === 200, 'validateUuidParam passes for valid UUID (200 OK)');

    const resInvalidUuidRoute = await fetch(`${baseUrl}/test/validate-uuid/not-a-uuid`);
    const bodyInvalidUuid = await resInvalidUuidRoute.json();
    assert(resInvalidUuidRoute.status === 400, 'validateUuidParam rejects invalid UUID (400 Bad Request)');
    assert(bodyInvalidUuid.code === 'MALFORMED_UUID', 'validateUuidParam returns MALFORMED_UUID code');

    const resValidObjectIdRoute = await fetch(`${baseUrl}/test/validate-objectid/${validObjectId}`);
    assert(resValidObjectIdRoute.status === 200, 'validateObjectIdParam passes for valid ObjectId (200 OK)');

    const resInvalidObjectIdRoute = await fetch(`${baseUrl}/test/validate-objectid/not-an-objectid`);
    const bodyInvalidObjectId = await resInvalidObjectIdRoute.json();
    assert(resInvalidObjectIdRoute.status === 400, 'validateObjectIdParam rejects invalid ObjectId (400 Bad Request)');
    assert(bodyInvalidObjectId.code === 'MALFORMED_OBJECT_ID', 'validateObjectIdParam returns MALFORMED_OBJECT_ID code');

    // Composite params validation
    const resCompositeValid = await fetch(`${baseUrl}/test/validate-composite/${validUuid}/${validObjectId}`);
    assert(resCompositeValid.status === 200, 'validateParams passes when all UUIDs and ObjectIds are valid');

    const resCompositeInvalid = await fetch(`${baseUrl}/test/validate-composite/${validUuid}/bad-object-id`);
    assert(resCompositeInvalid.status === 400, 'validateParams rejects when any ObjectId is invalid');

    // -------------------------------------------------------------------------
    // Scenario 2: Unauthenticated Caller Rejection Before Resource Lookup
    // -------------------------------------------------------------------------
    console.log('\n--- Scenario 2: Unauthenticated Caller Rejection ---');

    const resUnauthDecision = await fetch(`${baseUrl}/test/decisions/${decisionAlpha.id}`);
    const bodyUnauthDecision = await resUnauthDecision.json();
    assert(resUnauthDecision.status === 401, 'Unauthenticated call to decision resolver returns 401');
    assert(bodyUnauthDecision.code === 'AUTHENTICATION_REQUIRED', 'Unauthenticated call returns AUTHENTICATION_REQUIRED code');
    assert(
      Boolean(resUnauthDecision.headers.get('www-authenticate')?.includes('Bearer realm="causechain"')),
      'RFC 6750 WWW-Authenticate header returned to unauthenticated caller'
    );

    const resUnauthEvidence = await fetch(`${baseUrl}/test/evidence/${evidenceDocAlpha._id}`);
    assert(resUnauthEvidence.status === 401, 'Unauthenticated call to evidence resolver returns 401');

    // -------------------------------------------------------------------------
    // Scenario 3: Nonexistent Resource Handling (404)
    // -------------------------------------------------------------------------
    console.log('\n--- Scenario 3: Nonexistent Resource Handling (404) ---');

    const nonExistentUuid = '00000000-0000-0000-0000-000000000000';
    const resMissingDecision = await fetch(`${baseUrl}/test/decisions/${nonExistentUuid}`, {
      headers: { Authorization: `Bearer ${bobToken}` },
    });
    const bodyMissingDecision = await resMissingDecision.json();
    assert(resMissingDecision.status === 404, 'Nonexistent decision returns 404 Not Found');
    assert(bodyMissingDecision.code === 'DECISION_NOT_FOUND', 'Nonexistent decision returns DECISION_NOT_FOUND code');

    const nonExistentObjectId = '000000000000000000000000';
    const resMissingEvidence = await fetch(`${baseUrl}/test/evidence/${nonExistentObjectId}`, {
      headers: { Authorization: `Bearer ${bobToken}` },
    });
    const bodyMissingEvidence = await resMissingEvidence.json();
    assert(resMissingEvidence.status === 404, 'Nonexistent evidence returns 404 Not Found');
    assert(bodyMissingEvidence.code === 'EVIDENCE_NOT_FOUND', 'Nonexistent evidence returns EVIDENCE_NOT_FOUND code');

    // -------------------------------------------------------------------------
    // Scenario 4: Successful Direct Decision Resolution & Downstream Authorization
    // -------------------------------------------------------------------------
    console.log('\n--- Scenario 4: Successful Direct Decision Resolution ---');

    // Bob (Supervisor of Alpha) accesses Decision Alpha directly
    const resBobDecision = await fetch(`${baseUrl}/test/decisions/${decisionAlpha.id}`, {
      headers: { Authorization: `Bearer ${bobToken}` },
    });
    const bodyBobDecision = await resBobDecision.json();
    assert(resBobDecision.status === 200, 'Project member receives 200 OK accessing decision');
    assert(bodyBobDecision.resolvedDecisionId === decisionAlpha.id, 'Resolved decision attached to request');
    assert(bodyBobDecision.projectId === projectAlpha.id, 'Parent projectId resolved correctly from PostgreSQL');
    assert(bodyBobDecision.memberRole === 'Supervisor', 'Project memberRole attached via requireProjectAccess()');
    assert(bodyBobDecision.isOwner === false, 'Non-owner member correctly identified as isOwner: false');

    // Alice (Owner of Alpha) accesses Decision Alpha directly
    const resAliceDecision = await fetch(`${baseUrl}/test/decisions/${decisionAlpha.id}`, {
      headers: { Authorization: `Bearer ${aliceToken}` },
    });
    const bodyAliceDecision = await resAliceDecision.json();
    assert(resAliceDecision.status === 200, 'Project owner receives 200 OK accessing decision');
    assert(bodyAliceDecision.isOwner === true, 'Project owner correctly identified as isOwner: true');

    // -------------------------------------------------------------------------
    // Scenario 5: Successful Direct Evidence Resolution & Downstream Authorization
    // -------------------------------------------------------------------------
    console.log('\n--- Scenario 5: Successful Direct Evidence Resolution ---');

    const resBobEvidence = await fetch(`${baseUrl}/test/evidence/${evidenceDocAlpha._id}`, {
      headers: { Authorization: `Bearer ${bobToken}` },
    });
    const bodyBobEvidence = await resBobEvidence.json();
    assert(resBobEvidence.status === 200, 'Project member receives 200 OK accessing evidence');
    assert(bodyBobEvidence.resolvedEvidenceId === evidenceDocAlpha._id.toString(), 'Resolved evidence attached to request');
    assert(bodyBobEvidence.projectId === projectAlpha.id, 'Parent projectId resolved correctly from MongoDB (doc.project_id)');

    // -------------------------------------------------------------------------
    // Scenario 6: Non-Mutating Request Behavior (Body & Query Preservation)
    // -------------------------------------------------------------------------
    console.log('\n--- Scenario 6: Non-Mutating Request Behavior ---');

    // 6a. Decision Route: Verify that query params and body fields remain untouched
    const testDecisionPayload = {
      comment: 'Architectural evaluation feedback',
      riskScoreAdjustment: 5,
      arbitraryData: { flag: true, tags: ['core', 'infra'] },
    };
    const resDecisionEcho = await fetch(
      `${baseUrl}/test/decisions/${decisionAlpha.id}/echo?view=detailed&filter=active&pageSize=25`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${bobToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(testDecisionPayload),
      }
    );
    const bodyDecisionEcho = await resDecisionEcho.json();
    assert(resDecisionEcho.status === 200, 'Decision echo endpoint returns 200 OK');
    assert(
      bodyDecisionEcho.receivedBody.comment === testDecisionPayload.comment &&
      bodyDecisionEcho.receivedBody.riskScoreAdjustment === 5 &&
      bodyDecisionEcho.receivedBody.arbitraryData.flag === true,
      'Legitimate unrelated body fields remain unchanged'
    );
    assert(
      bodyDecisionEcho.receivedQuery.view === 'detailed' &&
      bodyDecisionEcho.receivedQuery.filter === 'active' &&
      bodyDecisionEcho.receivedQuery.pageSize === '25',
      'Legitimate unrelated query parameters remain unchanged'
    );

    // 6b. Evidence Route: Verify that query params and body fields remain untouched
    const testEvidencePayload = {
      notes: 'Verified against benchmark hardware',
      auditTag: 'AUDIT-2026-Q4',
    };
    const resEvidenceEcho = await fetch(
      `${baseUrl}/test/evidence/${evidenceDocAlpha._id}/echo?format=raw&download=true`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${bobToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(testEvidencePayload),
      }
    );
    const bodyEvidenceEcho = await resEvidenceEcho.json();
    assert(resEvidenceEcho.status === 200, 'Evidence echo endpoint returns 200 OK');
    assert(
      bodyEvidenceEcho.receivedBody.notes === testEvidencePayload.notes &&
      bodyEvidenceEcho.receivedBody.auditTag === 'AUDIT-2026-Q4',
      'Evidence body fields remain unchanged'
    );
    assert(
      bodyEvidenceEcho.receivedQuery.format === 'raw' &&
      bodyEvidenceEcho.receivedQuery.download === 'true',
      'Evidence query parameters remain unchanged'
    );

    // -------------------------------------------------------------------------
    // Scenario 7: Direct Entity Resolution with Spoofed Query & Body Project IDs
    // -------------------------------------------------------------------------
    console.log('\n--- Scenario 7: Direct Entity Resolution with Spoofed Project IDs ---');

    // 7a. Mallory sends a spoofed query parameter `?projectId=<projectBeta.id>` to access Decision Alpha.
    // Decision Alpha belongs to Project Alpha (where Mallory is NOT a member).
    // The resolver derives projectId = projectAlpha.id (from DB), ignoring Mallory's query.
    // requireProjectAccess rejects Mallory with 403 FORBIDDEN_NOT_MEMBER.
    const resMallorySpoofQuery = await fetch(
      `${baseUrl}/test/decisions/${decisionAlpha.id}?projectId=${projectBeta.id}`,
      {
        method: 'GET',
        headers: { Authorization: `Bearer ${malloryToken}` },
      }
    );
    const bodyMallorySpoofQuery = await resMallorySpoofQuery.json();
    assert(resMallorySpoofQuery.status === 403, 'Direct decision resolution with spoofed query projectId rejected (403)');
    assert(bodyMallorySpoofQuery.code === 'FORBIDDEN_NOT_MEMBER', 'Direct decision resolution returns FORBIDDEN_NOT_MEMBER code');

    // 7b. Mallory sends a spoofed body `{ projectId: projectBeta.id }` to access Decision Alpha.
    const resMallorySpoofBody = await fetch(
      `${baseUrl}/test/decisions/${decisionAlpha.id}`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${malloryToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ projectId: projectBeta.id }),
      }
    );
    const bodyMallorySpoofBody = await resMallorySpoofBody.json();
    assert(resMallorySpoofBody.status === 403, 'Direct decision resolution with spoofed body projectId rejected (403)');
    assert(bodyMallorySpoofBody.code === 'FORBIDDEN_NOT_MEMBER', 'Direct decision resolution returns FORBIDDEN_NOT_MEMBER code');

    // 7c. Direct evidence resolution with spoofed query
    const resMalloryEvidenceSpoofQuery = await fetch(
      `${baseUrl}/test/evidence/${evidenceDocAlpha._id}?projectId=${projectBeta.id}`,
      {
        method: 'GET',
        headers: { Authorization: `Bearer ${malloryToken}` },
      }
    );
    assert(resMalloryEvidenceSpoofQuery.status === 403, 'Direct evidence resolution with spoofed query projectId rejected (403)');

    // 7d. Direct evidence resolution with spoofed body
    const resMalloryEvidenceSpoofBody = await fetch(
      `${baseUrl}/test/evidence/${evidenceDocAlpha._id}`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${malloryToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ projectId: projectBeta.id }),
      }
    );
    assert(resMalloryEvidenceSpoofBody.status === 403, 'Direct evidence resolution with spoofed body projectId rejected (403)');

    // -------------------------------------------------------------------------
    // Scenario 8: Project-Scoped Decision Route Consistency
    // -------------------------------------------------------------------------
    console.log('\n--- Scenario 8: Project-Scoped Decision Route Consistency ---');

    // 8a. Matching project ID succeeds: Route has projectAlpha.id, Decision belongs to projectAlpha.id
    const resScopedDecisionMatch = await fetch(
      `${baseUrl}/test/projects/${projectAlpha.id}/decisions/${decisionAlpha.id}`,
      {
        headers: { Authorization: `Bearer ${bobToken}` },
      }
    );
    const bodyScopedDecisionMatch = await resScopedDecisionMatch.json();
    assert(resScopedDecisionMatch.status === 200, 'Project-scoped decision route with matching project ID succeeds (200 OK)');
    assert(bodyScopedDecisionMatch.projectId === projectAlpha.id, 'Matching project ID correctly verified');
    assert(bodyScopedDecisionMatch.resolvedDecisionId === decisionAlpha.id, 'Decision successfully attached to request');

    // 8b. Mismatched project ID is rejected: Route has projectBeta.id, but Decision belongs to projectAlpha.id
    // Even if Bob or Alice calls it, the resource does not belong to Project Beta.
    const resScopedDecisionMismatch = await fetch(
      `${baseUrl}/test/projects/${projectBeta.id}/decisions/${decisionAlpha.id}`,
      {
        headers: { Authorization: `Bearer ${aliceToken}` },
      }
    );
    const bodyScopedDecisionMismatch = await resScopedDecisionMismatch.json();
    assert(resScopedDecisionMismatch.status === 403, 'Project-scoped decision route with mismatched project ID is rejected (403)');
    assert(
      bodyScopedDecisionMismatch.code === 'FORBIDDEN_NOT_MEMBER',
      'Mismatched project ID returns FORBIDDEN_NOT_MEMBER code'
    );

    // -------------------------------------------------------------------------
    // Scenario 9: Project-Scoped Evidence Route Consistency
    // -------------------------------------------------------------------------
    console.log('\n--- Scenario 9: Project-Scoped Evidence Route Consistency ---');

    // 9a. Matching project ID succeeds: Route has projectAlpha.id, Evidence belongs to projectAlpha.id
    const resScopedEvidenceMatch = await fetch(
      `${baseUrl}/test/projects/${projectAlpha.id}/evidence/${evidenceDocAlpha._id}`,
      {
        headers: { Authorization: `Bearer ${bobToken}` },
      }
    );
    const bodyScopedEvidenceMatch = await resScopedEvidenceMatch.json();
    assert(resScopedEvidenceMatch.status === 200, 'Project-scoped evidence route with matching project ID succeeds (200 OK)');
    assert(bodyScopedEvidenceMatch.projectId === projectAlpha.id, 'Matching evidence project ID correctly verified');
    assert(bodyScopedEvidenceMatch.resolvedEvidenceId === evidenceDocAlpha._id.toString(), 'Evidence successfully attached to request');

    // 9b. Mismatched project ID is rejected: Route has projectBeta.id, but Evidence belongs to projectAlpha.id
    const resScopedEvidenceMismatch = await fetch(
      `${baseUrl}/test/projects/${projectBeta.id}/evidence/${evidenceDocAlpha._id}`,
      {
        headers: { Authorization: `Bearer ${aliceToken}` },
      }
    );
    const bodyScopedEvidenceMismatch = await resScopedEvidenceMismatch.json();
    assert(resScopedEvidenceMismatch.status === 403, 'Project-scoped evidence route with mismatched project ID is rejected (403)');
    assert(
      bodyScopedEvidenceMismatch.code === 'FORBIDDEN_NOT_MEMBER',
      'Mismatched evidence project ID returns FORBIDDEN_NOT_MEMBER code'
    );

    // -------------------------------------------------------------------------
    // Scenario 10: Client-Supplied Values Cannot Make a Mismatched Route Valid
    // -------------------------------------------------------------------------
    console.log('\n--- Scenario 10: Client Values Cannot Override Mismatched Route ---');

    // Route is scoped to Project Beta, but Decision is in Project Alpha.
    // Client supplies query `?projectId=<projectAlpha.id>` and body `{ projectId: projectAlpha.id }`.
    // The route project ID (projectBeta.id) MUST NOT be overridden by client query or body values.
    const resAttemptOverrideDecision = await fetch(
      `${baseUrl}/test/projects/${projectBeta.id}/decisions/${decisionAlpha.id}?projectId=${projectAlpha.id}`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${aliceToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ projectId: projectAlpha.id }),
      }
    );
    assert(
      resAttemptOverrideDecision.status === 403,
      'Mismatched decision project cannot be made valid by client query/body values (403)'
    );

    // Same for evidence: client supplies matching project in query and body on mismatched route
    const resAttemptOverrideEvidence = await fetch(
      `${baseUrl}/test/projects/${projectBeta.id}/evidence/${evidenceDocAlpha._id}?projectId=${projectAlpha.id}`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${aliceToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ projectId: projectAlpha.id }),
      }
    );
    assert(
      resAttemptOverrideEvidence.status === 403,
      'Mismatched evidence project cannot be made valid by client query/body values (403)'
    );

    // -------------------------------------------------------------------------
    // Scenario 11: Anti-Enumeration Behavior Preservation
    // -------------------------------------------------------------------------
    console.log('\n--- Scenario 11: Anti-Enumeration Behavior Preservation ---');

    // 11a. Direct route: Non-member requests decision with antiEnumeration: true -> 404
    const resMalloryAntiEnum = await fetch(
      `${baseUrl}/test/decisions-anti-enum/${decisionAlpha.id}`,
      {
        headers: { Authorization: `Bearer ${malloryToken}` },
      }
    );
    const bodyMalloryAntiEnum = await resMalloryAntiEnum.json();
    assert(resMalloryAntiEnum.status === 404, 'Direct decision anti-enumeration returns 404 instead of 403 to non-member');
    assert(bodyMalloryAntiEnum.code === 'PROJECT_NOT_FOUND', 'Direct decision anti-enumeration returns PROJECT_NOT_FOUND code');

    // 11b. Project-scoped route: Mismatched project with antiEnumeration: true -> 404
    const resScopedAntiEnumMismatch = await fetch(
      `${baseUrl}/test/projects/${projectBeta.id}/decisions-anti-enum/${decisionAlpha.id}`,
      {
        headers: { Authorization: `Bearer ${malloryToken}` },
      }
    );
    const bodyScopedAntiEnumMismatch = await resScopedAntiEnumMismatch.json();
    assert(resScopedAntiEnumMismatch.status === 404, 'Project-scoped decision anti-enumeration returns 404 on project mismatch');
    assert(bodyScopedAntiEnumMismatch.code === 'PROJECT_NOT_FOUND', 'Project-scoped decision returns PROJECT_NOT_FOUND code');

    // 11c. Project-scoped evidence route with antiEnumeration: true on project mismatch -> 404
    const resScopedEvidenceAntiEnumMismatch = await fetch(
      `${baseUrl}/test/projects/${projectBeta.id}/evidence-anti-enum/${evidenceDocAlpha._id}`,
      {
        headers: { Authorization: `Bearer ${malloryToken}` },
      }
    );
    const bodyScopedEvidenceAntiEnumMismatch = await resScopedEvidenceAntiEnumMismatch.json();
    assert(resScopedEvidenceAntiEnumMismatch.status === 404, 'Project-scoped evidence anti-enumeration returns 404 on project mismatch');
    assert(bodyScopedEvidenceAntiEnumMismatch.code === 'PROJECT_NOT_FOUND', 'Project-scoped evidence returns PROJECT_NOT_FOUND code');

    // 11d. Malformed route projectId fails fast with 400
    const resMalformedRouteProjectId = await fetch(
      `${baseUrl}/test/projects/not-a-valid-uuid/decisions/${decisionAlpha.id}`,
      {
        headers: { Authorization: `Bearer ${aliceToken}` },
      }
    );
    const bodyMalformedRouteProjectId = await resMalformedRouteProjectId.json();
    assert(resMalformedRouteProjectId.status === 400, 'Malformed route projectId fails fast with 400 Bad Request');
    assert(bodyMalformedRouteProjectId.code === 'MALFORMED_PROJECT_ID', 'Malformed route projectId returns MALFORMED_PROJECT_ID code');

    console.log('\n[Teardown] Cleaning up test records from causechain_test...');
  } finally {
    // Teardown
    if (realServer) {
      await new Promise<void>((r) => (realServer as http.Server).close(() => r()));
    }

    try {
      if (createdDecisionIds.length > 0) {
        await prisma.decision.deleteMany({ where: { id: { in: createdDecisionIds } } });
      }
      if (createdProjectIds.length > 0) {
        await prisma.projectMember.deleteMany({ where: { projectId: { in: createdProjectIds } } });
        await prisma.project.deleteMany({ where: { id: { in: createdProjectIds } } });
      }
      if (createdUserIds.length > 0) {
        await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
      }
      if (createdEvidenceIds.length > 0) {
        await EvidenceDocumentModel.deleteMany({ _id: { $in: createdEvidenceIds } });
      }
    } catch (cleanupErr) {
      console.error('Teardown warning:', cleanupErr);
    }

    await disconnectMongo();
  }

  console.log('\n===============================================================');
  console.log(`   CONTEXT RESOLUTION SUITE COMPLETE: ${passedTests}/${totalTests} TESTS PASSED`);
  console.log('===============================================================\n');

  return failedTests === 0;
}

// Allow direct CLI execution
if (require.main === module) {
  runContextResolutionVerificationSuite()
    .then((success) => process.exit(success ? 0 : 1))
    .catch((err) => {
      console.error('Fatal test error:', err);
      process.exit(1);
    });
}
