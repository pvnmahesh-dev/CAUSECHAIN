# CAUSECHAIN – Hybrid Database Architecture

## 1. Executive Summary & Architectural Scope Control

**CAUSECHAIN** (*The AI Decision Archaeologist*) is a decision intelligence platform designed to excavate, link, analyze, and preserve the reasoning, evidence, and downstream consequences of critical software decisions. 

To support the demanding operational profile of CAUSECHAIN while maintaining strict scope control and avoiding unnecessary infrastructure complexity, we adopt a **lean hybrid database architecture**:

1. **PostgreSQL 16 (via Prisma ORM):** Authoritative relational database for all structural entities, identity & sessions, project boundaries, decision records, assumptions, alternatives, causal graph relationships, and revision history.
2. **MongoDB 7 (via Mongoose ODM):** Document database for evidence metadata, full-text extracted content, raw telemetry snapshots, multi-agent AI execution runs, and forensic event logs.
3. **Local Filesystem Storage (with S3-ready Abstraction):** Binary evidence artifacts (PDFs, CSVs, raw files) are stored directly on the local filesystem in development (`storage/evidence/`). MongoDB stores only the file reference (`storage_path`), SHA-256 checksum, and extracted text—**never large binary BLOBs**.
4. **Zero Unnecessary Infrastructure in Initial Scope:**
   - **No Redis Dependency:** PostgreSQL handles refresh tokens and session persistence directly. Redis is deferred as an optional future performance enhancement.
   - **No Kafka / Distributed Message Brokers:** Internal event dispatching uses Node.js asynchronous event emitters.
   - **No Distributed 2PC Transactions:** Cross-database synchronization uses an idempotent, sequential write pattern with application-level rollback and background reconciliation.
   - **Embeddings Deferred to Phase 4:** High-dimensional vector embeddings and pgvector are kept outside Phase 3 and will be introduced alongside Google Gemini in Phase 4.

```
+-------------------------------------------------------------------------------------------------+
|                                    CAUSECHAIN CLIENT (Next.js 16)                               |
+-------------------------------------------------------------------------------------------------+
                                                |
                                          HTTP / REST
                                                v
+-------------------------------------------------------------------------------------------------+
|                                  EXPRESS APPLICATION GATEWAY                                    |
|   [Authentication] -> [RBAC] -> [Validation] -> [Service Layer] -> [Centralized Error Handler]   |
+-------------------------------------------------------------------------------------------------+
               /                                |                                \
   Authoritative Relational State     Binary File Storage (Dev)          Semi-Structured Payloads
             /                                  |                                  \
            v                                   v                                   v
+-----------------------------+   +---------------------------+   +-------------------------------+
|     POSTGRESQL 16 (Prisma)  |   |  LOCAL FILESYSTEM STORAGE |   |     MONGODB 8.0 (Mongoose)    |
|-----------------------------|   |---------------------------|   |-------------------------------|
| - Users & Roles             |   | - Raw Uploaded Files      |   | - Evidence Document Metadata  |
| - Refresh Tokens & Sessions |   |   (PDF, CSV, JSON, MD)    |   | - Extracted Text & Metrics    |
| - Projects & Workspaces     |   | - Abstracted via          |   | - SHA-256 Integrity Hashes    |
| - Architectural Decisions   |   |   IFileStorageService     |   | - Telemetry Benchmark Traces  |
| - Causal Graph Edges        |   | - S3-compatible ready     |   | - Multi-Agent AI Run Logs     |
| - Assumptions & Outcomes    |   +---------------------------+   | - Append-Only Forensic Events |
| - Revision Snapshots        |                                   | - Distributed Checksum Leases |
+-----------------------------+                                   +-------------------------------+
            \                                                                     /
             \----------------- Cross-Database ID References --------------------/
                                (Postgres UUIDs <---> MongoDB ObjectIds)
```

---

## 2. PostgreSQL: The Authoritative Relational Engine

