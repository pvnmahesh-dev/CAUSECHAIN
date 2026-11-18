# CAUSECHAIN – Hybrid Cross-Database Integration & Failure Recovery

## 1. Executive Summary

This document details the production-ready hybrid cross-database integration architecture implemented for **CAUSECHAIN: The AI Decision Archaeologist** under **Phase 3.2.3**.

The architecture establishes rock-solid, zero-loss synchronization between:
1. **PostgreSQL 16 (via Prisma ORM)**: Authoritative relational truth for decisions, projects, users, and `decision_evidence_refs`.
2. **MongoDB 8.0 (via Mongoose ODM)**: Semi-structured metadata, verification logs, and extracted content in `evidence_documents`.
3. **Local Filesystem Storage (abstracted via `IFileStorageService`)**: Local physical storage at `storage/evidence/{projectId}/{hash}.{ext}` with deduplication, staging, and quarantine isolation.

This design completely avoids distributed two-phase commit (2PC) and distributed message brokers (Kafka/RabbitMQ) while providing mathematical guarantees against data loss, orphaned references, and Time-of-Check to Time-of-Use (TOCTOU) file deletion race conditions.

---

## 2. End-to-End Upload & Recovery Lifecycle Sequence

```mermaid
sequenceDiagram
    autonumber
    actor Client
    participant Controller as EvidenceController
    participant Service as EvidenceIngestionService
    participant Storage as LocalFileStorageService
    participant Mongo as MongoDB (evidence_documents)
    participant PG as PostgreSQL (decision_evidence_refs)
    participant Recon as EvidenceReconciliationService

    Client->>Controller: POST /api/evidence/upload (multipart)
    Controller->>Service: ingestEvidence(params)

    Note over Service,Storage: === PRE-COMMIT PHASE (Compensating Rollback Permitted) ===
    Service->>Storage: stageUpload(stream, filename, mime)
    Note over Storage: Stream hash SHA-256 on the fly<br/>Enforce 50MB ceiling<br/>Validate MIME & extension
    Storage-->>Service: Return StagedUploadResult (stagedPath, checksum)

    Service->>Mongo: Check existing doc & insert staged<br/>(ingestion_status='staged')
    Mongo-->>Service: Created/Reused doc (_id)

    Note over Service,PG: === AUTHORITATIVE COMMIT BOUNDARY (POINT OF NO RETURN) ===
    Service->>PG: INSERT INTO decision_evidence_refs<br/>(decisionId, mongoEvidenceId, checksumSha256)
    PG-->>Service: Transaction Committed (Authoritative)

    Note over Service,Mongo: === POST-COMMIT PHASE (Forward Recovery ONLY - NEVER DELETE) ===
    alt Promotion Succeeds
        Service->>Storage: promoteFile(stagedPath, projectId, checksum, ext)
        Storage-->>Service: storage/evidence/{projectId}/{hash}.{ext}
        Service->>Mongo: promoteToActive(_id)
        Mongo-->>Service: Document active (promoted_at=NOW)
        Service-->>Controller: Return IngestionResult (syncStatus='synced', status='active')
        Controller-->>Client: 201 Created (syncStatus='synced')
    else Promotion Fails (Storage or MongoDB Timeout)
        Note over Service: Retry up to 3x with exponential backoff
        Service-->>Controller: Return IngestionResult (syncStatus='promotion_pending', status='staged')
        Controller-->>Client: 201 Created (syncStatus='promotion_pending')
        Note over Recon: Background reconciliation sweeps every 5 min<br/>Condition 1: heals staged doc to 'active'
        Recon->>Mongo: promoteToActive(_id)
    end
```

---

## 3. Explicit Failure Boundaries

### 3.1 Boundary 1: Pre-Commit Phase (Compensating Rollback Permitted)
Occurs **before** PostgreSQL commits the `decision_evidence_refs` row.
- **File Staging Failure**: Aborted before database insertion. No temporary files or database rows remain.
- **MongoDB Insert Failure**: If MongoDB rejects the insert, the temporary staged file on disk is deleted immediately (`deleteStagedFile`).
- **PostgreSQL Transaction Failure**:
  - The PostgreSQL transaction automatically rolls back.
  - If a new staged MongoDB document was created during this attempt, it is removed immediately (`Mongo.findByIdAndDelete`).
  - If no other committed PostgreSQL references share the file's SHA-256 checksum, the temporary staged file is deleted from disk.
  - **Result**: Zero orphaned records in PostgreSQL or MongoDB, zero stranded files.

