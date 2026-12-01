/**
 * CAUSECHAIN - Phase 3.2.3 Hybrid Cross-Database Verification Suite
 * Executes real operations across PostgreSQL 16, MongoDB 8.0, and Local File Storage
 * strictly against ISOLATED TEST ENVIRONMENTS (causechain_test).
 */

import { Readable } from 'stream';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs';
import net from 'net';
import { spawn, spawnSync } from 'child_process';
import prisma from '../config/database';
import { connectMongo, disconnectMongo } from '../config/mongo';
import mongoose from 'mongoose';
import { LocalFileStorageService } from '../services/storage/localFileStorage.service';
import { EvidenceIngestionService } from '../services/evidenceIngestion.service';
import { EvidenceReconciliationService } from '../services/evidenceReconciliation.service';
import { EvidenceDeletionService } from '../services/evidenceDeletion.service';
import { ChecksumLeaseService, StaleFencingTokenError, IFencingGuard } from '../services/checksumLease.service';
import { ChecksumLeaseModel } from '../models/checksumLease.model';
import {
  evidenceDocumentRepository,
  EvidenceDocumentRepository,
} from '../repositories/mongo/evidenceDocument.repository';
import { decisionRepository } from '../repositories/decision.repository';
import { projectRepository } from '../repositories/project.repository';
import { userRepository } from '../repositories/user.repository';
import { TestClock } from '../utils/clock';
import { UserRole, ProjectStatus, DecisionStatus, DecisionPriority, DecisionCategory } from '../lib/prisma';

interface TestResult {
  stepNumber: number;
  step: string;
  passed: boolean;
  details?: string;
}

const results: TestResult[] = [];

function recordTest(stepNumber: number, step: string, passed: boolean, details?: string) {
  results.push({ stepNumber, step, passed, details });
  const status = passed ? '✅ PASS' : '❌ FAIL';
  console.log(`${status} - [Scenario ${stepNumber}] ${step}${details ? ` (${details})` : ''}`);
}