### 2.1 Core Responsibilities
PostgreSQL serves as the **sole authoritative system of record** for all structural, transactional, and relational domain entities:

1. **Identity & Session Governance:** User accounts, hashed passwords (Argon2id), role-based access control (`ADMIN`, `ARCHITECT`, `REVIEWER`, `VIEWER`), and **JWT refresh-token session records**. Managing refresh tokens inside PostgreSQL eliminates the operational burden of Redis in the initial phase.
2. **Architectural Decision Records (ADRs):** Strongly normalized decision entities, version codes (`DEC-104`), titles, categorizations, priority levels, workflow statuses, and quantitative risk ratings.
3. **Causal Graph & Relationship Topology:** Directed parent-child and cross-decision edges (`SUPPORTS`, `CONTRADICTS`, `DEPENDS_ON`, `LEADS_TO`, `ALTERNATIVE_TO`), providing the mathematical structure for the Decision Graph Explorer.
4. **Deliberation Hypotheses & Counterfactuals:** Explicit assumptions, evaluated alternatives with structured trade-offs (pros/cons), and verified business outcomes.
5. **Audit Revision Metadata:** Version tags (`v1.0`, `v2.1`), author timestamps, change summaries, and JSON snapshots.

### 2.2 Why PostgreSQL is the Authoritative Core
- **ACID Guarantees:** Updating a decision status from `under-review` to `approved` while creating a new revision snapshot and modifying graph edge weights requires strict atomic commit semantics.
- **Relational Integrity:** Foreign key constraints (`ON DELETE CASCADE`, `ON DELETE RESTRICT`) ensure that orphaned assumptions, dangling reviewers, or ghost causal links cannot exist.
- **Normalized Query Optimization:** Standard SQL joins permit rapid aggregations across project boundaries without data duplication.

---

## 3. MongoDB: Document & Unstructured Event Engine

### 3.1 Core Responsibilities
MongoDB provides schema flexibility, high-throughput document ingestion, and distributed coordination locks for polymorphic and asynchronous workloads:

1. **Evidence Document Metadata & Extraction (`evidence_documents`):** Document title, MIME type, file size, storage file path, SHA-256 checksum, extracted text, and quantitative metric maps.
2. **Telemetry & Benchmark Snapshots (`telemetry_snapshots`):** High-dimensional performance matrices, latency distribution percentiles (p50, p95, p99), CPU/memory profiles, and hardware allocation traces.
3. **Multi-Agent Deliberation Runs (`ai_agent_runs`):** Multi-agent dialogue loops between Chronos (Historian), Veritas (Evidence Analyst), Sentron (Risk Analyst), and Athena (Strategist). Ingests thought-chains, raw tokens, latency metrics, and structured JSON outputs.
4. **Forensic Event Logs (`forensic_events`):** Append-only historical event records, commit history fragments, Slack RFC discussion threads, and incident post-mortem transcripts.
5. **Distributed Checksum Leases (`checksum_leases`):** Database-backed distributed locks with monotonically increasing fencing tokens. Coordinates all 7 evidence lifecycle operations (upload/deduplication, ref creation, ref deletion, quarantine, restoration, purge, reconciliation) at the cryptographic checksum level, eliminating check-and-act TOCTOU race conditions across distributed worker processes.

### 3.2 Audit Integrity & Append-Only Contract
- **No Inherent Database-Level Immutability:** MongoDB collections are not inherently immutable at the storage engine level.
- **Application-Level Immutability Enforcement:** Immutability is strictly enforced in the application layer:
  - Backend repositories disallow `updateOne`, `updateMany`, `replaceOne`, or `delete` on `forensic_events` and `ai_agent_runs`.
  - Service layer enforces append-only writes with user audit stamping.
  - Every evidence document and forensic payload carries an immutable SHA-256 hash computed at ingestion; verification jobs detect any unauthorized alterations.

---

## 4. Evidence File Storage: Local Filesystem with S3-Ready Abstraction