### 3.2 Boundary 2: Post-Commit Phase (Forward Recovery ONLY)
Occurs **after** PostgreSQL has committed the authoritative `decision_evidence_refs` record.
- **The Absolute Rule**: **NEVER delete the physical file and NEVER delete the MongoDB document once PostgreSQL has committed.** Deleting either creates an invalid relational reference and silent evidence data loss.
- **Immediate Retries**: Service attempts 3 immediate idempotent retries with exponential backoff (100ms, 200ms, 400ms).
- **Graceful Client Response**: If immediate promotion fails, the API responds with **HTTP 201 Created** containing:
  ```json
  {
    "ingestionStatus": "staged",
    "syncStatus": "promotion_pending"
  }
  ```
- **Forward Recovery**: The background reconciliation daemon automatically sweeps the staged item, verifies the committed PostgreSQL reference, moves the file if necessary, and promotes MongoDB metadata to `active`.

---

## 4. Deduplication & File Reference Counting

### 4.1 Cryptographic Integrity & Deduplication
- Files are hashed using **SHA-256** during stream ingestion.
- The canonical physical storage path is strictly:
  `storage/evidence/{projectId}/{checksumSha256}.{extension}`
- If an uploaded file matches an existing physical file on disk:
  1. The existing physical file is retained without duplicate storage allocation.
  2. The staged copy is cleaned up.
  3. The existing MongoDB document is reused and linked to the new decision.
  4. PostgreSQL creates a new reference in `decision_evidence_refs`.

### 4.2 PostgreSQL as Authoritative Reference Source
- PostgreSQL `decision_evidence_refs` is the **sole authoritative system of record** for committed file reference counts.
- **MongoDB document counts are strictly excluded** from reference counting decisions because uncommitted or orphaned staged documents do not represent durable relational links.
- The `checksum_sha256` column in `decision_evidence_refs` is indexed with a B-tree index (`@@index([checksumSha256])`), enabling efficient logarithmic lookup queries ($\mathcal{O}(\log_B N + K)$ complexity, where $B$ is the node capacity and $K$ is the matching row count).

---

## 5. Stateless Reconciliation Engine (`EvidenceReconciliationService`)

The reconciliation service runs periodically (every 5 minutes) or on-demand without maintaining in-memory cursor state:

| Condition | Diagnostic Check | Root Cause | Recovery Action |
| :--- | :--- | :--- | :--- |
| **Condition 1: Staged + Committed PG Ref** | MongoDB doc has `ingestion_status: 'staged'`, but PostgreSQL has an active reference for `mongoEvidenceId`. | Worker crashed or network timed out during post-commit promotion. | Idempotently promote MongoDB status to `'active'`, set `promoted_at = NOW()`. Verify physical file exists. |
| **Condition 2: Staged + Zero PG Refs** | MongoDB doc has `ingestion_status: 'staged'`, and PostgreSQL has NO reference for `mongoEvidenceId`. | Pre-commit crash before PostgreSQL transaction could begin. | Check PostgreSQL `COUNT(*) WHERE checksum_sha256 = :hash`. If count > 0, preserve file (shared proof); delete orphaned MongoDB doc. If count == 0, move unreferenced file to quarantine; delete orphaned MongoDB doc. |
| **Condition 3: Missing Mongo Doc** | PostgreSQL `decision_evidence_refs` points to a missing `mongoEvidenceId`. | Manual collection drop or out-of-band data modification. | **Never silently delete PostgreSQL reference.** Flag alert `CRITICAL_DATA_INTEGRITY_ALERT` for operator investigation. |
| **Condition 4: Stuck Ingestion / Alarm** | Staged document fails promotion across 5 consecutive sweeps (25 minutes). | Persistent disk permission or I/O failure. | Mark document as `ingestion_status: 'failed_recovery'`. Emit structured alert `ALERT_EVIDENCE_RECONCILIATION_STALLED`. Preserve physical file indefinitely on disk. |

---

## 6. Safe Two-Phase Deletion & Quarantine Protocol

To eliminate Time-of-Check to Time-of-Use (TOCTOU) race conditions between deletion and concurrent uploads, deletion follows a strict two-phase protocol:

