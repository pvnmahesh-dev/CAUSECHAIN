# CAUSECHAIN – MongoDB & Mongoose Implementation Guide

## 1. Executive Summary

This document details the real document database implementation for **CAUSECHAIN: The AI Decision Archaeologist**, completed under **Phase 3.2.2**.

The document architecture leverages **native MongoDB 8.0** with **Mongoose (v8.24.9)** running in Node.js 22 with TypeScript 5.7. It provides high-performance storage and retrieval for semi-structured evidence artifacts, AI Council multi-agent transcripts, time-series telemetry metrics, and immutable forensic event logs.

### Hybrid Architectural Division
- **PostgreSQL 16 (via Prisma v6.4.1)**: Authoritative relational truth for users, authentication tokens, projects, ADR decisions, assumptions, alternatives, causal dependency graph edges, and revision snapshots.
- **MongoDB 8.0 (via Mongoose v8.24.9)**: Specialized document storage for rich metadata, full-text search, multi-agent AI deliberations, time-series telemetry, and append-only forensic event streams.
- **Local Filesystem**: Dedicated physical storage (`storage/evidence/...`) for binary files (PDFs, images, logs), referenced by SHA-256 digests in both MongoDB and PostgreSQL.

---

## 2. Infrastructure & Environment Configuration

| Setting | Value | Description |
| :--- | :--- | :--- |
| **Database Engine** | MongoDB Server 8.0.4 (Windows Native Service) | Enterprise document database |
| **Service Name** | `MongoDB Server (MongoDB)` | Native host service on Windows |
| **Port Binding** | `127.0.0.1:27017` | Bound exclusively to localhost |
| **Development Database** | `causechain_dev` | Isolated development document database |
| **Test Database** | `causechain_test` | Isolated test document database |
| **Mongoose Version** | `8.24.9` | Strongly-typed Mongoose ODM with native TS support |
| **Environment Keys** | `MONGODB_URI`, `TEST_MONGODB_URI` | Configured privately in `backend/.env` (never committed) |

---

## 3. Database Client Architecture (Singleton Pattern)

CAUSECHAIN implements an enterprise-grade singleton connection manager with auto-indexing, connection reuse, server selection timeouts, and environment-aware URI resolution:

```typescript
// backend/src/config/mongo.ts
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

export function getMongoUri(): string {
  if (process.env.NODE_ENV === 'test') {
    return process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/causechain_test';
  }
  return process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/causechain_dev';
}

export async function connectMongo(customUri?: string): Promise<typeof mongoose> {
  const uri = customUri || getMongoUri();

  if (mongoose.connection.readyState === 1) return mongoose;
  if (mongoose.connection.readyState === 2) {
    await new Promise((resolve) => mongoose.connection.once('connected', resolve));
    return mongoose;
  }

  return mongoose.connect(uri, {
    autoIndex: true,
    serverSelectionTimeoutMS: 5000,
  });
}

export async function disconnectMongo(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}
```

### Server & Health Check Integration
1. **Server Lifecycle (`backend/src/server.ts`)**: Initializes both PostgreSQL and MongoDB connections asynchronously upon application startup. Both connections are cleanly terminated via `SIGTERM` and `SIGINT` shutdown hooks.
2. **Health Check Endpoint (`GET /api/health`)**: Reports real-time connection status without breaking the frontend `HealthResponse` contract:
```json
{
  "status": "ok",
  "service": "causechain-backend",
  "timestamp": "2026-11-16T09:38:43.000Z",
  "uptime": 12,
  "environment": "development",
  "databases": {
    "postgres": "connected",
    "mongodb": "connected"
  }
}
```

---

## 4. Implemented Collections & Schemas