### 4.1 Storage Strategy
Large binary files (PDF benchmarks, CSV metrics traces) must not be stored as BSON payloads in MongoDB (avoiding GridFS complexity and MongoDB RAM buffer pollution). Instead:
- In Development: Files reside on the local filesystem under `storage/evidence/{projectId}/{fileName}_{hash}.{ext}`.
- MongoDB stores only the file reference (`storage_path`), file size, MIME type, and cryptographic checksum.

### 4.2 Storage Service Interface
All file operations are decoupled through the `IFileStorageService` abstraction:

```typescript
export interface StoredFileResult {
  storagePath: string;
  fileSizeBytes: number;
  checksumSha256: string;
}

export interface IFileStorageService {
  uploadFile(fileBuffer: Buffer, fileName: string, projectId: string): Promise<StoredFileResult>;
  getFileStream(storagePath: string): Promise<NodeJS.ReadableStream>;
  deleteFile(storagePath: string): Promise<void>;
  verifyIntegrity(storagePath: string, expectedChecksum: string): Promise<boolean>;
}
```

This guarantees seamless migration to AWS S3, Cloudflare R2, or MinIO in production by swapping the adapter implementation without altering any database records or business logic.

### 4.3 Cross-Process Filesystem Coordination (`FilesystemLockManager`)
On local storage, MongoDB leases coordinate across nodes, while `FilesystemLockManager` enforces strict OS-kernel-level mutual exclusion across local processes on the same machine:
1. **OS-Managed Kernel Handle Mutual Exclusion**: Each checksum operation binds an exclusive OS IPC endpoint (Named Pipe on Windows: `\\.\pipe\causechain_fslock_{rootHash}_{checksum}`; Unix Domain Socket on POSIX: `.locks/{rootHash}_{checksum}.sock`). Only one process can bind the endpoint at any given time (`EADDRINUSE` returned to contenders).
2. **Live-Owner Protection (No Unsafe TTL Reclamation)**: An expired TTL alone **never** authorizes breaking a lock held by an active process. A paused or slow worker process continues to hold its OS kernel handle; contenders probe the IPC endpoint, detect the live owner, and wait until release or timeout (`FilesystemLockTimeout`).
3. **Crash Recovery & Zero-Deadlock Guarantee**: If a worker process terminates abruptly or crashes (`SIGKILL`), the OS kernel automatically and immediately closes the pipe/socket handle. On POSIX, stale socket files are recovered via the **Double-Checked Atomic Reclamation Protocol** (`safeReclaimStaleEndpoint`), guaranteeing that stale reclaimers never remove newer live endpoints. On Windows, Named Pipes are unpinned immediately by the kernel. Contenders reclaim the endpoint immediately without manual file deletion or deadlock.
4. **PID Reuse Immunity**: Lock validity is verified via the live OS kernel handle, not by querying PID integers alone. Unrelated processes allocated a recycled PID do not hold the handle and cannot create false-positive lock states.
5. **Rollback Interference Prevention**: Stale workers waking up after expiry are forbidden from performing compensating rollbacks that could overwrite newer files placed by subsequent workers (`canSafelyRollback`).

---

## 5. Consistency Model & Cross-Database Failure Recovery

To maintain rock-solid data integrity between the local filesystem, MongoDB, and PostgreSQL without distributed two-phase commit (2PC), CAUSECHAIN enforces an **idempotent 7-step evidence ingestion workflow** governed by the **Authoritative Commit Boundary** (the PostgreSQL commit point).