```
[Request Deletion for Decision X]
               │
               ▼
   Remove PG Reference Row & Unlink MongoDB Decision Array
               │
               ▼
   Authoritative Count: SELECT COUNT(*) WHERE checksum_sha256 = :hash
               │
       ┌───────┴────────────────────────────────────────┐
       ▼ (Count > 0: Shared by other decisions)         ▼ (Count == 0: Candidate for Deletion)
[Preserve File in Active Storage]            [Phase 1: Atomic Quarantine Move]
(Return: 'preserved_shared')                 Rename to: .quarantine/{hash}_{timestamp}.quarantine
                                             Mark Mongo: 'quarantined'
                                                        │
                                                        ▼
                                             [Phase 2: 24-Hour Cooling Window]
                                             (Injectable clock tested via TestClock)
                                                        │
                                                        ▼
                                             [Final Pre-Purge PostgreSQL Verification]
                                             SELECT COUNT(*) WHERE checksum_sha256 = :hash
                                                        │
                                     ┌──────────────────┴──────────────────┐
                                     ▼ (Count == 0 & DB OK)                ▼ (Count > 0 or DB Timeout)
                          [Permanent Purge from Disk]             [Auto-Restore / Defensive Preservation]
                          fs.unlink(quarantinePath)               Restore to storage/evidence/{proj}/
                                                                  Log WARN_EVIDENCE_CLEANUP_DEFERRED
```

---

## 7. Distributed Checksum Lease Fencing & Race Prevention Architecture

To completely eliminate distributed Check-and-Act / Time-of-Check to Time-of-Use (TOCTOU) race conditions across concurrent workers, CAUSECHAIN implements a **MongoDB-backed Distributed Checksum Lease Service (`ChecksumLeaseService`) with Monotonically Incrementing Fencing Tokens**.

### 7.1 Scope: The 7 Checksum-Governed Lifecycle Operations
Every operation modifying or evaluating physical artifacts or reference counts is strictly serialized per cryptographic SHA-256 checksum:
1. **Upload & Deduplication**: Checks existing hash under `operation_type='upload'` lease.
2. **PostgreSQL Evidence-Ref Creation**: Atomic upsert in PostgreSQL enclosed within the upload lease.
3. **PostgreSQL Evidence-Ref Deletion**: Reference unlinking under `operation_type='deletion'` lease.
4. **File Quarantine**: Atomic rename to `.quarantine/` guarded by fencing token verification.
5. **File Restoration**: Restoring quarantined artifacts back to active storage upon concurrent reference commit.
6. **Permanent Purge**: Unlinking quarantined artifacts under `operation_type='purge'` lease after cooling window and pre-purge reference check.
7. **Reconciliation & Orphan Cleanup**: Sweeping staged artifacts and quarantining unreferenced files under `operation_type='quarantine'` lease.

### 7.2 Monotonic Fencing Token Protocol
1. **Atomic Compare-And-Swap (CAS)**:
   Leases are acquired via `findOneAndUpdate` on `checksum_leases`:
   ```typescript
   await ChecksumLeaseModel.findOneAndUpdate(
     {
       checksum_sha256: checksum,
       $or: [{ expires_at: { $lte: now } }, { owner_id: ownerId }],
     },
     {
       $set: { owner_id: ownerId, expires_at: expiresAt, operation_type: opType, acquired_at: now },
       $inc: { fencing_token: 1 },
     },
     { new: true }
   );
   ```
2. **Fencing Token Invalidation**:
   If Worker A's lease expires while paused (e.g., GC pause, network partition) and Worker B takes over the lease, `fencing_token` is incremented ($F_A \to F_B$).
3. **Fenced Lease Release**:
   `releaseLease(checksum, ownerId, fencingToken)` filters strictly by `fencing_token: fencingToken`. A stale worker waking up after expiry cannot release or corrupt another worker's active lease.

### 7.3 Filesystem Atomic Fencing Limitations & Rollback Interference Prevention
Operating system filesystems (e.g. NTFS, ext4, APFS) do not natively participate in distributed two-phase commit protocols or support distributed database fencing tokens. Therefore, check-and-act filesystem modifications (`rename`, `unlink`) cannot be made atomic with database transactions purely at the OS syscall level.

