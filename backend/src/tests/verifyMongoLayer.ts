/**
 * CAUSECHAIN - Phase 3.2.2 MongoDB + Mongoose Verification Suite
 * Executes real operations against MongoDB 8.0 on ISOLATED TEST DATABASE (causechain_test).
 */

import { connectMongo, disconnectMongo } from '../config/mongo';
import mongoose from 'mongoose';
import {
  evidenceDocumentRepository,
  telemetrySnapshotRepository,
  aiAgentRunRepository,
  forensicEventRepository,
} from '../repositories/mongo';
import { EvidenceDocumentModel } from '../models/evidenceDocument.model';
import { TelemetrySnapshotModel } from '../models/telemetrySnapshot.model';
import { AIAgentRunModel } from '../models/aiAgentRun.model';
import { ForensicEventModel } from '../models/forensicEvent.model';

interface TestResult {
  step: string;
  passed: boolean;
  details?: string;
}

const results: TestResult[] = [];

function recordTest(step: string, passed: boolean, details?: string) {
  results.push({ step, passed, details });
  const status = passed ? '✅ PASS' : '❌ FAIL';
  console.log(`${status} - ${step}${details ? ` (${details})` : ''}`);
}

export async function runMongoVerificationSuite(): Promise<boolean> {
  console.log('\n===============================================================');
  console.log('   CAUSECHAIN PHASE 3.2.2: MONGODB + MONGOOSE VERIFICATION    ');
  console.log('===============================================================\n');

  try {
    // -------------------------------------------------------------
    // Test 1 & 2: MongoDB Connectivity & Strict Database Isolation
    // -------------------------------------------------------------
    await connectMongo();
    const activeDbName = mongoose.connection.name;

    if (activeDbName !== 'causechain_test') {
      throw new Error(
        `FATAL ISOLATION VIOLATION: Test runner connected to MongoDB '${activeDbName}', NOT 'causechain_test'. Aborting to protect dev data.`
      );
    }
    recordTest(
      'MongoDB Connectivity & Database Isolation',
      mongoose.connection.readyState === 1 && activeDbName === 'causechain_test',
      `Target database: "${activeDbName}", State: ${mongoose.connection.readyState} (Connected)`
    );

    // Ensure all model indexes are built before executing index tests
    await Promise.all([
      EvidenceDocumentModel.init(),
      TelemetrySnapshotModel.init(),
      AIAgentRunModel.init(),
      ForensicEventModel.init(),
    ]);
    recordTest('Model Index Initialization', true, 'All Mongoose collection indexes verified and synced');

    // -------------------------------------------------------------
    // Test 3: Evidence Document Creation and Retrieval
    // -------------------------------------------------------------
    const testChecksum = '8f9a2b4c6d8e0f1a3b5c7d9e1f3a5b7c9d1e3f5a7b9c1d3e5f7a9b1c3d5e7f9a';
    const fakeProjectId = 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11';
    const fakeDecisionId = 'b1eebc99-9c0b-4ef8-bb6d-6bb9bd380a22';

    const evidenceDoc = await evidenceDocumentRepository.create({
      title: 'PostgreSQL 16 HNSW Vector Index Benchmarks',
      file_name: 'benchmark_pgvector_v16_loadtest.pdf',
      file_size_bytes: 4194304,
      mime_type: 'application/pdf',
      storage_path: `storage/evidence/${fakeProjectId}/benchmark_pgvector_v16.pdf`,
      checksum_sha256: testChecksum,
      type: 'benchmark',
      verification_status: 'verified',
      ingestion_status: 'active',
      confidence_score: 96,
      summary: 'Empirical load test documenting 4.2ms p99 vector retrieval under 25,000 concurrent requests.',
      extracted_content: {
        raw_text: 'Load test results indicate HNSW index parameters m=16, ef_construction=64 yield optimal latency.',
        key_metrics: {
          p99_latency_ms: 4.2,
          concurrent_workers: 25000,
          peak_memory_mb: 5200,
        },
        cited_clauses: ['Section 4.1: Vector distance calculations remained lock-free during concurrent updates.'],
      },
      linked_decisions: [fakeDecisionId],
      project_id: fakeProjectId,
      uploaded_by: {
        user_id: 'c2eebc99-9c0b-4ef8-bb6d-6bb9bd380a33',
        name: 'Elena Rostova',
        email: 'elena.rostova@causechain.internal',
      },
    });

    const fetchedDoc = await evidenceDocumentRepository.findById(evidenceDoc._id.toString());
    recordTest(
      'Evidence Document Creation & Retrieval',
      !!fetchedDoc && fetchedDoc.title === evidenceDoc.title,
      `Created ObjectId: ${evidenceDoc._id}, Checksum: ${evidenceDoc.checksum_sha256.substring(0, 16)}...`
    );

    // -------------------------------------------------------------
    // Test 4: Unique Checksum Index Enforcement
    // -------------------------------------------------------------
    let uniqueChecksumEnforced = false;
    try {
      await evidenceDocumentRepository.create({
        title: 'Duplicate Checksum Document',
        file_name: 'duplicate.pdf',
        file_size_bytes: 1024,
        mime_type: 'application/pdf',
        storage_path: 'storage/evidence/duplicate.pdf',
        checksum_sha256: testChecksum, // DUPLICATE CHECKSUM
        type: 'benchmark',
        summary: 'Will fail due to duplicate checksum index',
        linked_decisions: [fakeDecisionId],
        project_id: fakeProjectId,
        uploaded_by: {
          user_id: 'c2eebc99-9c0b-4ef8-bb6d-6bb9bd380a33',
          name: 'Elena Rostova',
          email: 'elena.rostova@causechain.internal',
        },
      });
    } catch (err: any) {
      if (err.code === 11000 || err.name === 'MongoServerError') {
        uniqueChecksumEnforced = true;
      }
    }
    recordTest(
      'Unique Checksum Index Enforcement (E11000)',
      uniqueChecksumEnforced,
      'Duplicate checksum rejected by MongoDB unique index'
    );

    // -------------------------------------------------------------
    // Test 5: Full-Text Search Index
    // -------------------------------------------------------------
    const searchResults = await evidenceDocumentRepository.findMany({
      search: 'HNSW parameters',
      projectId: fakeProjectId,
    });
    recordTest(
      'Full-Text Search Index ($text match)',
      searchResults.documents.length > 0 && searchResults.documents[0].id === evidenceDoc.id,
      `Matched ${searchResults.documents.length} document(s) via text index`
    );

    // -------------------------------------------------------------
    // Test 6: Telemetry Insertion and Aggregation Pipeline
    // -------------------------------------------------------------
    const tel1 = await telemetrySnapshotRepository.create({
      snapshot_id: `SNAP-${Date.now()}-1`,
      service_name: 'vector-audit-indexer',
      cluster_region: 'us-east-1',
      environment: 'benchmark',
      start_time: new Date(Date.now() - 3600000),
      end_time: new Date(),
      metrics: {
        p50_latency_ms: 1.2,
        p95_latency_ms: 3.5,
        p99_latency_ms: 5.8,
        throughput_rps: 12000,
        error_rate_pct: 0.01,
        cpu_utilization_pct: 42.5,
        memory_used_bytes: 3221225472,
      },
      linked_decision_id: fakeDecisionId,
    });

    const tel2 = await telemetrySnapshotRepository.create({
      snapshot_id: `SNAP-${Date.now()}-2`,
      service_name: 'vector-audit-indexer',
      cluster_region: 'us-east-1',
      environment: 'benchmark',
      start_time: new Date(Date.now() - 7200000),
      end_time: new Date(Date.now() - 3600000),
      metrics: {
        p50_latency_ms: 1.4,
        p95_latency_ms: 3.9,
        p99_latency_ms: 6.4,
        throughput_rps: 11500,
        error_rate_pct: 0.02,
        cpu_utilization_pct: 45.0,
        memory_used_bytes: 3435973836,
      },
      linked_decision_id: fakeDecisionId,
    });

    const telemetryAggregation =
      await telemetrySnapshotRepository.getLatencyDistributionAggregation(fakeDecisionId);
    const aggregationValid =
      !!telemetryAggregation &&
      telemetryAggregation.snapshot_count === 2 &&
      telemetryAggregation.avg_p99_latency === 6.1 &&
      telemetryAggregation.max_p99_latency === 6.4;

    recordTest(
      'Telemetry Insertion & Multi-Stage Aggregation Pipeline',
      aggregationValid,
      `Computed Avg p99: ${telemetryAggregation?.avg_p99_latency}ms, Max p99: ${telemetryAggregation?.max_p99_latency}ms across ${telemetryAggregation?.snapshot_count} snapshots`
    );

    // -------------------------------------------------------------
    // Test 7 & 8: AI Agent Run Creation & Immutability Enforcement
    // -------------------------------------------------------------
    const testSessionId = `COUNCIL-SESSION-${Date.now()}`;
    const aiRun = await aiAgentRunRepository.create({
      decision_id: fakeDecisionId,
      project_id: fakeProjectId,
      session_id: testSessionId,
      prompt_input: 'Assess feasibility of local HNSW pgvector indexing versus Pinecone SaaS.',
      deliberation_status: 'completed',
      total_tokens_consumed: 14500,
      total_execution_ms: 3200,
      agents_participated: ['historian', 'evidence_analyst', 'risk_analyst', 'strategist'],
      findings: [
        {
          agent_role: 'historian',
          agent_name: 'Chronos',
          headline: 'Previous vector migration failed due to Schrems II compliance violation',
          type: 'historical_context',
          severity: 'warning',
          content: 'In 2024, our incident log reveals managed Pinecone incurred customer audit warnings.',
          citations: ['INC-2024-06: Compliance alert on EU customer vector residency'],
          confidence_score: 95,
        },
        {
          agent_role: 'risk_analyst',
          agent_name: 'Sentron',
          headline: 'Vacuum autovacuum lock contention risk is manageable under partitioning',
          type: 'risk_warning',
          severity: 'info',
          content: 'Partitioning monthly tables prevents full-table autovacuum locks during indexing.',
          citations: ['RFC-412: HNSW Sharding Strategy'],
          confidence_score: 91,
        },
      ],
      synthesis_summary: 'Consensus reached: Local pgvector is viable and preserves data sovereignty.',
      integrity_hash: 'd2c5e7b1a4f8...hash',
    });

    recordTest(
      'AI Agent Deliberation Run Creation',
      !!aiRun._id && aiRun.agents_participated.length === 4,
      `Session: ${aiRun.session_id}, Agents: ${aiRun.agents_participated.join(', ')}`
    );

    // Immutability Check: verify application-level contract throws error on mutation attempt
    let immutabilityProtected = false;
    try {
      await aiAgentRunRepository.updateCompletedRun();
    } catch (err: any) {
      if (err.message.includes('Immutability Violation')) {
        immutabilityProtected = true;
      }
    }
    recordTest(
      'AI Agent Run Immutability Contract',
      immutabilityProtected,
      'Application layer strictly rejected modification of completed AI session'
    );

    // -------------------------------------------------------------
    // Test 9 & 10: Forensic Event Insertion & Append-Only Contract
    // -------------------------------------------------------------
    const forensicEvent = await forensicEventRepository.create({
      event_type: 'git_commit_blame_excavated',
      source_system: 'github',
      project_id: fakeProjectId,
      decision_id: fakeDecisionId,
      payload: {
        commit_sha: '7a94b5c89f12',
        commit_message: 'revert: remove pinecone client due to compliance violation',
        author: 'Elena Rostova',
        timestamp: '2024-06-18T10:14:22Z',
      },
    });

    recordTest(
      'Forensic Event Insertion',
      !!forensicEvent._id && forensicEvent.event_type === 'git_commit_blame_excavated',
      `Event ID: ${forensicEvent._id}, Source: ${forensicEvent.source_system}`
    );

    // Append-only contract: verify updates and deletions are rejected
    let updateBlocked = false;
    let deleteBlocked = false;
    try {
      await forensicEventRepository.update();
    } catch (err: any) {
      if (err.message.includes('Immutability Violation')) {
        updateBlocked = true;
      }
    }
    try {
      await forensicEventRepository.delete();
    } catch (err: any) {
      if (err.message.includes('Immutability Violation')) {
        deleteBlocked = true;
      }
    }
    recordTest(
      'Forensic Event Append-Only Enforcement',
      updateBlocked && deleteBlocked,
      'Direct updates and deletions permanently disallowed on forensic traces'
    );

    // -------------------------------------------------------------
    // Test 11: Repository Pagination and Filtering
    // -------------------------------------------------------------
    const paginationResult = await evidenceDocumentRepository.findMany({
      projectId: fakeProjectId,
      ingestionStatus: 'active',
      skip: 0,
      limit: 10,
    });
    recordTest(
      'Repository Pagination & Filtering',
      paginationResult.total >= 1 && paginationResult.documents.length >= 1,
      `Returned ${paginationResult.documents.length} of ${paginationResult.total} documents`
    );

    // -------------------------------------------------------------
    // Test 12: Safe Cleanup of Test Artifacts & Graceful Disconnection
    // -------------------------------------------------------------
    // Clean up only the specific records created during this test run
    await evidenceDocumentRepository.delete(evidenceDoc._id.toString());
    await TelemetrySnapshotModel.deleteMany({ _id: { $in: [tel1._id, tel2._id] } });
    await aiAgentRunRepository.deleteBySessionId(testSessionId);
    await forensicEventRepository.deleteByIdForTestCleanup(forensicEvent._id.toString());

    await disconnectMongo();
    recordTest(
      'Safe Teardown & Graceful Disconnection',
      mongoose.connection.readyState === 0,
      'Test records cleanly removed; MongoDB disconnected gracefully'
    );

    console.log('\n===============================================================');
    console.log(`   SUITE COMPLETE: ${results.filter((r) => r.passed).length}/${results.length} TESTS PASSED`);
    console.log('===============================================================\n');

    return results.every((r) => r.passed);
  } catch (error) {
    console.error('Fatal MongoDB Suite Error:', error);
    await disconnectMongo();
    return false;
  }
}

// Auto-run when executed directly via tsx
if (require.main === module) {
  runMongoVerificationSuite()
    .then((success) => {
      process.exit(success ? 0 : 1);
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