```mermaid
sequenceDiagram
    autonumber
    actor Client
    participant Service as EvidenceIngestionService
    participant Storage as LocalFileStorage
    participant Mongo as MongoDB
    participant PG as PostgreSQL (Authoritative)

    Client->>Service: Upload Evidence Artifact (Multipart)
    Note over Service: Step 1: Validate file (MIME magic bytes, size <= 50MB)
    Note over Service: Step 2: Compute SHA-256 (Check deduplication)
    
    Service->>Storage: Step 3: Write file (Skip if shared deduplicated file exists)
    Storage-->>Service: Returns storage_path
    
    Service->>Mongo: Step 4: Insert evidence_documents (ingestion_status='staged')
    Mongo-->>Service: Returns document _id (ObjectId)
    
    Note over Service,PG: === AUTHORITATIVE COMMIT BOUNDARY (POINT OF NO RETURN) ===
    Service->>PG: Step 5: BEGIN & COMMIT INSERT INTO decision_evidence_refs
    PG-->>Service: Transaction Committed
    
    Note over Service,Mongo: === POST-COMMIT: FORWARD RECOVERY ONLY (NEVER DELETE) ===
    Service->>Mongo: Step 6: Idempotent UPDATE SET ingestion_status='active'
    Mongo-->>Service: Promotion Confirmed
    
    Service-->>Client: 201 Created (Hydrated Evidence Dossier)
    
    Note over Service,PG: Step 7: Background Reconciliation (EvidenceReconciliationJob)
```

### 5.1 Explicit Failure Boundaries: Pre-Commit vs. Post-Commit

A fundamental flaw in naive hybrid database implementations is attempting rollback after the relational database has committed. CAUSECHAIN strictly divides ingestion into two distinct failure zones:

#### Boundary 1: Pre-Commit Phase (Steps 1 through 4) – Compensating Rollback Permitted
- Occurs **before** the PostgreSQL reference transaction commits.
- If Step 3 fails (disk error): Abort. No database records exist. Return `500 File Storage Error`.
- If Step 4 fails (MongoDB insert error): Catch error, delete newly created physical file from disk (only if newly created, not shared via deduplication), abort. Return `500 Database Error`.
- If Step 5 fails (PostgreSQL transaction aborted/rolled back):
  - Compensating rollback is executed: Delete the newly created staged MongoDB document (`Mongo.deleteOne({ _id, ingestion_status: 'staged' })`).
  - Delete newly created physical file from disk (only if not shared via deduplication).
  - Return `500 Transaction Error`. Zero orphaned relational records exist.

#### Boundary 2: Post-Commit Phase (Steps 5 and 6) – Forward Recovery ONLY
- Occurs **after** the PostgreSQL reference transaction has successfully committed.
- **The Point of No Return:** Once committed, PostgreSQL is authoritative. The decision officially links to `mongo_evidence_id`.
- **Absolute Rule:** **NEVER delete the physical file and NEVER delete the MongoDB document once PostgreSQL has committed.** Deleting either would cause an invalid dangling relational reference and silent evidence data loss.
- If Step 6 (Promoting MongoDB document from `staged` to `active`) fails (e.g. temporary MongoDB connection timeout, primary stepdown):
  1. **Do NOT abort or rollback PostgreSQL.** The relational reference is valid and durable.
  2. **Do NOT delete the file on disk.**
  3. **Do NOT delete the MongoDB record.**
  4. **Immediate In-Memory Retry:** The service executes 3 immediate idempotent retry attempts with jittered exponential backoff (200ms, 800ms, 2000ms):
     ```typescript
     await EvidenceModel.updateOne(
       { _id: mongoId, ingestion_status: 'staged' },
       { $set: { ingestion_status: 'active', promoted_at: new Date() } }
     );
     ```
  5. **Preserve Incomplete State:** If immediate retries are exhausted, the document remains in MongoDB with `ingestion_status: 'staged'`.
  6. **Client Response:** The HTTP response succeeds with `201 Created` and includes `"sync_status": "promotion_pending"`. The client receives a valid reference because the background reconciliation job will complete the promotion.

---

### 5.2 Comprehensive Reconciliation Strategy (`EvidenceReconciliationJob`)