To solve this fundamentally, CAUSECHAIN implements a durable software coordination pattern at the filesystem abstraction boundary:
1. **Pre-Execution Fencing Check**:
   Immediately prior to executing any filesystem syscall (`fs.promises.rename` or `fs.promises.unlink`), the storage adapter evaluates `await guard.assertValid()`. If the worker's lease expired or was preempted, `StaleFencingTokenError` is thrown before any physical disk modification occurs.
2. **Rollback-Interference Prevention (`canSafelyRollback`)**:
   A stale worker must NEVER be permitted to perform an unsafe compensating rollback that could overwrite or damage a newer worker's state. When a worker detects a stale token or preemption error:
   - It checks `canSafelyRollback(fullPath, quarantinePath, guard)`.
   - If the worker's token is stale (`!guard.isValid()`), rollback is **strictly aborted**.
   - If the destination active file already exists (`fs.existsSync(fullPath)`), rollback is **strictly aborted** to prevent clobbering a newer worker's active file.
   - Only when the worker still owns a valid token and the destination is vacant is compensating rollback allowed.
3. **Authoritative Database Truth**:
   Destructive purge operations (`fs.promises.unlink`) require zero references in PostgreSQL under an active fencing token; if PostgreSQL is unreachable or ambiguous, files are preserved indefinitely.

### 7.4 Cross-Process Filesystem Lock Manager (`FilesystemLockManager`)
To coordinate filesystem modifications across separate backend worker processes on the same machine without relying solely on an in-memory mutex or vulnerable lockfile TTLs:
1. **OS-Managed Kernel Handle Mutual Exclusion**:
   - On Windows: Binds an exclusive kernel Named Pipe server (`\\.\pipe\causechain_fslock_{rootHash}_{checksum}`).
   - On POSIX: Binds an exclusive Unix domain socket server (`.locks/{rootHash}_{checksum}.sock`).
   - The operating system kernel manages handle lifecycle; exactly one process can bind the endpoint at any time (`EADDRINUSE` returned to all other contenders).
2. **Live-Owner Protection (No Unsafe TTL Reclamation)**:
   - A lock owner process that is paused (GC pause, I/O wait, OS descheduling) continues to hold its OS kernel handle.
   - An expired TTL alone **never** authorizes unsafe reclamation. Contenders probe the IPC endpoint, detect the live owner, and are strictly blocked until release or timeout (`FilesystemLockTimeout`).
3. **Crash Recovery & Zero-Deadlock Guarantee**:
   - If a worker process terminates abruptly or crashes (`SIGKILL`), the OS kernel automatically and immediately closes the pipe/socket handle.
   - On POSIX, stale socket files on disk are recovered via the **Double-Checked Atomic Reclamation Protocol** (`safeReclaimStaleEndpoint`):
     - A reclaimer must acquire an exclusive `.sock.reclaim` mutex via `O_CREAT | O_EXCL` (`wx`).
     - Under the mutex, it re-probes the socket endpoint. If a newer live endpoint appeared, cleanup is strictly aborted to preserve the live socket.
     - Only if proven dead under the mutex is the stale socket file unlinked.
   - On Windows, Named Pipes reside in the Windows kernel namespace (`npfs.sys`) and leave no filesystem debris upon crash. Contenders acquire immediately.
4. **PID Reuse Immunity**:
   - Lock validity is verified via the live OS kernel handle, not by querying PID integers alone. Unrelated processes allocated a recycled PID do not hold the handle and cannot create false-positive lock states.
5. **Atomic Release & Stale Owner Containment**:
   - Releasing a lock only closes the owner's own handle and validates the fencing token. Stale workers attempting to release a newer worker's lock are rejected (`RELEASE_DENIED`).
6. **All Operations Governed**:
   `promoteFile`, `quarantineFile`, `restoreQuarantinedFile`, and `purgeQuarantinedFile` all acquire this OS lock prior to lease re-validation and syscall execution.
7. **Scope Limitation**:
   This mechanism guarantees strict cross-process mutual exclusion on single-host local storage. Multi-host distributed storage requires cloud-native object store semantics (e.g. AWS S3 conditional writes) rather than local OS synchronization.

---

## 8. API Endpoints Specification