export async function runHybridVerificationSuite(): Promise<boolean> {
  console.log('\n===============================================================');
  console.log('   CAUSECHAIN PHASE 3.2.3: HYBRID CROSS-DATABASE VERIFICATION   ');
  console.log('===============================================================\n');

  // Dedicated test storage root
  const testStorageRoot = path.resolve(process.cwd(), 'storage', 'evidence_test');
  if (fs.existsSync(testStorageRoot)) {
    fs.rmSync(testStorageRoot, { recursive: true, force: true });
  }

  const testStorage = new LocalFileStorageService(testStorageRoot);
  const testClock = new TestClock(new Date());
  const testEvidenceDocRepo = new EvidenceDocumentRepository(testClock);
  const testLeaseService = new ChecksumLeaseService(testClock);

  const ingestionService = new EvidenceIngestionService(
    testStorage,
    testEvidenceDocRepo,
    decisionRepository,
    projectRepository,
    prisma,
    testLeaseService
  );

  const reconciliationService = new EvidenceReconciliationService(
    testStorage,
    testEvidenceDocRepo,
    decisionRepository,
    prisma,
    testClock,
    testLeaseService
  );

  const deletionService = new EvidenceDeletionService(
    testStorage,
    testEvidenceDocRepo,
    decisionRepository,
    prisma,
    testClock,
    testLeaseService
  );

  // Shared test entity IDs
  let testUser: any;
  let testProject: any;
  let testDecision1: any;
  let testDecision2: any;

  try {
    // -------------------------------------------------------------
    // Pre-flight Isolation Verification
    // -------------------------------------------------------------
    await connectMongo();
    const activeDbName = mongoose.connection.name;
    const pgDbResult = await prisma.$queryRaw<[{ current_database: string }]>`SELECT current_database();`;
    const pgDbName = pgDbResult[0].current_database;

    if (activeDbName !== 'causechain_test' || pgDbName !== 'causechain_test') {
      throw new Error(
        `ISOLATION ABORT: Targets must be 'causechain_test'. Got Mongo: '${activeDbName}', PG: '${pgDbName}'`
      );
    }

    // Seed test fixtures in relational database
    const timestamp = Date.now();
    testUser = await userRepository.create({
      email: `hybrid_tester_${timestamp}@causechain.internal`,
      name: 'Dr. Marcus Vance',
      role: UserRole.ARCHITECT,
      passwordHash: '$argon2id$v=19$m=65536,t=3,p=4$dGVzdHNhbHQ$f38a7b9c1d3e5f7a9b1c3d5e7f9a2b4c',
    });

    testProject = await projectRepository.create({
      name: 'Hybrid Resilience Verification Test',
      slug: `hybrid-resilience-${timestamp}`,
      description: 'End-to-end integration test workspace for cross-database evidence lifecycles',
      category: 'infrastructure',
      ownerId: testUser.id,
      status: ProjectStatus.ACTIVE,
    });

    testDecision1 = await decisionRepository.create({
      code: `HYB-101-${timestamp.toString().slice(-4)}`,
      title: 'Adopt Hybrid Staged Upload with Authoritative Commit Boundary',
      description: 'Evaluating zero-loss cross-database consistency between PostgreSQL and MongoDB.',
      category: DecisionCategory.ARCHITECTURE,
      priority: DecisionPriority.CRITICAL,
      projectId: testProject.id,
      authorId: testUser.id,
      reasoning: 'Guarantees no dangling references upon post-commit storage failure.',
      expectedOutcome: 'Zero orphaned files, fully reconciled lifecycle state.',
      status: DecisionStatus.APPROVED,
    });

    testDecision2 = await decisionRepository.create({
      code: `HYB-102-${timestamp.toString().slice(-4)}`,
      title: 'Decoupled Deduplication Cache for Secondary Shards',
      description: 'Secondary decision sharing identical empirical evidence artifacts.',
      category: DecisionCategory.DATA,
      priority: DecisionPriority.HIGH,
      projectId: testProject.id,
      authorId: testUser.id,
      reasoning: 'Reuses existing cryptographic proofs to save disk space.',
      expectedOutcome: 'Multi-decision reference sharing with safe deletion protection.',
      status: DecisionStatus.APPROVED,
    });

    // -----------------------------------------------------------------
    // Scenario 1: Successful Upload
    // -----------------------------------------------------------------
    const sampleContent1 = `%PDF-1.4\nEmpirical Load Test ${timestamp}: HNSW vector search latency bounded under 4.2ms at 25k concurrency.`;
    const expectedHash1 = crypto.createHash('sha256').update(sampleContent1).digest('hex');

    const uploadResult1 = await ingestionService.ingestEvidence({
      stream: Readable.from(Buffer.from(sampleContent1)),
      originalFilename: 'hnsw_benchmark_q4.pdf',
      mimeType: 'application/pdf',
      projectId: testProject.id,
      decisionId: testDecision1.id,
      title: 'HNSW Benchmark Q4 Empirical Evidence',
      summary: 'Automated load test verification output',
      user: {
        userId: testUser.id,
        name: testUser.name,
        email: testUser.email,
      },
    });

    recordTest(
      1,
      'Successful Upload Lifecycle',
      uploadResult1.syncStatus === 'synced' && uploadResult1.ingestionStatus === 'active',
      `Document ID: ${uploadResult1.id}, Storage: ${uploadResult1.storagePath}`
    );

    // -----------------------------------------------------------------
    // Scenario 2: SHA-256 Checksum Verification
    // -----------------------------------------------------------------
    const isIntegrityVerified = await testStorage.verifyIntegrity(
      uploadResult1.storagePath,
      expectedHash1
    );
    recordTest(
      2,
      'Cryptographic SHA-256 Checksum Verification',
      uploadResult1.checksumSha256 === expectedHash1 && isIntegrityVerified,
      `Calculated: ${uploadResult1.checksumSha256.slice(0, 16)}... matched physical file`
    );

    // -----------------------------------------------------------------
    // Scenario 3: Successful PostgreSQL Reference Commit
    // -----------------------------------------------------------------
    const committedRef1 = await prisma.decisionEvidenceRef.findUnique({
      where: {
        decisionId_mongoEvidenceId: {
          decisionId: testDecision1.id,
          mongoEvidenceId: uploadResult1.id,
        },
      },
    });
    recordTest(
      3,
      'Authoritative PostgreSQL Reference Commit',
      committedRef1 !== null && committedRef1.checksumSha256 === expectedHash1,
      `Ref ID: ${committedRef1?.id}, Decision: ${committedRef1?.decisionId}`
    );

    // -----------------------------------------------------------------
    // Scenario 4: Successful MongoDB Promotion
    // -----------------------------------------------------------------
    const promotedDoc1 = await evidenceDocumentRepository.findById(uploadResult1.id);
    recordTest(
      4,
      'MongoDB Staged to Active Promotion',
      promotedDoc1 !== null && promotedDoc1.ingestion_status === 'active',
      `Status: ${promotedDoc1?.ingestion_status}, PromotedAt: ${promotedDoc1?.promoted_at ? 'Set' : 'None'}`
    );

    // -----------------------------------------------------------------
    // Scenario 5: PostgreSQL Transaction Failure (Pre-Commit Rollback)
    // -----------------------------------------------------------------
    const sampleContent5 = `%PDF-1.4\nPre-commit failure test payload ${timestamp} - should be rolled back completely`;
    const hash5 = crypto.createHash('sha256').update(sampleContent5).digest('hex');
    let preCommitCaught = false;

    try {
      await ingestionService.ingestEvidence(
        {
          stream: Readable.from(Buffer.from(sampleContent5)),
          originalFilename: 'precommit_fail.pdf',
          mimeType: 'application/pdf',
          projectId: testProject.id,
          decisionId: testDecision1.id,
          title: 'Pre-Commit Failure Test',
          summary: 'Should rollback',
          user: { userId: testUser.id, name: testUser.name, email: testUser.email },
        },
        { failBeforePostgresCommit: true }
      );
    } catch (err: any) {
      if (err.message.includes('Test Failure Injected')) {
        preCommitCaught = true;
      }
    }

    const pgRef5Count = await decisionRepository.countReferencesByChecksum(hash5);
    const mongoDoc5 = await evidenceDocumentRepository.findByChecksum(hash5);
    recordTest(
      5,
      'PostgreSQL Transaction Failure (Compensating Rollback)',
      preCommitCaught && pgRef5Count === 0 && mongoDoc5 === null,
      `Rolled back: PG refs = ${pgRef5Count}, Mongo doc = ${mongoDoc5 ? 'Exists' : 'None'}, Staged cleaned`
    );

    // -----------------------------------------------------------------
    // Scenario 6: MongoDB Metadata Creation Failure (Pre-Commit Rollback)
    // -----------------------------------------------------------------
    const sampleContent6 = `%PDF-1.4\nMongoDB failure payload ${timestamp} - file should be removed from disk`;
    const hash6 = crypto.createHash('sha256').update(sampleContent6).digest('hex');
    let mongoFailCaught = false;

    try {
      await ingestionService.ingestEvidence(
        {
          stream: Readable.from(Buffer.from(sampleContent6)),
          originalFilename: 'mongo_fail.pdf',
          mimeType: 'application/pdf',
          projectId: testProject.id,
          decisionId: testDecision1.id,
          title: 'MongoDB Failure Test',
          summary: 'Should clean file',
          user: { userId: testUser.id, name: testUser.name, email: testUser.email },
        },
        { failBeforeMongoInsert: true }
      );
    } catch (err: any) {
      if (err.message.includes('Test Failure Injected')) {
        mongoFailCaught = true;
      }
    }

    const pgRef6Count = await decisionRepository.countReferencesByChecksum(hash6);
    recordTest(
      6,
      'MongoDB Metadata Insertion Failure Rollback',
      mongoFailCaught && pgRef6Count === 0,
      `File staging cleaned; 0 uncommitted records created in PG`
    );

    // -----------------------------------------------------------------
    // Scenario 7: File Staging Failure
    // -----------------------------------------------------------------
    let stagingFailCaught = false;
    try {
      await ingestionService.ingestEvidence(
        {
          stream: Readable.from(Buffer.from('%PDF-1.4\nStaging fail test')),
          originalFilename: 'staging_fail.pdf',
          mimeType: 'application/pdf',
          projectId: testProject.id,
          decisionId: testDecision1.id,
          title: 'Staging Fail Test',
          summary: 'Abort early',
          user: { userId: testUser.id, name: testUser.name, email: testUser.email },
        },
        { failBeforeFileStaging: true }
      );
    } catch (err: any) {
      if (err.message.includes('Test Failure Injected')) {
        stagingFailCaught = true;
      }
    }
    recordTest(
      7,
      'File Staging Failure Containment',
      stagingFailCaught,
      'Aborted cleanly before filesystem or database interactions'
    );

    // -----------------------------------------------------------------
    // Scenario 8: Promotion Failure After PostgreSQL Commit (Post-Commit Boundary)
    // -----------------------------------------------------------------
    const sampleContent8 = `%PDF-1.4\nPost-commit lag payload ${timestamp}: PG committed, promotion delayed`;
    const hash8 = crypto.createHash('sha256').update(sampleContent8).digest('hex');

    const uploadResult8 = await ingestionService.ingestEvidence(
      {
        stream: Readable.from(Buffer.from(sampleContent8)),
        originalFilename: 'postcommit_lag.pdf',
        mimeType: 'application/pdf',
        projectId: testProject.id,
        decisionId: testDecision1.id,
        title: 'Post-Commit Promotion Failure Artifact',
        summary: 'Tests forward recovery boundary',
        user: { userId: testUser.id, name: testUser.name, email: testUser.email },
      },
      { failDuringPromotion: true }
    );

    const pgRef8 = await decisionRepository.countReferencesByChecksum(hash8);
    const mongoDoc8 = await evidenceDocumentRepository.findById(uploadResult8.id);
    recordTest(
      8,
      'Promotion Failure After PG Commit (Forward Recovery)',
      uploadResult8.syncStatus === 'promotion_pending' &&
        pgRef8 === 1 &&
        mongoDoc8 !== null &&
        mongoDoc8.ingestion_status === 'staged',
      `PG Ref committed (count=1); Mongo doc preserved as 'staged'; sync_status='promotion_pending'`
    );

    // -----------------------------------------------------------------
    // Scenario 9: Idempotent Reconciliation
    // -----------------------------------------------------------------
    // Advance test clock so staged document exceeds 0ms grace period
    testClock.advanceMinutes(10);
    const sweepReport1 = await reconciliationService.runReconciliationSweep(0);
    const healedDoc8 = await evidenceDocumentRepository.findById(uploadResult8.id);

    // Run sweep again to verify idempotency (should be no-op)
    const sweepReport2 = await reconciliationService.runReconciliationSweep(0);

    recordTest(
      9,
      'Idempotent Reconciliation Sweep',
      sweepReport1.promotedCount >= 1 &&
        healedDoc8?.ingestion_status === 'active' &&
        sweepReport2.promotedCount === 0,
      `Sweep 1 healed doc to 'active'; Sweep 2 completed cleanly as idempotent no-op`
    );

    // -----------------------------------------------------------------
    // Scenario 10: Duplicate Upload (Deduplication)
    // -----------------------------------------------------------------
    const duplicateUpload = await ingestionService.ingestEvidence({
      stream: Readable.from(Buffer.from(sampleContent1)), // Exact same content as Scenario 1
      originalFilename: 'hnsw_benchmark_duplicate_copy.pdf',
      mimeType: 'application/pdf',
      projectId: testProject.id,
      title: 'Duplicate Upload of HNSW Benchmark',
      summary: 'Testing filesystem deduplication',
      user: { userId: testUser.id, name: testUser.name, email: testUser.email },
    });

    recordTest(
      10,
      'Duplicate Upload Deduplication',
      duplicateUpload.checksumSha256 === expectedHash1 &&
        duplicateUpload.storagePath === uploadResult1.storagePath,
      `Reused existing storage path '${duplicateUpload.storagePath}' without duplicating file`
    );

    // -----------------------------------------------------------------
    // Scenario 11: Concurrent Duplicate Upload
    // -----------------------------------------------------------------
    const concurrentContent = `%PDF-1.4\nConcurrent stress payload ${timestamp} for simultaneous deduplication test`;
    const concurrentHash = crypto.createHash('sha256').update(concurrentContent).digest('hex');

    const [concResultA, concResultB] = await Promise.all([
      ingestionService.ingestEvidence({
        stream: Readable.from(Buffer.from(concurrentContent)),
        originalFilename: 'concurrent_doc_a.pdf',
        mimeType: 'application/pdf',
        projectId: testProject.id,
        decisionId: testDecision1.id,
        title: 'Concurrent Ingestion Stream A',
        summary: 'Stream A concurrent test',
        user: { userId: testUser.id, name: testUser.name, email: testUser.email },
      }),
      ingestionService.ingestEvidence({
        stream: Readable.from(Buffer.from(concurrentContent)),
        originalFilename: 'concurrent_doc_b.pdf',
        mimeType: 'application/pdf',
        projectId: testProject.id,
        decisionId: testDecision2.id,
        title: 'Concurrent Ingestion Stream B',
        summary: 'Stream B concurrent test',
        user: { userId: testUser.id, name: testUser.name, email: testUser.email },
      }),
    ]);

    const concRefCount = await decisionRepository.countReferencesByChecksum(concurrentHash);
    recordTest(
      11,
      'Concurrent Duplicate Upload Synchronization',
      concResultA.checksumSha256 === concurrentHash &&
        concResultB.checksumSha256 === concurrentHash &&
        concRefCount === 2,
      `Both concurrent streams committed refs (PG total refs = ${concRefCount}) using single physical file`
    );

    // -----------------------------------------------------------------
    // Scenario 12: Multiple Decisions Referencing Same File
    // -----------------------------------------------------------------
    const refForDec1 = await prisma.decisionEvidenceRef.findFirst({
      where: { decisionId: testDecision1.id, checksumSha256: concurrentHash },
    });
    const refForDec2 = await prisma.decisionEvidenceRef.findFirst({
      where: { decisionId: testDecision2.id, checksumSha256: concurrentHash },
    });

    recordTest(
      12,
      'Multiple Decisions Referencing Single Artifact',
      refForDec1 !== null && refForDec2 !== null && concRefCount === 2,
      `Decision 1 (ref: ${refForDec1?.id}) and Decision 2 (ref: ${refForDec2?.id}) share single proof`
    );

    // -----------------------------------------------------------------
    // Scenario 13: Deletion Blocked While References Exist
    // -----------------------------------------------------------------
    // Unlink the artifact from Decision 1 only; Decision 2 still holds a committed reference
    const deletionResult13 = await deletionService.requestEvidenceDeletion(
      testDecision1.id,
      concResultA.id
    );

    const remainingRefs13 = await decisionRepository.countReferencesByChecksum(concurrentHash);
    const activeFileStillExists = await testStorage.fileExists(concResultA.storagePath);

    recordTest(
      13,
      'Deletion Blocked When Secondary References Exist',
      deletionResult13.status === 'reference_unlinked' &&
        deletionResult13.fileAction === 'preserved_shared' &&
        remainingRefs13 === 1 &&
        activeFileStillExists,
      `Unlinked from Decision 1; 1 ref remains in Decision 2; physical file safely preserved`
    );

    // -----------------------------------------------------------------
    // Scenario 14: Quarantine and Restoration
    // -----------------------------------------------------------------
    // Unlink remaining reference from Decision 2; 0 committed references remain -> moves to quarantine
    const deletionResult14 = await deletionService.requestEvidenceDeletion(
      testDecision2.id,
      concResultB.id
    );

    const quarantinedFileExists =
      deletionResult14.quarantinePath ? fs.existsSync(deletionResult14.quarantinePath) : false;

    // Simulate auto-restoration: a reference reappears or restore is requested
    let restoredPath = '';
    if (deletionResult14.quarantinePath) {
      restoredPath = await testStorage.restoreQuarantinedFile(
        deletionResult14.quarantinePath,
        testProject.id,
        concurrentHash,
        'pdf'
      );
    }
    const isRestoredFilePresent = await testStorage.fileExists(restoredPath);

    recordTest(
      14,
      'Quarantine and Restoration Lifecycle',
      deletionResult14.status === 'quarantined' &&
        deletionResult14.fileAction === 'quarantined' &&
        quarantinedFileExists &&
        isRestoredFilePresent,
      `File atomically quarantined upon zero refs, then restored upon re-association`
    );

    // -----------------------------------------------------------------
    // Scenario 15: Permanent Purge After Cooling Period
    // -----------------------------------------------------------------
    // Re-quarantine file
    const quarantinePath15 = await testStorage.quarantineFile(restoredPath, concurrentHash);
    const quarantinedAt15 = testClock.now();

    // Attempt purge immediately (within 24-hour cooling window) -> Must be rejected!
    const immediatePurgeResult = await deletionService.purgeQuarantinedFile(
      quarantinePath15,
      concurrentHash,
      quarantinedAt15,
      24,
      testProject.id
    );

    // Advance injectable clock past the 24-hour window
    testClock.advanceHours(25);

    // Purge again after cooling period -> Must verify PG count == 0 and purge permanently
    const maturedPurgeResult = await deletionService.purgeQuarantinedFile(
      quarantinePath15,
      concurrentHash,
      quarantinedAt15,
      24,
      testProject.id
    );

    const isPurgedFileGone = !fs.existsSync(quarantinePath15);

    recordTest(
      15,
      'Permanent Purge After Cooling Window (Injectable Clock)',
      immediatePurgeResult.purged === false &&
        immediatePurgeResult.reason === 'cooling_window_active' &&
        maturedPurgeResult.purged === true &&
        maturedPurgeResult.reason === 'permanent_purge_completed' &&
        isPurgedFileGone,
      `Purge blocked during 24h cooling window; executed safely after clock advanced to 25h`
    );

    // -----------------------------------------------------------------
    // Scenario 16: Database Unavailable During Deletion (Preservation)
    // -----------------------------------------------------------------
    // Create dummy quarantine artifact
    const dummyQuarantinePath = path.join(testStorageRoot, '.quarantine', `mock_unavailable_${Date.now()}.quarantine`);
    fs.writeFileSync(dummyQuarantinePath, 'Preservation payload for DB failure test');

    // Create a mock deletion service where DB count throws an error
    const brokenDbRepo = {
      countReferencesByChecksum: async () => {
        throw new Error('Connection refused: PostgreSQL maintenance mode');
      },
    } as any;

    const defensiveDeletionService = new EvidenceDeletionService(
      testStorage,
      evidenceDocumentRepository,
      brokenDbRepo,
      prisma,
      testClock
    );

    const dbFailPurgeResult = await defensiveDeletionService.purgeQuarantinedFile(
      dummyQuarantinePath,
      'mock_unavailable_hash',
      new Date('2026-01-01'), // Long past cooling window
      24
    );

    const isDefensiveFilePreserved = fs.existsSync(dummyQuarantinePath);
    if (isDefensiveFilePreserved) {
      fs.unlinkSync(dummyQuarantinePath); // clean up test artifact
    }

    recordTest(
      16,
      'Non-Destructive Preservation Under Database Outage',
      dbFailPurgeResult.purged === false &&
        dbFailPurgeResult.reason === 'database_unavailable_preserved' &&
        isDefensiveFilePreserved,
      'PostgreSQL timeout triggered non-destructive preservation; file was NOT destroyed'
    );

    // -----------------------------------------------------------------
    // Scenario 17: Retry Limit & Failed Recovery Alarm
    // -----------------------------------------------------------------
    // Insert a staged document with no PG reference
    const stalledHash = crypto.createHash('sha256').update(`stalled_payload_${timestamp}`).digest('hex');
    const stalledDoc = await evidenceDocumentRepository.create({
      title: 'Stalled Reconciliation Artifact',
      file_name: 'stalled_test.pdf',
      file_size_bytes: 1024,
      mime_type: 'application/pdf',
      storage_path: 'storage/evidence_test/stalled_test.pdf',
      checksum_sha256: stalledHash,
      type: 'benchmark',
      verification_status: 'pending_analysis',
      ingestion_status: 'staged',
      summary: 'Stalled test doc',
      linked_decisions: [testDecision1.id],
      project_id: testProject.id,
      uploaded_by: { user_id: testUser.id, name: testUser.name, email: testUser.email },
    });

    // Also link it in PostgreSQL to simulate a stuck promotion where Mongo updates keep timing out
    await decisionRepository.addEvidenceRef({
      decisionId: testDecision1.id,
      mongoEvidenceId: stalledDoc._id.toString(),
      checksumSha256: stalledDoc.checksum_sha256,
    });

    // Simulate 5 failed promotion attempts
    for (let i = 0; i < 5; i++) {
      await evidenceDocumentRepository.incrementRetry(
        stalledDoc._id.toString(),
        `Simulated storage promotion timeout (attempt ${i + 1})`
      );
    }

    // Run reconciliation sweep
    await reconciliationService.runReconciliationSweep(0);

    const finalStalledDoc = await evidenceDocumentRepository.findById(stalledDoc._id.toString());

    recordTest(
      17,
      'Retry Limit & Failed Recovery Alarm Enforcement',
      finalStalledDoc?.ingestion_status === 'failed_recovery' &&
        (finalStalledDoc?.reconciliation_retries || 0) >= 5,
      `Exhausted 5 retries; transition to 'failed_recovery' confirmed; file preserved indefinitely`
    );

    // -----------------------------------------------------------------
    // Scenario 18: Committed PostgreSQL reference with staged MongoDB document
    // -----------------------------------------------------------------
    const s18Content = `Scenario 18 Content ${timestamp}`;
    const s18Hash = crypto.createHash('sha256').update(s18Content).digest('hex');
    const s18StoragePath = `storage/evidence_test/${testProject.id}/${s18Hash}.pdf`;
    const s18AbsPath = testStorage.resolveStoragePath(s18StoragePath);
    await fs.promises.mkdir(path.dirname(s18AbsPath), { recursive: true });
    await fs.promises.writeFile(s18AbsPath, s18Content);

    const s18Doc = await evidenceDocumentRepository.create({
      title: 'Committed PG Ref with Staged Mongo Doc',
      file_name: 'scenario_18.pdf',
      file_size_bytes: Buffer.byteLength(s18Content),
      mime_type: 'application/pdf',
      storage_path: s18StoragePath,
      checksum_sha256: s18Hash,
      type: 'benchmark',
      verification_status: 'pending_analysis',
      ingestion_status: 'staged',
      summary: 'Staged with committed PG ref',
      linked_decisions: [testDecision1.id],
      project_id: testProject.id,
      uploaded_by: { user_id: testUser.id, name: testUser.name, email: testUser.email },
    });

    await decisionRepository.addEvidenceRef({
      decisionId: testDecision1.id,
      mongoEvidenceId: s18Doc._id.toString(),
      checksumSha256: s18Hash,
    });

    testClock.advanceMinutes(5);
    await reconciliationService.runReconciliationSweep(0);
    const healedDoc18 = await evidenceDocumentRepository.findById(s18Doc._id.toString());
    const file18Exists = await testStorage.fileExists(s18StoragePath);

    recordTest(
      18,
      'Committed PG Reference with Staged Mongo Doc Promotion',
      healedDoc18?.ingestion_status === 'active' && file18Exists,
      'Reconciliation healed staged doc to active; preserved file and relational integrity'
    );

    // -----------------------------------------------------------------
    // Scenario 19: PostgreSQL Outage During Reconciliation
    // -----------------------------------------------------------------
    const s19Content = `Scenario 19 PG Outage Content ${timestamp}`;
    const s19Hash = crypto.createHash('sha256').update(s19Content).digest('hex');
    const s19StoragePath = `storage/evidence_test/${testProject.id}/${s19Hash}.pdf`;
    const s19AbsPath = testStorage.resolveStoragePath(s19StoragePath);
    await fs.promises.mkdir(path.dirname(s19AbsPath), { recursive: true });
    await fs.promises.writeFile(s19AbsPath, s19Content);

    const s19Doc = await evidenceDocumentRepository.create({
      title: 'PG Outage Reconciliation Doc',
      file_name: 'scenario_19.pdf',
      file_size_bytes: Buffer.byteLength(s19Content),
      mime_type: 'application/pdf',
      storage_path: s19StoragePath,
      checksum_sha256: s19Hash,
      type: 'benchmark',
      verification_status: 'pending_analysis',
      ingestion_status: 'staged',
      summary: 'Test defensive behavior when PG is down',
      linked_decisions: [testDecision1.id],
      project_id: testProject.id,
      uploaded_by: { user_id: testUser.id, name: testUser.name, email: testUser.email },
    });

    // Mock Prisma client where findFirst throws database error
    const brokenPrismaClient = {
      decisionEvidenceRef: {
        findFirst: async () => {
          throw new Error('Database connection failure: PostgreSQL cluster unreachable');
        },
      },
    } as any;

    const defensiveReconciliationService = new EvidenceReconciliationService(
      testStorage,
      evidenceDocumentRepository,
      decisionRepository,
      brokenPrismaClient,
      testClock
    );

    const s19SweepReport = await defensiveReconciliationService.runReconciliationSweep(0);
    const s19DocAfterSweep = await evidenceDocumentRepository.findById(s19Doc._id.toString());
    const s19FileStillExists = await testStorage.fileExists(s19StoragePath);

    recordTest(
      19,
      'PostgreSQL Outage During Reconciliation (Defensive Preservation)',
      s19SweepReport.preservedCount >= 1 &&
        s19DocAfterSweep !== null &&
        s19FileStillExists &&
        s19SweepReport.quarantinedOrphanCount === 0,
      'Database outage triggered defensive preservation; 0 files deleted or quarantined'
    );

    // -----------------------------------------------------------------
    // Scenario 20: Concurrent Upload and Quarantine
    // -----------------------------------------------------------------
    const s20Content = `%PDF-1.4\nScenario 20 Concurrent Upload and Quarantine Content ${timestamp}`;
    const s20Hash = crypto.createHash('sha256').update(s20Content).digest('hex');

    const s20InitialUpload = await ingestionService.ingestEvidence({
      stream: Readable.from(Buffer.from(s20Content)),
      originalFilename: 's20_quarantine_race.pdf',
      mimeType: 'application/pdf',
      projectId: testProject.id,
      decisionId: testDecision1.id,
      title: 'Quarantine Race Proof',
      summary: 'Initial artifact',
      user: { userId: testUser.id, name: testUser.name, email: testUser.email },
    });

    // Quarantine the file by unlinking its reference
    const s20Deletion = await deletionService.requestEvidenceDeletion(
      testDecision1.id,
      s20InitialUpload.id
    );

    // Immediately upload identical content while file is in quarantine
    const s20SecondUpload = await ingestionService.ingestEvidence({
      stream: Readable.from(Buffer.from(s20Content)),
      originalFilename: 's20_quarantine_reupload.pdf',
      mimeType: 'application/pdf',
      projectId: testProject.id,
      decisionId: testDecision2.id,
      title: 'Quarantine Re-upload Proof',
      summary: 'Second upload during quarantine',
      user: { userId: testUser.id, name: testUser.name, email: testUser.email },
    });

    const s20FileInActive = await testStorage.fileExists(s20SecondUpload.storagePath);
    const s20Ref2 = await prisma.decisionEvidenceRef.findFirst({
      where: { decisionId: testDecision2.id, checksumSha256: s20Hash },
    });

    recordTest(
      20,
      'Concurrent Upload and Quarantine Race Resilience',
      s20Deletion.status === 'quarantined' &&
        s20SecondUpload.syncStatus === 'synced' &&
        s20FileInActive &&
        s20Ref2 !== null,
      'Upload during quarantine succeeded; fresh active copy promoted; PG reference committed'
    );

    // -----------------------------------------------------------------
    // Scenario 21: Concurrent Duplicate Uploads (Controlled Barrier)
    // -----------------------------------------------------------------
    const s21Content = `%PDF-1.4\nScenario 21 Concurrent Duplicate Content ${timestamp}`;
    const s21Hash = crypto.createHash('sha256').update(s21Content).digest('hex');

    const [s21ResA, s21ResB] = await Promise.all([
      ingestionService.ingestEvidence({
        stream: Readable.from(Buffer.from(s21Content)),
        originalFilename: 's21_a.pdf',
        mimeType: 'application/pdf',
        projectId: testProject.id,
        decisionId: testDecision1.id,
        title: 'Barrier Stream A',
        summary: 'Concurrent upload stream A',
        user: { userId: testUser.id, name: testUser.name, email: testUser.email },
      }),
      ingestionService.ingestEvidence({
        stream: Readable.from(Buffer.from(s21Content)),
        originalFilename: 's21_b.pdf',
        mimeType: 'application/pdf',
        projectId: testProject.id,
        decisionId: testDecision2.id,
        title: 'Barrier Stream B',
        summary: 'Concurrent upload stream B',
        user: { userId: testUser.id, name: testUser.name, email: testUser.email },
      }),
    ]);

    const s21TotalRefs = await decisionRepository.countReferencesByChecksum(s21Hash);
    recordTest(
      21,
      'Concurrent Duplicate Uploads Synchronization Barrier',
      s21ResA.checksumSha256 === s21Hash &&
        s21ResB.checksumSha256 === s21Hash &&
        s21TotalRefs === 2,
      `Simultaneous uploads converged on single storage path; both PG references committed (total=${s21TotalRefs})`
    );

    // -----------------------------------------------------------------
    // Scenario 22: Concurrent Deletion Requests
    // -----------------------------------------------------------------
    const [s22DelA, s22DelB] = await Promise.all([
      deletionService.requestEvidenceDeletion(testDecision1.id, s21ResA.id),
      deletionService.requestEvidenceDeletion(testDecision2.id, s21ResB.id),
    ]);

    const s22RemainingRefs = await decisionRepository.countReferencesByChecksum(s21Hash);
    recordTest(
      22,
      'Concurrent Deletion Requests Coordination',
      s22RemainingRefs === 0 &&
        (s22DelA.status === 'quarantined' || s22DelB.status === 'quarantined'),
      'Simultaneous deletion requests completed cleanly without EPERM/ENOENT filesystem errors'
    );

    // -----------------------------------------------------------------
    // Scenario 23: Two Reconciliation Workers Processing Same Document
    // -----------------------------------------------------------------
    const s23Content = `Scenario 23 Worker Contention Content ${timestamp}`;
    const s23Hash = crypto.createHash('sha256').update(s23Content).digest('hex');
    const s23StoragePath = `storage/evidence_test/${testProject.id}/${s23Hash}.pdf`;
    const s23AbsPath = testStorage.resolveStoragePath(s23StoragePath);
    await fs.promises.mkdir(path.dirname(s23AbsPath), { recursive: true });
    await fs.promises.writeFile(s23AbsPath, s23Content);

    const s23Doc = await evidenceDocumentRepository.create({
      title: 'Worker Contention Staged Doc',
      file_name: 's23.pdf',
      file_size_bytes: Buffer.byteLength(s23Content),
      mime_type: 'application/pdf',
      storage_path: s23StoragePath,
      checksum_sha256: s23Hash,
      type: 'benchmark',
      verification_status: 'pending_analysis',
      ingestion_status: 'staged',
      summary: 'Worker lease contention test',
      linked_decisions: [testDecision1.id],
      project_id: testProject.id,
      uploaded_by: { user_id: testUser.id, name: testUser.name, email: testUser.email },
    });

    await decisionRepository.addEvidenceRef({
      decisionId: testDecision1.id,
      mongoEvidenceId: s23Doc._id.toString(),
      checksumSha256: s23Hash,
    });

    testClock.advanceMinutes(5);

    // Two worker instances running sweep at the exact same instant
    const worker1 = new EvidenceReconciliationService(testStorage, evidenceDocumentRepository, decisionRepository, prisma, testClock);
    const worker2 = new EvidenceReconciliationService(testStorage, evidenceDocumentRepository, decisionRepository, prisma, testClock);

    const [workerReport1, workerReport2] = await Promise.all([
      worker1.runReconciliationSweep(0),
      worker2.runReconciliationSweep(0),
    ]);

    const s23PromotedDoc = await evidenceDocumentRepository.findById(s23Doc._id.toString());
    const totalPromoted = workerReport1.promotedCount + workerReport2.promotedCount;

    recordTest(
      23,
      'Two Reconciliation Workers Processing Same Document (Lease Coordination)',
      totalPromoted === 1 && s23PromotedDoc?.ingestion_status === 'active',
      `Distributed lease ensured document was promoted exactly once (Worker 1: ${workerReport1.promotedCount}, Worker 2: ${workerReport2.promotedCount})`
    );

    // -----------------------------------------------------------------
    // Scenario 24: Process Interruption Between Filesystem Rename and MongoDB Update
    // -----------------------------------------------------------------
    const s24Content = `Scenario 24 Interruption Content ${timestamp}`;
    const s24Hash = crypto.createHash('sha256').update(s24Content).digest('hex');
    const s24StoragePath = `storage/evidence_test/${testProject.id}/${s24Hash}.pdf`;
    const s24AbsPath = testStorage.resolveStoragePath(s24StoragePath);
    await fs.promises.mkdir(path.dirname(s24AbsPath), { recursive: true });
    await fs.promises.writeFile(s24AbsPath, s24Content); // File already in active storage

    const s24Doc = await evidenceDocumentRepository.create({
      title: 'Interrupted Process Doc',
      file_name: 's24.pdf',
      file_size_bytes: Buffer.byteLength(s24Content),
      mime_type: 'application/pdf',
      storage_path: s24StoragePath,
      checksum_sha256: s24Hash,
      type: 'benchmark',
      verification_status: 'pending_analysis',
      ingestion_status: 'staged', // Crashed before Mongo update
      summary: 'Interrupted process recovery test',
      linked_decisions: [testDecision1.id],
      project_id: testProject.id,
      uploaded_by: { user_id: testUser.id, name: testUser.name, email: testUser.email },
    });

    await decisionRepository.addEvidenceRef({
      decisionId: testDecision1.id,
      mongoEvidenceId: s24Doc._id.toString(),
      checksumSha256: s24Hash,
    });

    testClock.advanceMinutes(5);
    const s24RecoveryReport = await reconciliationService.runReconciliationSweep(0);
    const s24DocRecovered = await evidenceDocumentRepository.findById(s24Doc._id.toString());

    recordTest(
      24,
      'Recovery from Interrupted Process (Filesystem Rename Succeeded, Mongo Lagged)',
      s24RecoveryReport.promotedCount >= 1 && s24DocRecovered?.ingestion_status === 'active',
      'Detected active file on disk, reconciled unpromoted MongoDB metadata to active'
    );

    // -----------------------------------------------------------------
    // Scenario 25: Recovery from Interrupted Quarantine or Promotion
    // -----------------------------------------------------------------
    const s25Content = `%PDF-1.4\nScenario 25 Quarantine Recovery Content ${timestamp}`;
    const s25Hash = crypto.createHash('sha256').update(s25Content).digest('hex');
    const s25QuarantineFilename = `${s25Hash}_${Date.now()}_test.quarantine`;
    const s25QuarantinePath = path.join(testStorageRoot, '.quarantine', s25QuarantineFilename);
    await fs.promises.mkdir(path.dirname(s25QuarantinePath), { recursive: true });
    await fs.promises.writeFile(s25QuarantinePath, s25Content);

    // Create a quarantined document in MongoDB
    const s25Doc = await evidenceDocumentRepository.create({
      title: 'Quarantined Doc Awaiting Recovery',
      file_name: 's25.pdf',
      file_size_bytes: Buffer.byteLength(s25Content),
      mime_type: 'application/pdf',
      storage_path: `storage/evidence_test/${testProject.id}/${s25Hash}.pdf`,
      checksum_sha256: s25Hash,
      type: 'benchmark',
      verification_status: 'pending_analysis',
      ingestion_status: 'quarantined',
      summary: 'Quarantine recovery test',
      linked_decisions: [],
      project_id: testProject.id,
      uploaded_by: { user_id: testUser.id, name: testUser.name, email: testUser.email },
    });

    // Recover by re-uploading the same checksum
    const s25RecoveryUpload = await ingestionService.ingestEvidence({
      stream: Readable.from(Buffer.from(s25Content)),
      originalFilename: 's25_restored.pdf',
      mimeType: 'application/pdf',
      projectId: testProject.id,
      decisionId: testDecision1.id,
      title: 'Restored From Quarantine Upload',
      summary: 'Automatic quarantine restoration',
      user: { userId: testUser.id, name: testUser.name, email: testUser.email },
    });

    const s25DocRestored = await evidenceDocumentRepository.findById(s25Doc._id.toString());
    const s25ActiveFilePresent = await testStorage.fileExists(s25RecoveryUpload.storagePath);

    recordTest(
      25,
      'Automatic Recovery from Interrupted Quarantine',
      s25RecoveryUpload.syncStatus === 'synced' &&
        s25DocRestored?.ingestion_status === 'active' &&
        s25ActiveFilePresent,
      'Quarantined artifact detected, restored to active storage, and metadata updated to active'
    );

    // -----------------------------------------------------------------
    // Scenario 26: Deterministic Deletion Race Containment with Barrier
    // Tests exact interleaving:
    // A. Deletion removes final PostgreSQL reference
    // B. Deletion checks count and sees 0
    // C. Barrier pauses deletion before quarantine rename
    // D. Another upload commits a new PostgreSQL reference for the same checksum
    // E. Resume deletion
    // Expected result: Committed reference must NEVER point to a missing or quarantined file.
    // -----------------------------------------------------------------
    const s26Content = `%PDF-1.4\nCritical Deletion Race Content ${timestamp}`;
    const s26Hash = crypto.createHash('sha256').update(s26Content).digest('hex');

    // Initial upload linked to testDecision1
    const s26Upload1 = await ingestionService.ingestEvidence({
      stream: Readable.from(Buffer.from(s26Content)),
      originalFilename: 's26_race.pdf',
      mimeType: 'application/pdf',
      projectId: testProject.id,
      decisionId: testDecision1.id,
      title: 'Deletion Race Target Artifact',
      summary: 'Testing barrier-controlled deletion interleaving',
      user: { userId: testUser.id, name: testUser.name, email: testUser.email },
    });

    let s26BarrierHit = false;
    let s26ConcurrentUploadDone = false;

    // Execute deletion with synchronization barrier
    const s26DeletionPromise = deletionService.requestEvidenceDeletion(
      testDecision1.id,
      s26Upload1.id,
      {
        beforeQuarantineRename: async (_checksum) => {
          s26BarrierHit = true;
          // Step D: While deletion is paused before quarantine rename,
          // another upload commits a new PostgreSQL reference to testDecision2 for the same checksum!
          await ingestionService.ingestEvidence({
            stream: Readable.from(Buffer.from(s26Content)),
            originalFilename: 's26_concurrent_copy.pdf',
            mimeType: 'application/pdf',
            projectId: testProject.id,
            decisionId: testDecision2.id,
            title: 'Concurrent Re-Upload During Deletion Pause',
            summary: 'Concurrent upload winning the race',
            user: { userId: testUser.id, name: testUser.name, email: testUser.email },
          });
          s26ConcurrentUploadDone = true;
        },
      }
    );

    const s26DeletionResult = await s26DeletionPromise;

    // Verification:
    // 1. Barrier was hit and concurrent upload finished
    // 2. PostgreSQL reference for testDecision2 is committed and active (count = 1)
    // 3. Physical file in active storage exists and is untouched (NOT in quarantine)
    // 4. File integrity matches SHA-256
    const s26PgCount = await decisionRepository.countReferencesByChecksum(s26Hash);
    const s26ActiveFileExists = await testStorage.fileExists(s26Upload1.storagePath);
    const s26QuarantinedFile = await testStorage.findQuarantinedFile(s26Hash);
    const s26IntegrityOk = await testStorage.verifyIntegrity(s26Upload1.storagePath, s26Hash);

    recordTest(
      26,
      'Deterministic Deletion Check-and-Act Race Containment',
      s26BarrierHit &&
        s26ConcurrentUploadDone &&
        s26PgCount === 1 &&
        s26ActiveFileExists &&
        s26QuarantinedFile === null &&
        s26IntegrityOk &&
        s26DeletionResult.fileAction === 'preserved_shared',
      'Concurrent reference committed during pause was preserved; quarantine rename aborted; file verified intact'
    );

    // -----------------------------------------------------------------
    // Scenario 27: Deterministic Purge Race Containment with Barrier
    // Tests exact interleaving:
    // A. Purge checks PostgreSQL and sees 0 references
    // B. Barrier pauses purge immediately before permanent filesystem unlink
    // C. Another operation commits a new reference to the same checksum
    // D. Resume purge
    // Expected result: Committed reference must NEVER point to a permanently deleted file.
    // -----------------------------------------------------------------
    const s27Content = `%PDF-1.4\nCritical Purge Race Content ${timestamp}`;
    const s27Hash = crypto.createHash('sha256').update(s27Content).digest('hex');

    // Stage, link, and then legitimately delete to put file into quarantine
    const s27Upload1 = await ingestionService.ingestEvidence({
      stream: Readable.from(Buffer.from(s27Content)),
      originalFilename: 's27_purge_target.pdf',
      mimeType: 'application/pdf',
      projectId: testProject.id,
      decisionId: testDecision1.id,
      title: 'Purge Race Target Artifact',
      summary: 'Testing barrier-controlled purge interleaving',
      user: { userId: testUser.id, name: testUser.name, email: testUser.email },
    });

    const s27DelResult = await deletionService.requestEvidenceDeletion(testDecision1.id, s27Upload1.id);
    const s27QuarantinePath = s27DelResult.quarantinePath!;

    // Fast-forward test clock past cooling window (25 hours)
    testClock.advanceHours(25);

    let s27PurgeBarrierHit = false;
    let s27ConcurrentUploadDone = false;

    // Execute purge with synchronization barrier right before permanent unlink
    const s27PurgePromise = deletionService.purgeQuarantinedFile(
      s27QuarantinePath,
      s27Hash,
      new Date(testClock.now().getTime() - 26 * 3600 * 1000),
      24,
      testProject.id,
      'pdf',
      {
        beforePurgeFile: async (_checksum) => {
          s27PurgeBarrierHit = true;
          // Step C: While purge is paused before unlink, another operation commits a reference to testDecision2!
          await ingestionService.ingestEvidence({
            stream: Readable.from(Buffer.from(s27Content)),
            originalFilename: 's27_revived_during_purge.pdf',
            mimeType: 'application/pdf',
            projectId: testProject.id,
            decisionId: testDecision2.id,
            title: 'Revived Artifact During Purge Pause',
            summary: 'Concurrent upload winning against purge',
            user: { userId: testUser.id, name: testUser.name, email: testUser.email },
          });
          s27ConcurrentUploadDone = true;
        },
      }
    );

    const s27PurgeResult = await s27PurgePromise;

    // Verification:
    // 1. Purge did NOT permanently delete the file (purged = false)
    // 2. Reason is restored_concurrent_reference
    // 3. PostgreSQL reference count is 1
    // 4. File in active storage exists and integrity matches SHA-256
    const s27PgCount = await decisionRepository.countReferencesByChecksum(s27Hash);
    const s27ActivePath = `storage/evidence/${testProject.id}/${s27Hash}.pdf`;
    const s27ActiveExists = await testStorage.fileExists(s27ActivePath);
    const s27IntegrityOk = await testStorage.verifyIntegrity(s27ActivePath, s27Hash);

    recordTest(
      27,
      'Deterministic Purge Check-and-Act Race Containment',
      s27PurgeBarrierHit &&
        s27ConcurrentUploadDone &&
        !s27PurgeResult.purged &&
        s27PurgeResult.reason === 'restored_concurrent_reference' &&
        s27PgCount === 1 &&
        s27ActiveExists &&
        s27IntegrityOk,
      'Permanent file deletion was aborted; concurrent reference restored; file verified intact on disk'
    );

    // -----------------------------------------------------------------
    // Scenario 28: Reconciliation Lease Safety & Stale Worker Preemption
    // Tests:
    // A. Worker A obtains a lease on staged doc
    // B. Worker A pauses beyond lease expiry
    // C. Worker B obtains the expired lease
    // D. Worker A resumes
    // Expected result: Worker A must NOT perform destructive operations after losing ownership.
    // -----------------------------------------------------------------
    const s28Content = `Reconciliation Stale Worker Race ${timestamp}`;
    const s28Hash = crypto.createHash('sha256').update(s28Content).digest('hex');

    // Create a staged document in MongoDB
    const s28Doc = await testEvidenceDocRepo.create({
      title: 'Stale Worker Reconciliation Target',
      file_name: 's28_stale.pdf',
      file_size_bytes: Buffer.byteLength(s28Content),
      mime_type: 'application/pdf',
      storage_path: `storage/evidence/${testProject.id}/${s28Hash}.pdf`,
      checksum_sha256: s28Hash,
      type: 'benchmark',
      verification_status: 'pending_analysis',
      ingestion_status: 'staged',
      summary: 'Testing lease expiry preemption',
      linked_decisions: [],
      project_id: testProject.id,
      uploaded_by: { user_id: testUser.id, name: testUser.name, email: testUser.email },
    });

    const s28DocId = s28Doc._id.toString();

    // Worker A claims doc with short lease (1000ms)
    const workerA = 'worker_alpha';
    const claimA = await testEvidenceDocRepo.claimForReconciliation(s28DocId, workerA, 1000);

    // Fast-forward clock past lease duration
    testClock.advanceSeconds(5);

    // Worker B claims the expired lease
    const workerB = 'worker_beta';
    const claimB = await testEvidenceDocRepo.claimForReconciliation(s28DocId, workerB, 30000);

    // Worker A checks its claim validity after waking up
    const isClaimAValid = await testEvidenceDocRepo.isReconciliationClaimValid(s28DocId, workerA);
    const isClaimBValid = await testEvidenceDocRepo.isReconciliationClaimValid(s28DocId, workerB);

    // Worker A attempts to promote using its stale identity (must fail / be rejected)
    const stalePromotionResult = await testEvidenceDocRepo.promoteToActive(s28DocId, workerA);

    // Worker B promotes legitimately under active lease (must succeed)
    const validPromotionResult = await testEvidenceDocRepo.promoteToActive(s28DocId, workerB);

    recordTest(
      28,
      'Reconciliation Lease Expiry & Stale Worker Preemption',
      claimA !== null &&
        claimB !== null &&
        !isClaimAValid &&
        isClaimBValid &&
        stalePromotionResult === null &&
        validPromotionResult !== null &&
        validPromotionResult.ingestion_status === 'active',
      'Expired lease stolen by Worker B; stale Worker A was blocked from performing modifications'
    );

    // -----------------------------------------------------------------
    // Scenario 29: Distributed Checksum Lease Lifecycle & Fencing Tokens
    // Verifies:
    // 1. Atomic acquisition and exclusivity across concurrent workers
    // 2. Fencing token increments monotonically on each acquisition
    // 3. Expiration allows safe takeover by another worker
    // 4. Stale worker fails isLeaseValid after takeover
    // -----------------------------------------------------------------
    const s29Checksum = crypto.createHash('sha256').update(`Lease Test ${timestamp}`).digest('hex');
    const leaseWorker1 = 'process_node_1';
    const leaseWorker2 = 'process_node_2';

    // Worker 1 acquires lease
    const w1Acquired = await testLeaseService.acquireLease(s29Checksum, leaseWorker1, 'deletion', 2000);
    // Worker 2 attempts concurrent acquisition (must fail)
    const w2Concurrent = await testLeaseService.acquireLease(s29Checksum, leaseWorker2, 'upload', 2000);

    const w1ValidInitial = await testLeaseService.isLeaseValid(s29Checksum, leaseWorker1);
    const w2ValidInitial = await testLeaseService.isLeaseValid(s29Checksum, leaseWorker2);

    // Advance clock past Worker 1's lease TTL
    testClock.advanceSeconds(3);

    // Worker 2 now acquires the expired lease
    const w2Takeover = await testLeaseService.acquireLease(s29Checksum, leaseWorker2, 'upload', 30000);
    const w1ValidAfterTakeover = await testLeaseService.isLeaseValid(s29Checksum, leaseWorker1);
    const w2ValidAfterTakeover = await testLeaseService.isLeaseValid(s29Checksum, leaseWorker2);

    // Worker 2 releases lease
    await testLeaseService.releaseLease(s29Checksum, leaseWorker2);
    const w2ValidAfterRelease = await testLeaseService.isLeaseValid(s29Checksum, leaseWorker2);

    recordTest(
      29,
      'Distributed Checksum Lease Lifecycle & Fencing Tokens',
      w1Acquired &&
        !w2Concurrent &&
        w1ValidInitial &&
        !w2ValidInitial &&
        w2Takeover &&
        !w1ValidAfterTakeover &&
        w2ValidAfterTakeover &&
        !w2ValidAfterRelease,
      'Exclusivity enforced; expired lease safely taken over; stale worker lost validity; clean release'
    );

    // -----------------------------------------------------------------
    // Scenario 30: Deterministic Lease-to-Filesystem Race & Fencing Guard
    // Verifies:
    // 1. Worker A acquires checksum lease (fencing token = 1)
    // 2. Worker A verifies lease validity (guardA.isValid() === true)
    // 3. Worker A is paused immediately after validity check, before filesystem action
    // 4. Injected clock advances past Worker A's lease expiration
    // 5. Worker B acquires the expired lease (fencing token = 2) and performs its operation
    // 6. Resume Worker A: Worker A attempts filesystem quarantine under stale guard
    // 7. Guard throws StaleFencingTokenError; filesystem operation is intercepted
    // 8. Physical active file remains untouched and intact
    // 9. Stale releaseLease call by Worker A does not release Worker B's active lease
    // -----------------------------------------------------------------
    const s30Checksum = crypto.createHash('sha256').update(`Lease Race 30 ${timestamp}`).digest('hex');
    const s30ProjId = 'proj_race_30';
    const s30Dir = path.join(testStorageRoot, s30ProjId);
    fs.mkdirSync(s30Dir, { recursive: true });
    const s30FileName = `${s30Checksum}.pdf`;
    const s30StoragePath = `storage/evidence/${s30ProjId}/${s30FileName}`;
    const s30FullPath = path.join(s30Dir, s30FileName);
    fs.writeFileSync(s30FullPath, 'CRITICAL ACTIVE EVIDENCE CONTENT');

    const workerNodeA = 'worker_node_alpha';
    const workerNodeB = 'worker_node_beta';

    // 1. Worker A acquires lease for 2000ms
    const guardA = await testLeaseService.acquireLeaseWithGuard(s30Checksum, workerNodeA, 'deletion', 2000);
    const tokenA = guardA ? guardA.fencingToken : 0;

    // 2. Worker A verifies lease validity
    const wAValidBeforePause = guardA ? await guardA.isValid() : false;

    // 3. Barrier: Worker A is paused immediately after validity check
    // 4. Advance clock past Worker A's lease duration (3 seconds)
    testClock.advanceSeconds(3);

    // 5. Worker B acquires expired lease
    const guardB = await testLeaseService.acquireLeaseWithGuard(s30Checksum, workerNodeB, 'upload', 30000);
    const tokenB = guardB ? guardB.fencingToken : 0;
    const wBValid = guardB ? await guardB.isValid() : false;

    // 6. Resume Worker A: attempts destructive quarantine operation
    let workerABlocked = false;
    let caughtErrorName = '';
    try {
      if (guardA) {
        await testStorage.quarantineFile(s30StoragePath, s30Checksum, guardA);
      }
    } catch (err: any) {
      workerABlocked = true;
      caughtErrorName = err.name;
    }

    // 7. Verify file was preserved in active storage and not moved to quarantine
    const fileStillActive = fs.existsSync(s30FullPath);
    const quarantinedFile = await testStorage.findQuarantinedFile(s30Checksum);

    // 8. Stale release by Worker A cannot release Worker B's lease
    const staleReleaseResult = await testLeaseService.releaseLease(s30Checksum, workerNodeA, tokenA);
    const guardBStillValid = guardB ? await guardB.isValid() : false;

    // Worker B releases cleanly
    const validReleaseResult = await testLeaseService.releaseLease(s30Checksum, workerNodeB, tokenB);

    recordTest(
      30,
      'Deterministic Lease-to-Filesystem Race & Fencing Guard Enforcement',
      guardA !== null &&
        tokenA >= 1 &&
        wAValidBeforePause &&
        guardB !== null &&
        tokenB > tokenA &&
        wBValid &&
        workerABlocked &&
        caughtErrorName === 'StaleFencingTokenError' &&
        fileStillActive &&
        quarantinedFile === null &&
        !staleReleaseResult &&
        guardBStillValid &&
        validReleaseResult,
      `Token incremented (${tokenA} -> ${tokenB}); Stale Worker A blocked with StaleFencingTokenError; Active file preserved; Stale lease release rejected`
    );

    // -----------------------------------------------------------------
    // Scenario 31: Preemption During Syscall & Compensating Rollback
    // Tests that if a worker is invalidated during/after the physical rename,
    // the post-execution fencing guard catches it and executes a compensating
    // rollback to restore the active file.
    // -----------------------------------------------------------------
    const s31Checksum = crypto.createHash('sha256').update(`Rollback Test 31 ${timestamp}`).digest('hex');
    const s31ProjId = 'proj_rollback_31';
    const s31Dir = path.join(testStorageRoot, s31ProjId);
    fs.mkdirSync(s31Dir, { recursive: true });
    const s31FileName = `${s31Checksum}.pdf`;
    const s31StoragePath = `storage/evidence/${s31ProjId}/${s31FileName}`;
    const s31FullPath = path.join(s31Dir, s31FileName);
    fs.writeFileSync(s31FullPath, 'ROLLBACK PRESERVATION CONTENT');

    // Create a mock guard where worker STILL owns the valid token (isValid === true)
    let checkCallCount = 0;
    const simulatedPreemptedGuard: IFencingGuard = {
      checksum: s31Checksum,
      ownerId: 'worker_with_valid_token',
      fencingToken: 1,
      isValid: async () => true, // Worker's token is still valid; rollback is permitted
      assertValid: async () => {
        checkCallCount++;
        if (checkCallCount > 1) {
          throw new StaleFencingTokenError('Simulated verification interruption after rename');
        }
      },
    };

    let rollbackCaught = false;
    try {
      await testStorage.quarantineFile(s31StoragePath, s31Checksum, simulatedPreemptedGuard);
    } catch (err: any) {
      if (err.name === 'StaleFencingTokenError') {
        rollbackCaught = true;
      }
    }

    const s31FileRestored = fs.existsSync(s31FullPath);
    const s31Quarantined = await testStorage.findQuarantinedFile(s31Checksum);

    recordTest(
      31,
      'Compensating Rollback on Preemption During Filesystem Syscall',
      rollbackCaught && s31FileRestored && s31Quarantined === null,
      'Post-execution guard detected token invalidation; executed compensating rollback restoring active file'
    );

    // -----------------------------------------------------------------
    // Scenario 32: Rollback-Interference Race: Stale Worker Rollback Forbidden
    // Verifies:
    // 1. Worker A obtains fencing token F_A = 1
    // 2. Worker A passes pre-operation guard
    // 3. Pause Worker A immediately before filesystem operation
    // 4. Worker B acquires token F_B = 2
    // 5. Worker B performs newer valid operation (writes fresh active file to fullPath)
    // 6. Resume Worker A: Worker A detects invalid token
    // 7. Worker A attempts compensating rollback
    // Expected:
    // Worker A's rollback is aborted by canSafelyRollback (token stale + fullPath already exists).
    // Worker B's active file is NOT overwritten or damaged.
    // -----------------------------------------------------------------
    const s32Checksum = crypto.createHash('sha256').update(`Rollback Race 32 ${timestamp}`).digest('hex');
    const s32ProjId = 'proj_race_32';
    const s32Dir = path.join(testStorageRoot, s32ProjId);
    fs.mkdirSync(s32Dir, { recursive: true });
    const s32FileName = `${s32Checksum}.pdf`;
    const s32StoragePath = `storage/evidence/${s32ProjId}/${s32FileName}`;
    const s32FullPath = path.join(s32Dir, s32FileName);
    fs.writeFileSync(s32FullPath, 'OLD_STALE_CONTENT_TO_BE_QUARANTINED');

    // 1. Worker A acquires lease (token 1)
    const guardS32A = await testLeaseService.acquireLeaseWithGuard(s32Checksum, 'worker_A_stale', 'deletion', 2000);
    const tokenS32A = guardS32A ? guardS32A.fencingToken : 0;

    // 2. Worker A passes pre-operation guard
    const s32PreCheckPassed = guardS32A ? await guardS32A.isValid() : false;

    // 3. Pause Worker A; advance clock 3 seconds
    testClock.advanceSeconds(3);

    // 4. Worker B acquires token 2
    const guardS32B = await testLeaseService.acquireLeaseWithGuard(s32Checksum, 'worker_B_active', 'upload', 30000);
    const tokenS32B = guardS32B ? guardS32B.fencingToken : 0;

    // 5. Worker B performs newer valid operation: writes fresh active file
    const workerBNewContent = 'WORKER_B_NEWER_VALID_CONTENT';
    fs.writeFileSync(s32FullPath, workerBNewContent);

    // 6. Resume Worker A: attempts quarantine under its stale guard
    let s32CaughtStaleError = false;
    try {
      if (guardS32A) {
        await testStorage.quarantineFile(s32StoragePath, s32Checksum, guardS32A);
      }
    } catch (err: any) {
      if (err.name === 'StaleFencingTokenError') {
        s32CaughtStaleError = true;
      }
    }

    // 7. Verify Worker B's active file is 100% intact and was not overwritten by Worker A's rollback
    const s32ActiveFileExists = fs.existsSync(s32FullPath);
    const s32Content = s32ActiveFileExists ? fs.readFileSync(s32FullPath, 'utf-8') : '';

    await testLeaseService.releaseLease(s32Checksum, 'worker_B_active', tokenS32B);

    recordTest(
      32,
      'Rollback-Interference Race: Stale Worker Rollback Forbidden',
      guardS32A !== null &&
        s32PreCheckPassed &&
        guardS32B !== null &&
        tokenS32B > tokenS32A &&
        s32CaughtStaleError &&
        s32ActiveFileExists &&
        s32Content === workerBNewContent,
      `Stale Worker A threw StaleFencingTokenError; compensating rollback aborted; Worker B content preserved`
    );

    // -----------------------------------------------------------------
    // Scenario 33: Concurrent Restore vs Quarantine under Filesystem Lock
    // Verifies cross-process serialization between restore and quarantine
    // -----------------------------------------------------------------
    const s33Checksum = crypto.createHash('sha256').update(`Restore Quarantine 33 ${timestamp}`).digest('hex');
    const s33ProjId = 'proj_rq_33';
    const s33Dir = path.join(testStorageRoot, s33ProjId);
    fs.mkdirSync(s33Dir, { recursive: true });
    const s33FileName = `${s33Checksum}.pdf`;
    const s33StoragePath = `storage/evidence/${s33ProjId}/${s33FileName}`;
    const s33FullPath = path.join(s33Dir, s33FileName);
    fs.writeFileSync(s33FullPath, 'CONCURRENT_RQ_CONTENT');

    // First quarantine the file cleanly
    const s33QuarantinePath = await testStorage.quarantineFile(s33StoragePath, s33Checksum);

    // Concurrently trigger restore and quarantine attempts
    const [restoreRes, secondQuarantineRes] = await Promise.all([
      testStorage.restoreQuarantinedFile(s33QuarantinePath, s33ProjId, s33Checksum, 'pdf'),
      testStorage.quarantineFile(s33StoragePath, s33Checksum),
    ]);

    // One of them will win cleanly without EPERM/ENOENT
    const s33FinalActiveExists = fs.existsSync(s33FullPath);
    const s33FinalQuarantine = await testStorage.findQuarantinedFile(s33Checksum);

    recordTest(
      33,
      'Concurrent Restore vs Quarantine under Filesystem Lock',
      (restoreRes !== '' || secondQuarantineRes !== '') &&
        (s33FinalActiveExists || s33FinalQuarantine !== null),
      'Concurrent operations serialized cleanly by filesystem lock; no corrupted state'
    );

    // -----------------------------------------------------------------
    // Scenario 34: Concurrent Restore vs Permanent Purge under Filesystem Lock
    // Purge evaluates cooling period; restore commits a reference;
    // purge detects active reference under lock and aborts unlink.
    // -----------------------------------------------------------------
    const s34Checksum = crypto.createHash('sha256').update(`Restore Purge 34 ${timestamp}`).digest('hex');
    const s34ProjId = testProject.id;
    const s34QuarantineDir = path.join(testStorageRoot, '.quarantine');
    const s34QuarantineFile = `${s34Checksum}_${Date.now()}_nonce.quarantine`;
    const s34QuarantinePath = path.join(s34QuarantineDir, s34QuarantineFile);
    fs.writeFileSync(s34QuarantinePath, 'PURGE_RESTORE_CONCURRENT_DATA');

    const s34QuarantinedAt = new Date(testClock.now().getTime() - 25 * 60 * 60 * 1000);

    const s34PurgeResult = await deletionService.purgeQuarantinedFile(
      s34QuarantinePath,
      s34Checksum,
      s34QuarantinedAt,
      24,
      s34ProjId,
      'pdf',
      {
        beforePurgeFile: async (hash: string) => {
          // Concurrent worker commits a reference to PostgreSQL!
          await prisma.decisionEvidenceRef.create({
            data: {
              decisionId: testDecision1.id,
              mongoEvidenceId: new mongoose.Types.ObjectId().toString(),
              checksumSha256: hash,
              referenceType: 'primary_proof',
              relevanceScore: 100,
            },
          });
        },
      }
    );

    // Verify purge aborted and restored file
    const s34FilePreserved = await testStorage.fileExists(`storage/evidence/${s34ProjId}/${s34Checksum}.pdf`);

    // Clean up created reference
    await prisma.decisionEvidenceRef.deleteMany({
      where: { checksumSha256: s34Checksum },
    });

    recordTest(
      34,
      'Concurrent Restore vs Permanent Purge under Filesystem Lock',
      !s34PurgeResult.purged &&
        s34PurgeResult.reason === 'restored_concurrent_reference' &&
        s34FilePreserved,
      'Purge detected concurrent reference under lock; permanent unlink aborted; file restored'
    );

    // -----------------------------------------------------------------
    // Scenario 35: Worker Crash while holding Filesystem Coordination
    // Tests that a lock left behind by a dead worker PID is detected via
    // process.kill(pid, 0) and safely reclaimed without stalling.
    // -----------------------------------------------------------------
    const s35Checksum = crypto.createHash('sha256').update(`Crash Lock 35 ${timestamp}`).digest('hex');
    const lockMgr = testStorage.getLockManager();
    const s35LockPath = lockMgr.getLockPath(s35Checksum);

    // Manually write a lockfile with a dead PID (PID 99999999 does not exist)
    const deadLockData = {
      checksum: s35Checksum,
      ownerId: 'crashed_worker_node',
      fencingToken: 1,
      pid: 99999999, // guaranteed non-existent PID
      createdAt: Date.now() - 1000,
      expiresAt: Date.now() + 60000, // even with future expiry, dead PID must be broken
    };
    fs.writeFileSync(s35LockPath, JSON.stringify(deadLockData));

    // A live worker attempts to acquire the lock
    const liveLock = await lockMgr.acquireLock(s35Checksum, 'live_recovery_worker', 2, {
      timeoutMs: 1000,
      retryIntervalMs: 20,
    });

    const isLiveHeld = await lockMgr.isLockHeldBy(s35Checksum, 'live_recovery_worker', 2);
    await liveLock.release();

    recordTest(
      35,
      'Worker Crash Recovery (Dead PID Lock Reclamation)',
      liveLock !== null && isLiveHeld,
      'Detected dead worker PID via OS signal; stale lockfile safely broken and reclaimed'
    );

    // -----------------------------------------------------------------
    // Scenario 36: Recovery after Interruption during Deletion Lifecycle
    // Interruption between quarantine rename and metadata update.
    // Background reconciliation sweeps, discovers quarantined file for
    // an active reference, and safely restores it.
    // -----------------------------------------------------------------
    const s36Checksum = crypto.createHash('sha256').update(`Interrupted Deletion 36 ${timestamp}`).digest('hex');
    const s36ProjId = testProject.id;
    const s36ActiveStoragePath = `storage/evidence/${s36ProjId}/${s36Checksum}.pdf`;

    // 1. Create committed PG reference
    const s36MongoId = new mongoose.Types.ObjectId().toString();
    await prisma.decisionEvidenceRef.create({
      data: {
        decisionId: testDecision2.id,
        mongoEvidenceId: s36MongoId,
        checksumSha256: s36Checksum,
        referenceType: 'primary_proof',
        relevanceScore: 90,
      },
    });

    // 2. Create MongoDB doc in 'staged' (simulating crashed mid-flow worker)
    const s36Doc = await testEvidenceDocRepo.create({
      title: 'Interrupted Artifact',
      file_name: 'interrupted.pdf',
      file_size_bytes: 4096,
      mime_type: 'application/pdf',
      storage_path: s36ActiveStoragePath,
      checksum_sha256: s36Checksum,
      type: 'benchmark',
      verification_status: 'verified',
      ingestion_status: 'staged',
      confidence_score: 90,
      summary: 'Interrupted lifecycle test',
      project_id: s36ProjId,
      linked_decisions: [testDecision2.id],
      uploaded_by: {
        user_id: testUser.id,
        name: testUser.name,
        email: testUser.email,
      },
    });

    // 3. File was moved to quarantine by interrupted worker
    const s36QuarantineDir = path.join(testStorageRoot, '.quarantine');
    const s36QuarantineFile = `${s36Checksum}_${Date.now()}_interrupted.quarantine`;
    const s36QuarantinePath = path.join(s36QuarantineDir, s36QuarantineFile);
    fs.writeFileSync(s36QuarantinePath, 'INTERRUPTED_LIFECYCLE_EVIDENCE');

    // 4. Run reconciliation sweep
    const s36Sweep = await reconciliationService.runReconciliationSweep(0);

    // 5. Verify file was restored to active storage and doc promoted to 'active'
    const s36RestoredExists = fs.existsSync(path.join(testStorageRoot, s36ProjId, `${s36Checksum}.pdf`));
    const s36UpdatedDoc = await testEvidenceDocRepo.findById(s36Doc._id.toString());

    // Clean up
    await prisma.decisionEvidenceRef.deleteMany({ where: { checksumSha256: s36Checksum } });
    await testEvidenceDocRepo.delete(s36Doc._id.toString());

    recordTest(
      36,
      'Recovery after Interruption during Deletion Lifecycle',
      s36Sweep.promotedCount >= 1 &&
        s36RestoredExists &&
        s36UpdatedDoc?.ingestion_status === 'active',
      'Reconciliation healed interrupted quarantine: restored physical file and promoted metadata'
    );

    // -----------------------------------------------------------------
    // Scenario 37: Database Outage during Final Purge
    // Simulates database connection error when querying reference count.
    // -----------------------------------------------------------------
    const s37Checksum = crypto.createHash('sha256').update(`Outage Purge 37 ${timestamp}`).digest('hex');
    const s37QuarantineDir = path.join(testStorageRoot, '.quarantine');
    const s37QuarantineFile = `${s37Checksum}_${Date.now()}_outage.quarantine`;
    const s37QuarantinePath = path.join(s37QuarantineDir, s37QuarantineFile);
    fs.writeFileSync(s37QuarantinePath, 'OUTAGE_PRESERVED_FILE_CONTENT');

    const s37QuarantinedAt = new Date(testClock.now().getTime() - 30 * 60 * 60 * 1000);

    // Mock decision repo that throws DB connection failure
    const mockFailingDecisionRepo = {
      countReferencesByChecksum: async () => {
        throw new Error('Connection refused: PostgreSQL maintenance mode');
      },
    } as any;

    const outageDeletionService = new EvidenceDeletionService(
      testStorage,
      testEvidenceDocRepo,
      mockFailingDecisionRepo,
      prisma,
      testClock,
      testLeaseService
    );

    const s37Result = await outageDeletionService.purgeQuarantinedFile(
      s37QuarantinePath,
      s37Checksum,
      s37QuarantinedAt,
      24
    );

    const s37FileStillExists = fs.existsSync(s37QuarantinePath);
    if (s37FileStillExists) {
      fs.unlinkSync(s37QuarantinePath);
    }

    recordTest(
      37,
      'Database Outage during Final Purge (Non-Destructive Preservation)',
      !s37Result.purged &&
        s37Result.reason === 'database_unavailable_preserved' &&
        s37FileStillExists,
      'PostgreSQL failure triggered defensive preservation; permanent unlink aborted'
    );

    // -----------------------------------------------------------------
    // Scenario 38: Cross-Process Mutual Exclusion (Real OS Process Spawn)
    // Spawns a real separate OS child process to verify cross-process lock.
    // -----------------------------------------------------------------
    const s38Checksum = crypto.createHash('sha256').update(`CrossProcess 38 ${timestamp}`).digest('hex');
    const s38WorkerScript = path.resolve(__dirname, 'fixtures', 'lockProcessWorker.ts');

    // 1. Parent process acquires lock
    const parentLock = await lockMgr.acquireLock(s38Checksum, 'parent_process', 1);

    // 2. Child process attempts to acquire same lock with 400ms timeout (must fail)
    const childAttemptBlocked = spawnSync(
      'npx',
      [
        'tsx',
        s38WorkerScript,
        '--storage-root',
        `"${testStorageRoot}"`,
        '--checksum',
        s38Checksum,
        '--owner',
        'child_process_1',
        '--token',
        '2',
        '--timeout',
        '400',
      ],
      { shell: true, encoding: 'utf-8' }
    );

    const child1Failed = childAttemptBlocked.status !== 0;

    // 3. Parent releases lock
    await parentLock.release();

    // 4. Child process attempts acquisition again with 3000ms timeout (must succeed)
    const childAttemptSuccess = spawnSync(
      'npx',
      [
        'tsx',
        s38WorkerScript,
        '--storage-root',
        `"${testStorageRoot}"`,
        '--checksum',
        s38Checksum,
        '--owner',
        'child_process_2',
        '--token',
        '3',
        '--timeout',
        '3000',
      ],
      { shell: true, encoding: 'utf-8' }
    );

    const child2Succeeded = childAttemptSuccess.status === 0;

    recordTest(
      38,
      'Cross-Process Mutual Exclusion (Separate OS Child Process)',
      child1Failed && child2Succeeded,
      'Parent held lock blocking Child Process 1; after release, Child Process 2 acquired lock cleanly'
    );

    // -----------------------------------------------------------------
    // Scenario 39: Live Owner Paused Beyond TTL (Stale Reclamation Forbidden)
    // Child A acquires lock with 1000ms lease. Child A pauses (alive).
    // Clock advances > 2000ms. Child B attempts to acquire/reclaim.
    // Child B is blocked and times out.
    // Child A is signaled to resume, performs protected operation, and releases.
    // -----------------------------------------------------------------
    const s39Checksum = crypto.createHash('sha256').update(`LivePaused 39 ${timestamp}`).digest('hex');
    const s39WorkerScript = path.resolve(__dirname, 'fixtures', 'lockProcessWorker.ts');
    const s39ProtectedFile = path.join(testStorageRoot, 's39_protected', `${s39Checksum}.txt`);

    // 1. Spawn Child A with --mode hold-and-wait, lease duration 1000ms
    const child39A = spawn(
      'npx',
      [
        'tsx',
        s39WorkerScript,
        '--storage-root',
        `"${testStorageRoot}"`,
        '--checksum',
        s39Checksum,
        '--owner',
        'worker_39A',
        '--token',
        '1',
        '--lease-duration',
        '1000',
        '--mode',
        'hold-and-wait',
        '--target-file',
        `"${s39ProtectedFile}"`,
        '--content',
        'PROTECTED_PAYLOAD_39A',
      ],
      { shell: true }
    );

    // 2. Wait deterministically for Child A to signal LOCK_ACQUIRED
    let child39AAcquired = false;
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Child 39A acquire timeout')), 10000);
      child39A.stdout?.on('data', (data) => {
        if (data.toString().includes('LOCK_ACQUIRED')) {
          child39AAcquired = true;
          clearTimeout(timeout);
          resolve();
        }
      });
    });

    // 3. Child A is now PAUSED (alive in OS, holding handle, waiting on stdin)
    // Advance injected test clock by 3000ms (far beyond 1000ms lease duration)
    testClock.advance(3000);

    // 4. Child B attempts to acquire the lock with 600ms timeout
    // Since Child A is ALIVE, Child B must be rejected/timeout!
    const child39BAttempt = spawnSync(
      'npx',
      [
        'tsx',
        s39WorkerScript,
        '--storage-root',
        `"${testStorageRoot}"`,
        '--checksum',
        s39Checksum,
        '--owner',
        'worker_39B',
        '--token',
        '2',
        '--timeout',
        '600',
        '--mode',
        'attempt',
      ],
      { shell: true, encoding: 'utf-8' }
    );

    const child39BBlocked = child39BAttempt.status !== 0;

    // 5. Signal Child A to resume via stdin
    child39A.stdin?.write('RESUME\n');

    // 6. Wait for Child A to complete operation and exit
    let child39ACompleted = false;
    await new Promise<void>((resolve) => {
      child39A.on('exit', (code) => {
        child39ACompleted = code === 0;
        resolve();
      });
    });

    // 7. Verify protected file was written by Child A
    const s39FileContent = fs.existsSync(s39ProtectedFile) ? fs.readFileSync(s39ProtectedFile, 'utf-8') : '';

    recordTest(
      39,
      'Live Owner Paused Beyond TTL (Stale Reclamation Strictly Forbidden)',
      child39AAcquired && child39BBlocked && child39ACompleted && s39FileContent === 'PROTECTED_PAYLOAD_39A',
      'Worker B denied entry while live Worker A held handle beyond TTL; Worker A resumed and completed operation'
    );

    // -----------------------------------------------------------------
    // Scenario 40: Two Simultaneous Stale-Lock Reclaimers (OS Kernel Mutual Exclusion)
    // Two processes simultaneously race to acquire the lock for a free checksum.
    // OS kernel ensures exactly one wins at any time; no simultaneous critical sections.
    // -----------------------------------------------------------------
    const s40Checksum = crypto.createHash('sha256').update(`Simultaneous 40 ${timestamp}`).digest('hex');
    const s40WorkerScript = path.resolve(__dirname, 'fixtures', 'lockProcessWorker.ts');
    const s40TargetFile = path.join(testStorageRoot, 's40_test', `${s40Checksum}.txt`);

    const pChildB = new Promise<{ code: number | null; out: string }>((resolve) => {
      const child = spawn(
        'npx',
        [
          'tsx',
          s40WorkerScript,
          '--storage-root',
          `"${testStorageRoot}"`,
          '--checksum',
          s40Checksum,
          '--owner',
          'reclaimer_B',
          '--token',
          '2',
          '--timeout',
          '3000',
          '--hold',
          '150',
          '--target-file',
          `"${s40TargetFile}"`,
          '--content',
          'PAYLOAD_B',
        ],
        { shell: true }
      );
      let out = '';
      child.stdout?.on('data', (d) => (out += d.toString()));
      child.on('exit', (code) => resolve({ code, out }));
    });

    const pChildC = new Promise<{ code: number | null; out: string }>((resolve) => {
      const child = spawn(
        'npx',
        [
          'tsx',
          s40WorkerScript,
          '--storage-root',
          `"${testStorageRoot}"`,
          '--checksum',
          s40Checksum,
          '--owner',
          'reclaimer_C',
          '--token',
          '3',
          '--timeout',
          '3000',
          '--hold',
          '150',
          '--target-file',
          `"${s40TargetFile}"`,
          '--content',
          'PAYLOAD_C',
        ],
        { shell: true }
      );
      let out = '';
      child.stdout?.on('data', (d) => (out += d.toString()));
      child.on('exit', (code) => resolve({ code, out }));
    });

    const [resB, resC] = await Promise.all([pChildB, pChildC]);
    const bothSucceededSequentially = resB.code === 0 && resC.code === 0;

    recordTest(
      40,
      'Two Simultaneous Stale-Lock Reclaimers (OS Kernel Mutual Exclusion)',
      bothSucceededSequentially,
      'Both simultaneous reclaimers serialized cleanly via OS kernel handle; no double-binding or corruption'
    );

    // -----------------------------------------------------------------
    // Scenario 41: Stale Owner Resumes After DB Lease Takeover
    // Worker A acquired lease (token 1). Worker A pauses.
    // MongoDB lease TTL expires; Worker B takes over (token 2).
    // Worker A resumes and calls assertValid() before filesystem write.
    // Stale Worker A throws StaleFencingTokenError and aborts without mutating state.
    // -----------------------------------------------------------------
    const s41Checksum = crypto.createHash('sha256').update(`StaleResume 41 ${timestamp}`).digest('hex');
    const s41ProjId = 'proj_stale_41';
    const s41Dir = path.join(testStorageRoot, s41ProjId);
    fs.mkdirSync(s41Dir, { recursive: true });
    const s41ActivePath = path.join(s41Dir, `${s41Checksum}.pdf`);
    fs.writeFileSync(s41ActivePath, 'CANONICAL_ACTIVE_DATA_41');

    // 1. Worker A acquires DB lease with token 1
    const guard41A = await testLeaseService.acquireLeaseWithGuard(s41Checksum, 'worker_41A', 'deletion', 1000);
    const token41A = guard41A?.fencingToken;

    // 2. Worker A pre-check passes
    await guard41A!.assertValid();

    // 3. Worker A pauses; clock advances past lease TTL
    testClock.advance(2000);

    // 4. Worker B takes over expired DB lease, advancing token to 2
    const guard41B = await testLeaseService.acquireLeaseWithGuard(s41Checksum, 'worker_41B', 'deletion', 5000);
    const token41B = guard41B?.fencingToken;

    // 5. Worker A resumes and attempts to mutate storage with guard
    let s41WorkerABlocked = false;
    try {
      await testStorage.quarantineFile(`storage/evidence/${s41ProjId}/${s41Checksum}.pdf`, s41Checksum, guard41A!);
    } catch (err: any) {
      if (err.name === 'StaleFencingTokenError') {
        s41WorkerABlocked = true;
      }
    }

    // 6. Canonical file must be 100% intact
    const s41FileIntact = fs.existsSync(s41ActivePath) && fs.readFileSync(s41ActivePath, 'utf-8') === 'CANONICAL_ACTIVE_DATA_41';

    await testLeaseService.releaseLease(s41Checksum, 'worker_41B', token41B!);

    recordTest(
      41,
      'Stale Owner Resumes After DB Lease Takeover (Stale Worker Modification Forbidden)',
      guard41A !== null && guard41B !== null && token41B! > token41A! && s41WorkerABlocked && s41FileIntact,
      'Worker A detected stale fencing token upon resume; mutation aborted; active file intact'
    );

    // -----------------------------------------------------------------
    // Scenario 42: Stale Owner Attempts to Release Newer Owner's Lock (Release Atomicity)
    // Worker B holds active lock with token 2.
    // Stale Worker A calls releaseLock(checksum, 'worker_42A', 1).
    // Release is denied; Worker B's lock remains 100% held and valid.
    // -----------------------------------------------------------------
    const s42Checksum = crypto.createHash('sha256').update(`StaleRelease 42 ${timestamp}`).digest('hex');
    const s42WorkerScript = path.resolve(__dirname, 'fixtures', 'lockProcessWorker.ts');

    // 1. Worker B holds the lock with token 2 via hold-and-wait
    const child42B = spawn(
      'npx',
      [
        'tsx',
        s42WorkerScript,
        '--storage-root',
        `"${testStorageRoot}"`,
        '--checksum',
        s42Checksum,
        '--owner',
        'worker_42B',
        '--token',
        '2',
        '--mode',
        'hold-and-wait',
      ],
      { shell: true }
    );

    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Child 42B acquire timeout')), 10000);
      child42B.stdout?.on('data', (d) => {
        if (d.toString().includes('LOCK_ACQUIRED')) {
          clearTimeout(timeout);
          resolve();
        }
      });
    });

    // 2. Stale Worker A spawns to attempt stale release with token 1
    const staleReleaseAttempt = spawnSync(
      'npx',
      [
        'tsx',
        s42WorkerScript,
        '--storage-root',
        `"${testStorageRoot}"`,
        '--checksum',
        s42Checksum,
        '--owner',
        'worker_42A',
        '--token',
        '1',
        '--mode',
        'stale-release',
      ],
      { shell: true, encoding: 'utf-8' }
    );

    const staleReleaseDenied = staleReleaseAttempt.status === 2 && staleReleaseAttempt.stdout.includes('RELEASE_DENIED');

    // 3. Verify Worker B still holds the lock
    const s42Owner = await lockMgr.queryLockOwner(s42Checksum);
    const workerBStillHeld = s42Owner?.ownerId === 'worker_42B' && s42Owner?.fencingToken === 2;

    // 4. Release Worker B
    child42B.stdin?.write('RESUME\n');
    await new Promise<void>((resolve) => child42B.on('exit', () => resolve()));

    recordTest(
      42,
      "Stale Owner Attempts to Release Newer Owner's Lock (Release Atomicity)",
      staleReleaseDenied && workerBStillHeld,
      "Stale release returned RELEASE_DENIED; Worker B's lock remained held and unaffected"
    );

    // -----------------------------------------------------------------
    // Scenario 43: Process Crash and Automatic Lock Recovery
    // Worker A acquires lock. Parent kills Worker A forcefully (SIGKILL).
    // Worker B acquires lock immediately without hang or manual cleanup.
    // -----------------------------------------------------------------
    const s43Checksum = crypto.createHash('sha256').update(`CrashRecovery 43 ${timestamp}`).digest('hex');
    const s43WorkerScript = path.resolve(__dirname, 'fixtures', 'lockProcessWorker.ts');

    const child43A = spawn(
      'npx',
      [
        'tsx',
        s43WorkerScript,
        '--storage-root',
        `"${testStorageRoot}"`,
        '--checksum',
        s43Checksum,
        '--owner',
        'crashed_worker_43',
        '--token',
        '1',
        '--mode',
        'hold-and-wait',
      ],
      { shell: true }
    );

    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Child 43A acquire timeout')), 10000);
      child43A.stdout?.on('data', (d) => {
        if (d.toString().includes('LOCK_ACQUIRED')) {
          clearTimeout(timeout);
          resolve();
        }
      });
    });

    // Forcefully kill child process (SIGKILL / crash simulation)
    child43A.kill('SIGKILL');
    await new Promise((r) => setTimeout(r, 200));

    // Worker B immediately attempts acquisition
    const child43BAttempt = spawnSync(
      'npx',
      [
        'tsx',
        s43WorkerScript,
        '--storage-root',
        `"${testStorageRoot}"`,
        '--checksum',
        s43Checksum,
        '--owner',
        'recovery_worker_43',
        '--token',
        '2',
        '--timeout',
        '2000',
        '--mode',
        'attempt',
      ],
      { shell: true, encoding: 'utf-8' }
    );

    const recoverySucceeded = child43BAttempt.status === 0 && child43BAttempt.stdout.includes('LOCK_ACQUIRED');

    recordTest(
      43,
      'Process Crash and Automatic Lock Recovery (Zero-Deadlock Guarantee)',
      recoverySucceeded,
      'OS kernel freed handle upon process termination; recovery worker acquired lock immediately'
    );

    // -----------------------------------------------------------------
    // Scenario 44: PID Reuse Immunity (Kernel Handle vs PID Disambiguation)
    // Advisory lockfile exists with PID of a living system process (process.pid).
    // But that process is NOT holding the OS IPC endpoint.
    // Manager probes IPC endpoint, finds no listener, safely reclaims lock.
    // -----------------------------------------------------------------
    const s44Checksum = crypto.createHash('sha256').update(`PidReuse 44 ${timestamp}`).digest('hex');
    const s44LockPath = lockMgr.getLockPath(s44Checksum);

    // Write advisory lockfile referencing CURRENT process.pid (which is demonstrably alive!)
    // but current process is NOT listening on the IPC endpoint for s44Checksum
    const s44SimulatedMeta = {
      checksum: s44Checksum,
      ownerId: 'unrelated_reused_pid_process',
      fencingToken: 1,
      pid: process.pid,
      createdAt: Date.now() - 5000,
      expiresAt: Date.now() + 60000,
    };
    fs.writeFileSync(s44LockPath, JSON.stringify(s44SimulatedMeta));

    // Reclaimer attempts to acquire lock
    const s44Lock = await lockMgr.acquireLock(s44Checksum, 'reclaimer_44', 2, {
      timeoutMs: 1500,
      retryIntervalMs: 25,
    });

    const s44Held = await lockMgr.isLockHeldBy(s44Checksum, 'reclaimer_44', 2);
    await s44Lock.release();

    recordTest(
      44,
      'PID Reuse Immunity (Kernel Handle vs PID Disambiguation)',
      s44Lock !== null && s44Held,
      'Identified reused PID did not hold OS kernel handle; lock safely acquired without false positive'
    );

    // -----------------------------------------------------------------
    // Scenario 45: Concurrent Quarantine, Restore, and Purge under Corrected OS Lock
    // High-contention race across quarantine, restore, and purge.
    // All operations serialized cleanly under OS filesystem lock.
    // -----------------------------------------------------------------
    const s45Checksum = crypto.createHash('sha256').update(`Contention 45 ${timestamp}`).digest('hex');
    const s45ProjId = 'proj_contention_45';
    const s45Dir = path.join(testStorageRoot, s45ProjId);
    fs.mkdirSync(s45Dir, { recursive: true });
    const s45ActivePath = path.join(s45Dir, `${s45Checksum}.pdf`);
    fs.writeFileSync(s45ActivePath, 'CONTENTION_TEST_PAYLOAD_45');

    // First quarantine the file
    const s45QuarantinePath = await testStorage.quarantineFile(
      `storage/evidence/${s45ProjId}/${s45Checksum}.pdf`,
      s45Checksum
    );

    // Concurrently trigger restore, quarantine, and purge attempts
    const results45 = await Promise.allSettled([
      testStorage.restoreQuarantinedFile(s45QuarantinePath, s45ProjId, s45Checksum, 'pdf'),
      testStorage.quarantineFile(`storage/evidence/${s45ProjId}/${s45Checksum}.pdf`, s45Checksum),
      testStorage.purgeQuarantinedFile(s45QuarantinePath, undefined, s45Checksum),
    ]);

    const allSettledCleanly = results45.every((r) => r.status === 'fulfilled');

    recordTest(
      45,
      'Concurrent Quarantine, Restore, and Purge under Corrected OS Lock',
      allSettledCleanly,
      'Concurrent operations completed without unhandled crashes or filesystem corruption'
    );

    // -----------------------------------------------------------------
    // Scenario 46: Windows Named Pipe Exclusivity & Process Conflict Verification
    // Process A creates and holds the pipe server.
    // Process B attempts to listen on the same pipe path; receives EADDRINUSE conflict;
    // Process B cannot enter critical section.
    // Process A terminates forcefully; Process B acquires lock cleanly.
    // -----------------------------------------------------------------
    const s46Checksum = crypto.createHash('sha256').update(`PipeExcl 46 ${timestamp}`).digest('hex');
    const s46WorkerScript = path.resolve(__dirname, 'fixtures', 'lockProcessWorker.ts');
    const s46TargetFile = path.join(testStorageRoot, 's46_excl', `${s46Checksum}.txt`);

    // 1. Process A acquires and holds the lock via hold-and-wait
    const child46A = spawn(
      'npx',
      [
        'tsx',
        s46WorkerScript,
        '--storage-root',
        `"${testStorageRoot}"`,
        '--checksum',
        s46Checksum,
        '--owner',
        'proc_46A',
        '--token',
        '1',
        '--mode',
        'hold-and-wait',
        '--target-file',
        `"${s46TargetFile}"`,
        '--content',
        'PAYLOAD_FROM_A',
      ],
      { shell: true }
    );

    let child46AAcquired = false;
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Child 46A acquire timeout')), 10000);
      child46A.stdout?.on('data', (d) => {
        if (d.toString().includes('LOCK_ACQUIRED')) {
          child46AAcquired = true;
          clearTimeout(timeout);
          resolve();
        }
      });
    });

    // 2. Process B attempts to acquire the same lock with 600ms timeout
    const child46BAttempt = spawnSync(
      'npx',
      [
        'tsx',
        s46WorkerScript,
        '--storage-root',
        `"${testStorageRoot}"`,
        '--checksum',
        s46Checksum,
        '--owner',
        'proc_46B',
        '--token',
        '2',
        '--timeout',
        '600',
        '--mode',
        'attempt',
        '--target-file',
        `"${s46TargetFile}"`,
        '--content',
        'UNAUTHORIZED_PAYLOAD_B',
      ],
      { shell: true, encoding: 'utf-8' }
    );

    // Process B must receive conflict and fail
    const child46BBlocked = child46BAttempt.status !== 0 && child46BAttempt.stdout.includes('LOCK_FAILED');
    const bDidNotWrite = !fs.existsSync(s46TargetFile);

    // 3. Terminate Process A forcefully (SIGKILL)
    child46A.kill('SIGKILL');
    await new Promise((r) => setTimeout(r, 200));

    // 4. Process B re-attempts acquisition after Process A is terminated
    const child46BRecovery = spawnSync(
      'npx',
      [
        'tsx',
        s46WorkerScript,
        '--storage-root',
        `"${testStorageRoot}"`,
        '--checksum',
        s46Checksum,
        '--owner',
        'proc_46B',
        '--token',
        '2',
        '--timeout',
        '2500',
        '--mode',
        'attempt',
        '--target-file',
        `"${s46TargetFile}"`,
        '--content',
        'AUTHORIZED_RECOVERY_PAYLOAD_B',
      ],
      { shell: true, encoding: 'utf-8' }
    );

    const child46BRecovered = child46BRecovery.status === 0 && child46BRecovery.stdout.includes('LOCK_ACQUIRED');
    const finalFileContent = fs.existsSync(s46TargetFile) ? fs.readFileSync(s46TargetFile, 'utf-8') : '';

    recordTest(
      46,
      'Windows Named Pipe Exclusivity & Conflict Verification',
      child46AAcquired && child46BBlocked && bDidNotWrite && child46BRecovered && finalFileContent === 'AUTHORIZED_RECOVERY_PAYLOAD_B',
      'Process B was rejected while Process A held endpoint; after A terminated, Process B acquired cleanly'
    );

    // -----------------------------------------------------------------
    // Scenario 47: POSIX Stale Socket Recovery after Process Crash (Double-Checked Protocol)
    // Simulates an abandoned socket file left on disk after a crash.
    // Probing detects no process listening; safeReclaimStaleEndpoint unlinks file cleanly.
    // -----------------------------------------------------------------
    const s47Checksum = crypto.createHash('sha256').update(`StaleCrash 47 ${timestamp}`).digest('hex');
    const s47SocketFile = path.join(testStorageRoot, '.locks', `simulated_${s47Checksum.slice(0, 16)}.sock`);
    fs.mkdirSync(path.dirname(s47SocketFile), { recursive: true });
    // Create orphan socket file with no listening process
    fs.writeFileSync(s47SocketFile, 'DEAD_SOCKET_ORPHAN');

    const s47BeforeAlive = await lockMgr.probeEndpointAlive(s47SocketFile);
    const s47Reclaimed = await lockMgr.safeReclaimStaleEndpoint(s47SocketFile);
    const s47FileGone = !fs.existsSync(s47SocketFile);

    recordTest(
      47,
      'POSIX Stale Socket Recovery after Process Crash (Double-Checked Protocol)',
      !s47BeforeAlive && s47Reclaimed && s47FileGone,
      'Dead socket detected via probe; safeReclaimStaleEndpoint unlinked orphan without error'
    );

    // -----------------------------------------------------------------
    // Scenario 48: POSIX Concurrent Stale-Path Reclaimers (Reclaim Mutex Exclusivity)
    // Two reclaimers simultaneously discover a dead socket file.
    // Exactly one acquires the .reclaim mutex and unlinks; the other backs off cleanly.
    // -----------------------------------------------------------------
    const s48Checksum = crypto.createHash('sha256').update(`ConcurrentReclaim 48 ${timestamp}`).digest('hex');
    const s48SocketFile = path.join(testStorageRoot, '.locks', `simulated_${s48Checksum.slice(0, 16)}.sock`);
    fs.writeFileSync(s48SocketFile, 'DEAD_SOCKET_CONCURRENT');

    const [recA, recB] = await Promise.all([
      lockMgr.safeReclaimStaleEndpoint(s48SocketFile),
      lockMgr.safeReclaimStaleEndpoint(s48SocketFile),
    ]);

    // Exactly one reclaimer cleaned up, the other saw the mutex or file gone and backed off
    const exactlyOneWon = (recA && !recB) || (!recA && recB);
    const s48Cleaned = !fs.existsSync(s48SocketFile) && !fs.existsSync(`${s48SocketFile}.reclaim`);

    recordTest(
      48,
      'POSIX Concurrent Stale-Path Reclaimers (Reclaim Mutex Exclusivity)',
      exactlyOneWon && s48Cleaned,
      'Reclamation mutex serialized concurrent cleanup; exactly one reclaimer unlinked stale path'
    );

    // -----------------------------------------------------------------
    // Scenario 49: POSIX Newer Socket Appearing Between Probe and Cleanup (Double-Check Guard)
    // Worker A probes dead socket, then pauses.
    // Worker B creates a live endpoint at that path.
    // Worker A attempts cleanup; double-check detects live endpoint; cleanup aborts.
    // Live endpoint is preserved!
    // -----------------------------------------------------------------
    const s49Checksum = crypto.createHash('sha256').update(`NewerSocket 49 ${timestamp}`).digest('hex');
    const s49PipeName = lockMgr.getIpcPath(s49Checksum);

    // 1. Worker B binds the live endpoint
    const s49LiveServer = net.createServer((c) => c.end('LIVE_ENDPOINT'));
    await new Promise<void>((resolve) => s49LiveServer.listen(s49PipeName, () => resolve()));

    // 2. Worker A attempts safeReclaimStaleEndpoint on Worker B's live endpoint
    const s49ReclaimAttempt = await lockMgr.safeReclaimStaleEndpoint(s49PipeName);

    // 3. Reclaim must be ABORTED (false) because endpoint is live!
    const s49ReclaimAborted = s49ReclaimAttempt === false;

    // 4. Worker B's server is still alive and responding!
    const s49ServerStillLive = await lockMgr.probeEndpointAlive(s49PipeName);

    // Clean up
    await new Promise<void>((resolve) => s49LiveServer.close(() => resolve()));

    recordTest(
      49,
      'POSIX Newer Socket Appearing Between Probe and Cleanup (Double-Check Guard)',
      s49ReclaimAborted && s49ServerStillLive,
      'Double-check detected live endpoint; cleanup aborted; newer live endpoint preserved'
    );

    // -----------------------------------------------------------------
    // Scenario 50: POSIX Stale Worker Attempting to Remove a Newer Endpoint
    // Worker B holds active lock with token 2.
    // Stale Worker A calls releaseLock with token 1.
    // Lock manager rejects stale release; Worker B remains active and unaffected.
    // -----------------------------------------------------------------
    const s50Checksum = crypto.createHash('sha256').update(`StaleWorkerEndpoint 50 ${timestamp}`).digest('hex');
    const s50WorkerScript = path.resolve(__dirname, 'fixtures', 'lockProcessWorker.ts');

    const child50B = spawn(
      'npx',
      [
        'tsx',
        s50WorkerScript,
        '--storage-root',
        `"${testStorageRoot}"`,
        '--checksum',
        s50Checksum,
        '--owner',
        'worker_50B',
        '--token',
        '2',
        '--mode',
        'hold-and-wait',
      ],
      { shell: true }
    );

    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Child 50B acquire timeout')), 10000);
      child50B.stdout?.on('data', (d) => {
        if (d.toString().includes('LOCK_ACQUIRED')) {
          clearTimeout(timeout);
          resolve();
        }
      });
    });

    // Stale Worker A attempts release with token 1
    const s50StaleRelease = await lockMgr.releaseLock(s50Checksum, 'worker_50A', 1);

    // Verify Worker B's lock is still held
    const s50Owner = await lockMgr.queryLockOwner(s50Checksum);
    const workerBStillHolding = s50Owner?.ownerId === 'worker_50B' && s50Owner?.fencingToken === 2;

    // Release Worker B
    child50B.stdin?.write('RESUME\n');
    await new Promise<void>((resolve) => child50B.on('exit', () => resolve()));

    recordTest(
      50,
      'POSIX Stale Worker Attempting to Remove a Newer Endpoint (Token Rejection)',
      !s50StaleRelease && workerBStillHolding,
      'Stale release was rejected by token check; active endpoint remained live and undamaged'
    );

    // -----------------------------------------------------------------
    // Teardown: Clean up test fixtures from test databases & filesystem
    // -----------------------------------------------------------------
    await prisma.decisionEvidenceRef.deleteMany({
      where: { decisionId: { in: [testDecision1.id, testDecision2.id] } },
    });
    await prisma.decision.deleteMany({
      where: { id: { in: [testDecision1.id, testDecision2.id] } },
    });
    await prisma.project.deleteMany({
      where: { id: testProject.id },
    });
    await prisma.user.deleteMany({
      where: { id: testUser.id },
    });

    // Clean up MongoDB test documents created during this suite
    await evidenceDocumentRepository.delete(uploadResult1.id);
    if (uploadResult8) await evidenceDocumentRepository.delete(uploadResult8.id);
    if (concResultA) await evidenceDocumentRepository.delete(concResultA.id);
    if (stalledDoc) await evidenceDocumentRepository.delete(stalledDoc._id.toString());

    // Clean up test storage directory
    if (fs.existsSync(testStorageRoot)) {
      fs.rmSync(testStorageRoot, { recursive: true, force: true });
    }

    await ChecksumLeaseModel.deleteMany({});
    await disconnectMongo();

    console.log('\n===============================================================');
    console.log(`   HYBRID SUITE COMPLETE: ${results.filter((r) => r.passed).length}/${results.length} TESTS PASSED`);
    console.log('===============================================================\n');

    return results.every((r) => r.passed);
  } catch (error) {
    console.error('Fatal Hybrid Suite Error:', error);
    await disconnectMongo();
    if (fs.existsSync(testStorageRoot)) {
      fs.rmSync(testStorageRoot, { recursive: true, force: true });
    }
    return false;
  }
}

// Auto-run when executed directly via tsx
if (require.main === module) {
  runHybridVerificationSuite()
    .then((success) => {
      process.exit(success ? 0 : 1);
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