A scheduled background job runs periodically (every 5 minutes) to audit and reconcile cross-database alignment without manual intervention. The job is **entirely stateless and idempotent**, deriving all tasks directly from PostgreSQL and MongoDB queries. If the backend process crashes or restarts mid-execution, the subsequent cycle seamlessly sweeps the databases without state loss.

```
+----------------------------------------------------------------------------------------------------+
|                                    EvidenceReconciliationJob                                       |
+----------------------------------------------------------------------------------------------------+
                                                  |
                  +-------------------------------+-------------------------------+
                  |                               |                               |
                  v                               v                               v
    [Condition 1: Staged + PG Ref]  [Condition 2: Staged - No PG Ref]   [Condition 3: Missing Mongo Doc]
                  |                               |                               |
                  v                               v                               v
        Idempotently promote to           Query PostgreSQL ref count.         CRITICAL INTEGRITY ALERT.
        ingestion_status='active'.        If refCount > 0: preserve file.     NEVER silently delete PG ref.
        Log auto-reconciliation.          If refCount == 0: quarantine move.  Flag 'dangling_unresolved'.
```

#### Condition 1: Staged MongoDB Document WITH a Committed PostgreSQL Reference
- **Detection:** Query MongoDB for `{ ingestion_status: 'staged', created_at: { $lt: fiveMinutesAgo } }`. Cross-check PostgreSQL: `SELECT id FROM decision_evidence_refs WHERE mongo_evidence_id = :mongoId`.
- **Deduction:** PostgreSQL committed successfully, but Step 6 promotion timed out or the worker crashed before confirmation.
- **Recovery Action:** Idempotently promote to `ingestion_status: 'active'`:
  ```typescript
  await EvidenceModel.updateOne(
    { _id: mongoId, ingestion_status: 'staged' },
    { $set: { ingestion_status: 'active', promoted_at: new Date() } }
  );
  ```
  Evidence is fully healed and verified.

#### Condition 2: Staged MongoDB Document WITHOUT a Committed PostgreSQL Reference
- **Detection:** Staged MongoDB document older than 15-minute grace period has NO corresponding record in PostgreSQL `decision_evidence_refs`.
- **Deduction:** PostgreSQL transaction aborted, rolled back, or client disconnected before Step 5.
- **Authoritative PostgreSQL Reference Check:**
  - MongoDB documents (staged or active) are **never treated as authoritative proof of committed references**.
  - Query PostgreSQL directly by cryptographic checksum:
    ```sql
    SELECT COUNT(*) FROM decision_evidence_refs WHERE checksum_sha256 = :checksum;
    ```
- **Recovery Action:**
  1. If PostgreSQL `committedRefCount > 0`: **Preserve the physical file**. It is actively linked to other committed decisions via deduplication. Delete only the orphaned staged MongoDB record.
  2. If PostgreSQL `committedRefCount == 0`: The file is a candidate for deletion. To eliminate Time-of-Check to Time-of-Use (TOCTOU) race conditions with concurrent uploads, the janitor does NOT immediately unlink the file. Instead, it enters the **Safe Two-Phase Quarantine Deletion Protocol** (Section 5.3).
  3. Delete the orphaned staged MongoDB document.

#### Condition 3: Committed PostgreSQL Reference Points to a Missing MongoDB Document
- **Detection:** An active PostgreSQL `decision_evidence_refs` row references a `mongo_evidence_id` that cannot be found in MongoDB.
- **Deduction:** External anomaly, unauthorized database manipulation, or partial database restore.
- **Recovery Action (Zero Silent Loss):**
  - **NEVER silently delete the PostgreSQL reference!** Silent deletion hides forensic data loss.
  - Emit a high-priority `CRITICAL_DATA_INTEGRITY_ALERT` to operations logging.
  - Tag the PostgreSQL reference with `status = 'dangling_unresolved'` and mark the associated decision for administrative review.
  - Surface an amber warning pill in the UI indicating that evidence metadata requires re-attachment.