All schemas adhere strictly to the approved [DATABASE_SCHEMA.md](file:///c:/Users/testp/Desktop/PROJECTS/CAUSECHAIN/docs/DATABASE_SCHEMA.md):

### 4.1 `evidence_documents` Collection
Stores extracted content and metadata for documents supporting architectural decisions.
- **Model**: `EvidenceDocumentModel` (`backend/src/models/evidenceDocument.model.ts`)
- **Key Fields**:
  - `title`, `file_name`, `file_size_bytes`, `mime_type`, `storage_path`
  - `checksum_sha256` (String, unique)
  - `type` (`benchmark`, `incident_report`, `vendor_spec`, `rfc`, `audit_log`, `other`)
  - `verification_status` (`verified`, `unverified`, `disputed`, `tampered`)
  - `ingestion_status` (`staged`, `active`, `quarantined`, `tombstoned`)
  - `confidence_score` (Number 0-100)
  - `extracted_content`: Subdocument storing `raw_text`, `key_metrics` (arbitrary key-value map), and `cited_clauses` (string array).
  - `linked_decisions`: UUID array referencing PostgreSQL `decisions.id`.
  - `project_id`: UUID referencing PostgreSQL `projects.id`.
  - `uploaded_by`: Subdocument with `user_id`, `name`, `email`.
- **Indexes**:
  - `checksum_sha256`: Unique index enforcing document deduplication across the workspace.
  - `{ linked_decisions: 1, verification_status: 1 }`: Compound index for rapid decision dossier aggregation.
  - `{ ingestion_status: 1, created_at: 1 }`: Janitor compound index for cleaning orphan staged uploads.
  - Full-Text Search index: `{ title: 'text', summary: 'text', 'extracted_content.raw_text': 'text' }` for keyword retrieval across technical content.

### 4.2 `telemetry_snapshots` Collection
Stores operational time-series metric snapshots captured around decision milestones.
- **Model**: `TelemetrySnapshotModel` (`backend/src/models/telemetrySnapshot.model.ts`)
- **Key Fields**:
  - `linked_decision_id`: UUID referencing PostgreSQL `decisions.id`.
  - `service_name`: Microservice identifier (e.g. `order-service`, `vector-retrieval`).
  - `environment`: `production`, `staging`, `canary`, `load_test`.
  - `window_start`, `window_end`: Time window boundaries.
  - `metrics`: Subdocument containing `latency_p50_ms`, `latency_p95_ms`, `latency_p99_ms`, `error_rate_pct`, `throughput_rps`, `cpu_usage_pct`, `memory_usage_mb`, `raw_metrics`.
- **Indexes**:
  - `{ linked_decision_id: 1, created_at: -1 }`: Time-series compound index for decision dossier queries.
  - `{ service_name: 1, environment: 1 }`: Multi-tenant service performance lookup index.

### 4.3 `ai_agent_runs` Collection
Stores structured outputs, intermediate reasoning, and consensus scores from the AI Council.
- **Model**: `AIAgentRunModel` (`backend/src/models/aiAgentRun.model.ts`)
- **Key Fields**:
  - `session_id`: Alphanumeric unique identifier (e.g. `COUNCIL-SESSION-1794821923708`).
  - `decision_id`: UUID referencing PostgreSQL `decisions.id`.
  - `project_id`: UUID referencing PostgreSQL `projects.id`.
  - `status`: `pending`, `in_progress`, `completed`, `failed`.
  - `agents`: Array of subdocuments capturing per-agent contributions:
    - `agent_id`: `historian`, `evidence_analyst`, `risk_analyst`, `strategist`
    - `persona`, `confidence_score`, `perspective_summary`, `critique_points`, `suggested_modifications`
  - `synthesis`: Consensus recommendation, dissenting opinions, consensus score (0-100).
  - `token_usage`: `prompt_tokens`, `completion_tokens`, `total_tokens`.
  - `model_version`: Underlying AI engine identifier (e.g. `gemini-1.5-pro`).
- **Indexes**:
  - `session_id`: Unique index ensuring idempotent council sessions.
  - `{ decision_id: 1, created_at: -1 }`: Fast retrieval of decision deliberation history.
- **Immutability Contract**:
  - Application-level immutability enforced in `aiAgentRunRepository`: attempting to update or modify a run whose status is `completed` raises an explicit `Immutability Violation` error.

### 4.4 `forensic_events` Collection
Stores immutable audit events, git commits, CI/CD signals, and architectural changes.
- **Model**: `ForensicEventModel` (`backend/src/models/forensicEvent.model.ts`)
- **Key Fields**:
  - `event_type`: `decision_created`, `decision_revised`, `evidence_linked`, `assumption_invalidated`, `git_commit`, `ci_pipeline`
  - `project_id`, `decision_id`, `actor_id` (UUID references)
  - `timestamp`: High-resolution event timestamp.
  - `source`: `web_ui`, `github`, `gitlab`, `ci_pipeline`, `cli`, `ai_agent`
  - `event_data`: Arbitrary schema-less JSON payload capturing event context.
- **Indexes**:
  - `{ project_id: 1, created_at: -1 }`: Rapid workspace timeline generation.
  - `{ decision_id: 1 }`: Filter events by specific decision.
  - `{ event_type: 1 }`: Filter events by operational category.
- **Append-Only Contract**:
  - The repository layer exposes no mutation or deletion methods. Direct calls to `update()` or `delete()` throw an explicit `Forensic Append-Only Immutability Violation`.

---

## 5. Repository Layer Architecture

CAUSECHAIN provides strongly-typed repository classes wrapping Mongoose operations:

| Repository | File Location | Key Capabilities |
| :--- | :--- | :--- |
| `evidenceDocumentRepository` | `backend/src/repositories/mongo/evidenceDocument.repository.ts` | CRUD, pagination, text search (`$text`), compound filter queries, aggregation by verification category |
| `telemetrySnapshotRepository` | `backend/src/repositories/mongo/telemetrySnapshot.repository.ts` | Time-series ingestion, decision metrics retrieval, multi-stage aggregation calculating average and max p99 latencies |
| `aiAgentRunRepository` | `backend/src/repositories/mongo/aiAgentRun.repository.ts` | Multi-agent session persistence, decision history, project token aggregation, immutability defense |
| `forensicEventRepository` | `backend/src/repositories/mongo/forensicEvent.repository.ts` | Append-only event ingestion, timeline generation, immutability defense |

### Advanced Aggregation Pipelines

#### Telemetry p99 Latency Distribution
Aggregates telemetry snapshots across services to evaluate system latency after architectural decisions:
```typescript
await TelemetrySnapshotModel.aggregate([
  { $match: { linked_decision_id: decisionId } },
  {
    $group: {
      _id: '$service_name',
      avg_p99_latency: { $avg: '$metrics.latency_p99_ms' },
      max_p99_latency: { $max: '$metrics.latency_p99_ms' },
      avg_error_rate: { $avg: '$metrics.error_rate_pct' },
      total_snapshots: { $sum: 1 },
    },
  },
  { $sort: { avg_p99_latency: -1 } },
]);
```

#### Evidence Verification Statistics by Type
Aggregates evidence artifacts across a project to provide health score inputs:
```typescript
await EvidenceDocumentModel.aggregate([
  { $match: { project_id: projectId, ingestion_status: 'active' } },
  {
    $group: {
      _id: { type: '$type', status: '$verification_status' },
      count: { $sum: 1 },
      avg_confidence: { $avg: '$confidence_score' },
    },
  },
  { $sort: { count: -1 } },
]);
```

---

## 6. Comprehensive Test Suite & Results

The database test harness (`npm run test:db`) runs automated end-to-end integration tests strictly against isolated test databases (`causechain_test` for both PostgreSQL and MongoDB).

```
===============================================================
   CAUSECHAIN COMPREHENSIVE DATABASE VERIFICATION HARNESS      
===============================================================

===============================================================
   CAUSECHAIN PHASE 3.2.1: RELATIONAL DATABASE VERIFICATION    
===============================================================
✅ PASS - Database Connection & Isolation Verification (causechain_test)
✅ PASS - User Creation (userRepository.create)
✅ PASS - Reviewer Creation
✅ PASS - Project Creation (projectRepository.create)
✅ PASS - Project Member Association (projectRepository.addMember)
✅ PASS - Project Retrieval with Relations
✅ PASS - Project Update (projectRepository.update)
✅ PASS - Decision with Relations (Atomic Transaction)
✅ PASS - Decision Dossier Retrieval (decisionRepository.findById)
✅ PASS - Evidence Ref Creation (decisionRepository.addEvidenceRef)
✅ PASS - Indexed Checksum Lookup (countReferencesByChecksum)
✅ PASS - Decision Update with Version Revision (Transaction)
✅ PASS - Causal Graph Edges Created
✅ PASS - Recursive SQL CTE (Downstream Consequence Traversal)
✅ PASS - SQL Multi-Table Aggregation Join
✅ PASS - Transaction Rollback on Error
✅ PASS - Unique Constraint Error Handling (Prisma P2002)
✅ PASS - Foreign Key Constraint Error Handling (Prisma P2003)
✅ PASS - Cascade Deletion Cleanup
SUITE COMPLETE: 19/19 TESTS PASSED

===============================================================
   CAUSECHAIN PHASE 3.2.2: MONGODB + MONGOOSE VERIFICATION    
===============================================================
✅ PASS - MongoDB Connectivity & Database Isolation (Target: causechain_test)
✅ PASS - Model Index Initialization (All collection indexes verified and synced)
✅ PASS - Evidence Document Creation & Retrieval
✅ PASS - Unique Checksum Index Enforcement (E11000 duplicate rejected)
✅ PASS - Full-Text Search Index ($text match)
✅ PASS - Telemetry Insertion & Multi-Stage Aggregation Pipeline
✅ PASS - AI Agent Deliberation Run Creation
✅ PASS - AI Agent Run Immutability Contract
✅ PASS - Forensic Event Insertion
✅ PASS - Forensic Event Append-Only Enforcement
✅ PASS - Repository Pagination & Filtering
✅ PASS - Safe Teardown & Graceful Disconnection
SUITE COMPLETE: 12/12 TESTS PASSED

===============================================================
                   FINAL VERIFICATION SUMMARY                  
===============================================================
Relational Layer (PostgreSQL 16): ✅ PASSED
Document Layer (MongoDB 8.0):     ✅ PASSED
===============================================================
```

---

## 7. Security & Isolation Safeguards

1. **Zero Secret Leakage**:
   - Both `DATABASE_URL` and `MONGODB_URI` connection strings reside exclusively in untracked `.env` files.
   - Example placeholders are safely maintained in `backend/.env.example`.
2. **Strict Test Database Isolation**:
   - The test harness evaluates connection targets prior to running queries.
   - Any connection attempt resolving to `causechain_dev` during a test execution triggers an immediate fatal assertion error to prevent test data pollution.
3. **Localhost Network Lockdown**:
   - MongoDB 8.0 and PostgreSQL 16 are bound strictly to `127.0.0.1`, disallowing remote external access.