| Method | Endpoint | Description | Status Codes |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/evidence/upload` | Multipart evidence file upload and staging | `201 Created` (`synced` or `promotion_pending`), `400 Bad Request`, `500 Server Error` |
| `GET` | `/api/evidence/:id` | Sanitized metadata (no absolute server paths disclosed) | `200 OK`, `404 Not Found` |
| `GET` | `/api/evidence/:id/download` | Binary artifact stream with sanitized `Content-Disposition` | `200 OK`, `404 Not Found` |
| `GET` | `/api/evidence/:id/status` | Real-time lifecycle, promotion state, committed reference count | `200 OK`, `404 Not Found` |
| `GET` | `/api/projects/:projectId/evidence` | Paginated workspace evidence listing with text search | `200 OK`, `400 Bad Request` |
| `POST` | `/api/decisions/:decisionId/evidence` | Links an existing evidence document to an ADR | `201 Created`, `404 Not Found` |
| `DELETE` | `/api/decisions/:decisionId/evidence/:mongoEvidenceId` | Safe unlinking / two-phase quarantine deletion | `200 OK`, `404 Not Found` |

---

## 9. Automated Verification Suite Results

Execution of the unified test harness (`npm run test:db`) validates all 50 hybrid scenarios and 81 comprehensive specification tests against isolated `causechain_test` databases:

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
✅ PASS - MongoDB Connectivity & Database Isolation (causechain_test)
✅ PASS - Model Index Initialization (collection indexes synced)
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
   CAUSECHAIN PHASE 3.2.3: HYBRID CROSS-DATABASE VERIFICATION   
===============================================================
✅ PASS - [Scenario 1] Successful Upload Lifecycle
✅ PASS - [Scenario 2] Cryptographic SHA-256 Checksum Verification
✅ PASS - [Scenario 3] Authoritative PostgreSQL Reference Commit
✅ PASS - [Scenario 4] MongoDB Staged to Active Promotion
✅ PASS - [Scenario 5] PostgreSQL Transaction Failure (Compensating Rollback)
✅ PASS - [Scenario 6] MongoDB Metadata Insertion Failure Rollback
✅ PASS - [Scenario 7] File Staging Failure Containment
✅ PASS - [Scenario 8] Promotion Failure After PG Commit (Forward Recovery)
✅ PASS - [Scenario 9] Idempotent Reconciliation Sweep
✅ PASS - [Scenario 10] Duplicate Upload Deduplication
✅ PASS - [Scenario 11] Concurrent Duplicate Upload Synchronization
✅ PASS - [Scenario 12] Multiple Decisions Referencing Single Artifact
✅ PASS - [Scenario 13] Deletion Blocked When Secondary References Exist
✅ PASS - [Scenario 14] Quarantine and Restoration Lifecycle
✅ PASS - [Scenario 15] Permanent Purge After Cooling Window (Injectable Clock)
✅ PASS - [Scenario 16] Non-Destructive Preservation Under Database Outage
✅ PASS - [Scenario 17] Retry Limit & Failed Recovery Alarm Enforcement
✅ PASS - [Scenario 18] Committed PG Reference with Staged Mongo Doc Promotion
✅ PASS - [Scenario 19] PostgreSQL Outage During Reconciliation (Defensive Preservation)
✅ PASS - [Scenario 20] Concurrent Upload and Quarantine Race Resilience
✅ PASS - [Scenario 21] Concurrent Duplicate Uploads Synchronization Barrier
✅ PASS - [Scenario 22] Concurrent Deletion Requests Coordination
✅ PASS - [Scenario 23] Two Reconciliation Workers Processing Same Document (Lease Coordination)
✅ PASS - [Scenario 24] Recovery from Interrupted Process (Filesystem Rename Succeeded, Mongo Lagged)
✅ PASS - [Scenario 25] Automatic Recovery from Interrupted Quarantine
✅ PASS - [Scenario 26] Deterministic Deletion Check-and-Act Race Containment
✅ PASS - [Scenario 27] Deterministic Purge Check-and-Act Race Containment
✅ PASS - [Scenario 28] Reconciliation Lease Expiry & Stale Worker Preemption
✅ PASS - [Scenario 29] Distributed Checksum Lease Lifecycle & Fencing Tokens
✅ PASS - [Scenario 30] Deterministic Lease-to-Filesystem Race & Fencing Guard Enforcement
✅ PASS - [Scenario 31] Compensating Rollback on Preemption During Filesystem Syscall
✅ PASS - [Scenario 32] Rollback-Interference Race: Stale Worker Rollback Forbidden
✅ PASS - [Scenario 33] Concurrent Restore vs Quarantine under Filesystem Lock
✅ PASS - [Scenario 34] Concurrent Restore vs Permanent Purge under Filesystem Lock
✅ PASS - [Scenario 35] Worker Crash Recovery (Dead PID Lock Reclamation)
✅ PASS - [Scenario 36] Recovery after Interruption during Deletion Lifecycle
✅ PASS - [Scenario 37] Database Outage during Final Purge (Non-Destructive Preservation)
✅ PASS - [Scenario 38] Cross-Process Mutual Exclusion (Separate OS Child Process)
✅ PASS - [Scenario 39] Live Owner Paused Beyond TTL (Stale Reclamation Strictly Forbidden)
✅ PASS - [Scenario 40] Two Simultaneous Stale-Lock Reclaimers (OS Kernel Mutual Exclusion)
✅ PASS - [Scenario 41] Stale Owner Resumes After DB Lease Takeover (Stale Worker Modification Forbidden)
✅ PASS - [Scenario 42] Stale Owner Attempts to Release Newer Owner's Lock (Release Atomicity)
✅ PASS - [Scenario 43] Process Crash and Automatic Lock Recovery (Zero-Deadlock Guarantee)
✅ PASS - [Scenario 44] PID Reuse Immunity (Kernel Handle vs PID Disambiguation)
✅ PASS - [Scenario 45] Concurrent Quarantine, Restore, and Purge under Corrected OS Lock
✅ PASS - [Scenario 46] Windows Named Pipe Exclusivity & Conflict Verification
✅ PASS - [Scenario 47] POSIX Stale Socket Recovery after Process Crash (Double-Checked Protocol)
✅ PASS - [Scenario 48] POSIX Concurrent Stale-Path Reclaimers (Reclaim Mutex Exclusivity)
✅ PASS - [Scenario 49] POSIX Newer Socket Appearing Between Probe and Cleanup (Double-Check Guard)
✅ PASS - [Scenario 50] POSIX Stale Worker Attempting to Remove a Newer Endpoint (Token Rejection)
HYBRID SUITE COMPLETE: 50/50 TESTS PASSED

===============================================================
                   FINAL VERIFICATION SUMMARY                  
===============================================================
Relational Layer (PostgreSQL 16): ✅ PASSED (19/19)
Document Layer (MongoDB 8.0):     ✅ PASSED (12/12)
Hybrid Layer (Cross-DB & Storage): ✅ PASSED (50/50)
===============================================================
ALL 81 CROSS-DATABASE SPECIFICATION TESTS PASSED.
```