#### 5.2.1 Reconciliation Job Safeguards & Failure Alerting
- **Stateless Sweeps Across Restarts:** The reconciliation daemon stores no local memory cursors. On service start or restart, it queries database states afresh, ensuring zero stranded tasks.
- **Idempotent Operations:** All MongoDB updates filter on `{ ingestion_status: 'staged' }`, ensuring multiple concurrent or retried sweeps are safe no-ops.
- **Stalled Reconciliation Alarm:** If an evidence document remains in `staged` status and auto-promotion fails across 5 consecutive sweeps (25 minutes):
  1. The job emits a structured warning alert: `WARN_EVIDENCE_RECONCILIATION_STALLED` with metadata (`document_id`, `checksum_sha256`, `target_decision_id`, `failure_reason`).
  2. Marks the document with `ingestion_status: 'failed_recovery'` in MongoDB.
  3. The raw physical file is preserved indefinitely on disk.
- **Principle of Non-Destructive Preservation:** If any query fails, times out, or reference status is ambiguous during a reconciliation cycle, **all files and records are preserved without modification**. Operations defer to the next scheduled interval.

---

### 5.3 Deduplicated File Reference Counting & Safe Deletion Protocol

#### 5.3.1 PostgreSQL as Authoritative Reference Source
Files on disk are deduplicated using SHA-256 checksums. A single physical file may be shared across multiple decisions and workspaces.
- **Authoritative Reference Source:** PostgreSQL table `decision_evidence_refs` is the **sole ACID-authoritative source** for committed references.
- **B-Tree Indexed Reference Check:** The table maintains an indexed column `checksum_sha256` (`@@index([checksumSha256])`), enabling efficient index-only count queries ($\mathcal{O}(\log_B N + K)$ complexity, where $B$ is the branching factor and $K$ is the matching row count):
  ```typescript
  const committedReferences = await prisma.decisionEvidenceRef.count({
    where: { checksumSha256 }
  });
  ```
- **MongoDB Staged Documents Excluded:** MongoDB staged documents represent uncommitted, in-flight work and are **strictly excluded** from proof of committed references.

#### 5.3.2 TOCTOU Race Condition Prevention (Safe Two-Phase Deletion Protocol)
A naive check-then-delete approach (`if count == 0 then unlink()`) introduces a critical Time-of-Check to Time-of-Use (TOCTOU) race condition: a concurrent upload of the identical file can check that the file exists on disk, reuse the path, and commit to PostgreSQL immediately *after* the cleanup job checked the count but *before* `unlink()` completes.

To guarantee zero accidental file destruction, CAUSECHAIN enforces the **Safe Two-Phase Quarantine Deletion Protocol**:

```
[Candidate File: 0 PG Refs] 
       │
       ▼
(Phase 1) Atomic Rename to Quarantine Directory (.quarantine/{hash}_{timestamp}.quarantine)
       │
       ▼
(Phase 2) 24-Hour Cooling Quarantine Window (Preserved on disk; concurrent uploads write fresh file)
       │
       ▼
(Phase 3) Final PostgreSQL ACID Verification: SELECT COUNT(*) WHERE checksum_sha256 = :hash
       │
       ├─────────────────────────────────────────┐
       ▼ (If COUNT == 0)                         ▼ (If COUNT > 0 or DB Error)
(Phase 4a) Safe Permanent Purge (fs.unlink)    (Phase 4b) Restore File / Non-Destructive Preservation
```

1. **Phase 1: Atomic Quarantine Move:**
   - Candidate file is atomically moved via filesystem rename:
     ```typescript
     const quarantinePath = path.join(quarantineDir, `${checksum}_${Date.now()}.quarantine`);
     await fs.promises.rename(activeStoragePath, quarantinePath);
     ```
   - If a concurrent upload of the same file arrives immediately, `fs.existsSync(activeStoragePath)` returns false, so the uploader writes a fresh physical file without conflict.
2. **Phase 2: Cooling Quarantine Window (24 Hours):**
   - The file resides in `.quarantine/` for a 24-hour grace period, ensuring all in-flight upload transactions and database write buffers have fully committed or aborted.
3. **Phase 3: Final Pre-Purge Relational Re-verification:**
   - When the 24-hour quarantine expires, the purge daemon re-queries PostgreSQL:
     ```sql
     SELECT COUNT(*) FROM decision_evidence_refs WHERE checksum_sha256 = :checksum;
     ```
4. **Phase 4: Conditional Purge or Auto-Restoration:**
   - **Case A (Count == 0):** Zero references committed during the cooling period. The quarantined file is permanently and safely unlinked (`fs.promises.unlink(quarantinePath)`).
   - **Case B (Count > 0):** A concurrent transaction committed a reference to this checksum during or after Phase 1. The file is **restored to active storage** (`fs.promises.rename(quarantinePath, activeStoragePath)`) or discarded if a new physical copy was already written by the concurrent upload.
   - **Case C (Database Error / Timeout / Ambiguity):** **Non-Destructive Preservation:** If PostgreSQL is unreachable or times out, the file remains safely in quarantine. Log `WARN_EVIDENCE_CLEANUP_DEFERRED`. Storage is cheap; evidence loss is unacceptable.

---

### 5.4 Permanent Failure Handling Without Silent Evidence Loss

When network connectivity or disk hardware experiences prolonged degradation:
1. **Quarantine Staging:** Files that cannot be parsed, extracted, or indexed are moved to an isolated quarantine namespace (`storage/evidence/.quarantine/`) rather than deleted.
2. **Forensic Audit Log:** Every failed ingestion and recovery attempt writes an append-only event to `forensic_events` with the error stack, author identity, target decision UUID, and SHA-256 hash.
3. **No Silent Swallowing:** If an evidence document remains in `staged` state and auto-promotion fails 5 consecutive times, the reconciliation job tags it with `ingestion_status: 'failed_recovery'` and emits `WARN_EVIDENCE_RECONCILIATION_STALLED`. The original file remains safe on disk.

---

## 6. End-to-End System Architecture

```mermaid
flowchart TD
    subgraph Client ["Frontend: Next.js 16 (App Router)"]
        Pages["14 Prerendered Static Routes<br/>Dashboard, Decisions, Graph, Vault, Council"]
        State["Client State & Mutation Hooks"]
        APIClient["Typed API Service (services/api.ts)"]
        Pages --> State --> APIClient
    end

    subgraph Backend ["Backend: Node.js & Express (TypeScript)"]
        HTTP["Express HTTP Gateway (:5000)"]
        Security["Helmet & CORS Security Pipeline"]
        Router["Express Modular Router (/api/*)"]
        Controllers["Domain Controllers (decisions, projects, evidence, auth)"]
        Services["Domain Services & Ingestion Workflows"]
        StorageAdapter["LocalFileStorageService (IFileStorageService)"]
        DataBridge["Dual-Database Hydration Layer"]

        HTTP --> Security --> Router --> Controllers --> Services
        Services --> StorageAdapter
        Services --> DataBridge
    end

    subgraph Persistence ["Persistence Layer (Initial Phase Scope)"]
        subgraph LocalDisk ["Local Storage (Dev)"]
            DiskStorage[("storage/evidence/<br/>Raw Artifact Files")]
            StorageAdapter --> DiskStorage
        end

        subgraph PostgresEngine ["PostgreSQL 16 (Authoritative Core)"]
            PrismaORM["Prisma ORM Client"]
            PGCore[("Relational Tables<br/>Users, RefreshTokens, Projects,<br/>Decisions, Graph Edges, Revisions")]
            PrismaORM --> PGCore
        end

        subgraph MongoEngine ["MongoDB 7 (Document Store)"]
            MongooseODM["Mongoose ODM Client"]
            MGBSON[("Collections: evidence_documents,<br/>telemetry_snapshots, ai_agent_runs,<br/>forensic_events")]
            MongooseODM --> MGBSON
        end
    end

    APIClient <==>|JSON over HTTP| HTTP
    DataBridge --> PrismaORM
    DataBridge --> MongooseODM
```