---

## 10. Security & Validation Safeguards

1. **Path Traversal Defense**: All target storage paths are resolved and verified against `storageRoot` (`path.resolve(targetPath).startsWith(storageRoot)`). Any attempted directory traversal (`../`) raises an immediate fatal security exception.
2. **MIME & Extension Whitelist**: Files are validated against a strict whitelist (PDF, CSV, JSON, Markdown, Text, PNG, JPEG). Server-side filenames are derived exclusively from cryptographic SHA-256 digests (`{hash}.{ext}`) to neutralize untrusted client filename injection.
3. **Stream-Enforced Size Ceilings**: Files are bounded by a hard 50MB ceiling (`MAX_FILE_SIZE_BYTES = 52428800`). Streams exceeding this threshold are immediately destroyed and unlinked without loading full payloads into RAM.
4. **No Server Path Disclosure**: Client-facing API responses strip internal filesystem absolute paths, returning only relative identifiers or stream endpoints.
5. **Defensive Non-Destructive Preservation**: If any database check times out or fails during quarantine purge or reconciliation sweeps, all files are retained on disk without modification. Storage space is expendable; empirical architectural evidence is irreplaceable.

---

## 11. Remaining Limitations & Roadmap to Phase 3.3

1. **Authentication Enforcement (Scheduled for Phase 3.3)**:
   - Current endpoints include authorization-ready user stubs.
   - Phase 3.3 will activate JWT verification middleware, atomic conditional refresh token rotation, and RBAC matrix enforcement (`ADMIN`, `ARCHITECT`, `REVIEWER`, `VIEWER`).
2. **AI Document Vector Extraction (Scheduled for Phase 4)**:
   - Extracted document text is indexed via MongoDB full-text search.
   - High-dimensional semantic vector embeddings (pgvector) and multimodal LLM analysis will be attached in Phase 4 alongside Google Gemini API integration.