---

## 7. Kalvium Technical Requirements & Academic Evaluation Coverage

| Criterion | Implementation in Refined Architecture | Evaluator Verification Artifact |
| :--- | :--- | :--- |
| **PostgreSQL Relational Schema & PK/FK** | Normalized tables for Users, RefreshTokens, Projects, Decisions, Revisions, Assumptions, and Causal Edges with strict referential integrity. | [DATABASE_SCHEMA.md](file:///c:/Users/testp/Desktop/PROJECTS/CAUSECHAIN/docs/DATABASE_SCHEMA.md) |
| **SQL Normalization** | 3NF database design eliminating transitive dependencies and data anomalies. | Section 3 of [DATABASE_SCHEMA.md](file:///c:/Users/testp/Desktop/PROJECTS/CAUSECHAIN/docs/DATABASE_SCHEMA.md) |
| **SQL Joins & Complex Queries** | Multi-table joins across decisions, projects, reviewers, and recursive CTEs for graph traversal. | Section 4 of [DATABASE_RELATIONSHIPS.md](file:///c:/Users/testp/Desktop/PROJECTS/CAUSECHAIN/docs/DATABASE_RELATIONSHIPS.md) |
| **Database Transactions (ACID)** | Prisma multi-operation transactional blocks for decision revisions and causal relationship creation. | Section 3 of [DATABASE_SCHEMA.md](file:///c:/Users/testp/Desktop/PROJECTS/CAUSECHAIN/docs/DATABASE_SCHEMA.md) |
| **SQL Indexing Strategy** | B-tree indexes on foreign keys, composite indexes on `(project_id, status)`, unique constraints on `code` and `token_hash`. | Section 3 of [DATABASE_SCHEMA.md](file:///c:/Users/testp/Desktop/PROJECTS/CAUSECHAIN/docs/DATABASE_SCHEMA.md) |
| **MongoDB Schema Modelling** | Document designs for evidence metadata, telemetry, agent runs, and forensic events using Mongoose schemas. | Section 4 of [DATABASE_SCHEMA.md](file:///c:/Users/testp/Desktop/PROJECTS/CAUSECHAIN/docs/DATABASE_SCHEMA.md) |
| **Embedding vs Referencing** | Deliberate embedding of checklist pros/cons and debate rounds vs referencing decision UUIDs and author profiles. | Section 4 of [DATABASE_SCHEMA.md](file:///c:/Users/testp/Desktop/PROJECTS/CAUSECHAIN/docs/DATABASE_SCHEMA.md) |
| **MongoDB Aggregation Pipelines** | Multi-stage aggregation pipelines for evidence verification ratios and critical contradiction detection rollups. | Section 5 of [DATABASE_SCHEMA.md](file:///c:/Users/testp/Desktop/PROJECTS/CAUSECHAIN/docs/DATABASE_SCHEMA.md) |
| **MongoDB Indexing** | Compound indexes `{ linked_decisions: 1, status: 1 }`, text index on extracted text, and unique checksum index. | Section 4 of [DATABASE_SCHEMA.md](file:///c:/Users/testp/Desktop/PROJECTS/CAUSECHAIN/docs/DATABASE_SCHEMA.md) |
| **API Integration & System Design** | Complete RESTful resource design mapping frontend views to dual-database persistence. | [API_DESIGN.md](file:///c:/Users/testp/Desktop/PROJECTS/CAUSECHAIN/docs/API_DESIGN.md) |
| **Security & RBAC** | Password hashing (Argon2id), PostgreSQL-backed JWT refresh token rotation, RBAC matrix, and input validation. | Section 4 of [API_DESIGN.md](file:///c:/Users/testp/Desktop/PROJECTS/CAUSECHAIN/docs/API_DESIGN.md) |
