# CAUSECHAIN — PHASE 5.3.4: BACKUP, RECOVERY & RECONCILIATION ARCHITECTURE

## 1. Executive Architecture Overview

CAUSECHAIN employs a hybrid persistence tier across relational metadata, document stores, and physical files:
- **Relational Metadata & Governance State:** PostgreSQL 16 (users, workspaces, project memberships, capability-based RBAC, refresh tokens, decisions, and pgvector embeddings).
- **Document & Telemetry State:** MongoDB 8.0 (evidence metadata documents, forensic events, AI agent deliberation runs, telemetry snapshots, checksum leases).
- **Binary Evidence Artifacts:** Content-addressed physical storage (`storage/evidence/{projectId}/{sha256}.{ext}`) managed through `IFileStorageService`.

Phase 5.3.4 establishes an integrated, zero-external-dependency backup, recovery, retention, durable journaling, HMAC manifest authenticity, and cross-database reconciliation subsystem.

```
+---------------------------------------------------------------------------------------------------+
|                                     BACKUP ORCHESTRATOR                                          |
|                               (COORDINATED_SEQUENTIAL_SNAPSHOT)                                   |
|                          HMAC-SHA256 Manifest Authenticity & Signing                              |
+---------------------------------------------------------------------------------------------------+
                               |                             |                             |
                               v                             v                             v
+-------------------------------+ +-------------------------------+ +-------------------------------+
|    POSTGRESQL BACKUP SERVICE  | |     MONGODB BACKUP SERVICE    | |    EVIDENCE STORAGE SERVICE   |
|-------------------------------| |-------------------------------| |-------------------------------|
| - Custom Archive Format (-Fc) | | - Canonical Extended JSON     | | - Streaming I/O chunking      |
| - Dual Discovery (Host/Docker)| |   (EJSON v2, relaxed=false)   | | - Per-file SHA-256 validation |
| - Least-privilege restore     | | - Gzip stream compression     | | - Durable on-disk journaling  |
|   (--no-owner, --no-priv)     | | - Index & validator capture   | | - PREPARED -> PROMOTING ->    |
| - Pre-restore SHA-256 audit   | | - Pre-restore SHA-256 audit   | |   COMMITTED / ROLLBACK        |
| - Destructive overwrite guard | | - Destructive overwrite guard | | - Strict path containment     |
+-------------------------------+ +-------------------------------+ +-------------------------------+
                               |                             |                             |
                               +-----------------------------+-----------------------------+
                                                             |
                                                             v
+---------------------------------------------------------------------------------------------------+
|                                  RETENTION & RECONCILIATION                                       |
|---------------------------------------------------------------------------------------------------|
| - Strict retention: Max count (default 7) + Max age (default 30 days)                             |
| - Safety invariant: The newest valid backup is NEVER deleted under any circumstance               |
| - Cross-DB Reconciliation: Audits PG, Mongo, and physical files for missing or orphaned entities  |
| - Read-only default: Repairs require explicit authorizeRepair; ZERO automatic evidence deletion   |
| - Project isolation: Scoped reconciliation restricts evaluation strictly to targeted project       |
| - Administrative API: Protected by authenticate, requireGlobalAdmin, and csrfGuard                |
+---------------------------------------------------------------------------------------------------+
```

---

## 2. Component Subsystems & Implementation Details

### 2.1 PostgreSQL Backup Subsystem (`postgresBackup.service.ts`)
- **Format:** PostgreSQL Custom Archive (`-Fc`). Incorporates built-in table of contents compression, supports parallel schema/data restoration, and permits selective object recovery via `pg_restore`.
- **Dual Execution Discovery:**
  1. *Native Host Discovery:* Scans the host environment for `pg_dump` and `pg_restore` binaries.
  2. *Containerized Docker Discovery:* When host CLI tools are absent, automatically detects and executes through `docker exec causechain-postgres pg_dump` and `docker exec causechain-postgres pg_restore`.
- **Atomic Staging:** Backups write first to `.staging/{backupId}_postgres.dump.tmp`. Only after the process exits cleanly (exit code 0) and the file's SHA-256 is computed is it atomically renamed to the final destination.
- **Least-Privilege Operation & Role Boundary:**
  - Backup role: `causechain_backup_nonroot` (`rolsuper = false`, granted `pg_read_all_data`). Can execute `pg_dump -Fc` without superuser permissions.
  - Restore role: `causechain_restore_nonroot` (`rolsuper = false`, granted `CREATEDB`, and `CREATE, USAGE` on schema).
  - Restoration command: `pg_restore` is executed with `--no-owner` and `--no-privileges`. This allows restoration by non-superuser application roles without requiring superuser privileges to transfer ownership or alter system roles.
  - Zero credential leakage: Passwords are never passed as command-line arguments (strictly isolated in process environment variables `PGPASSWORD` or container internal authentication).
  - Schema, data, sequence, and constraint integrity: Verified restoration of all 16 tables, primary keys, foreign key constraints, default sequences, and vector columns.
- **pgvector Extension Privilege Handling:**
  - In PostgreSQL 16, query inspection (`SELECT name, default_version, installed_version, trusted FROM pg_available_extension_versions WHERE name = 'vector'`) confirms that `vector` has `trusted = false`.
  - Non-superusers cannot execute `CREATE EXTENSION vector`.
  - Therefore, isolated target recovery databases must be pre-provisioned by administrative automation or database templates (`CREATE EXTENSION IF NOT EXISTS vector;`) prior to running a non-superuser restore.
- **Fail-Closed Pre-Restoration Verification:** Computes the SHA-256 digest of the archive and compares it to `postgres_manifest.json`. Any divergence aborts before database invocation.
- **Destructive Overwrite Guard:** Restores targeting active databases (`causechain_dev`, `causechain_prod`, `causechain_production`) fail closed unless `allowDestructiveOverwrite: true` is explicitly authorized.

### 2.2 MongoDB Backup Subsystem (`mongoBackup.service.ts`)
- **Format:** Canonical Extended JSON (RFC MongoDB EJSON v2, `relaxed: false`) compressed in a gzip stream (`.archive.gz`).
- **Zero-Binary Dependency:** Eliminates dependence on external `mongodump`/`mongorestore` binaries by streaming directly through `mongoose.mongo.BSON.EJSON`.
- **Exact BSON Type Preservation:**
  - `ObjectId`: Serialized as `{"$oid": "..."}`, parsed back as `BSON.ObjectId`.
  - `Date`: Serialized as `{"$date": {"$numberLong": "..."}}`, parsed back as native JavaScript `Date`.
  - `Binary`: Serialized as `{"$binary": {"base64": "...", "subType": "00"}}`, parsed back as `BSON.Binary`.
  - `Decimal128`: Serialized as `{"$numberDecimal": "..."}`, parsed back as `BSON.Decimal128`.
  - `Long`: Serialized as `{"$numberLong": "..."}`, parsed back as `BSON.Long`.
  - Nested objects, arrays, and explicit `null` fields are 100% preserved.
- **Complete Schema and Index Capture:**
  - Captures collection options, including JSON Schema validators (`$jsonSchema`) and capped collection options.
  - Reconstructs single, compound, unique, sparse, TTL (`expireAfterSeconds`), partial filter (`partialFilterExpression`), and full-text (`weights`) indexes.
- **Streaming Pipeline:** Pipes `zlib.createGzip()` to a file write stream, computing the archive's cryptographic SHA-256 hash upon stream closure.

### 2.3 Physical Evidence Storage Backup Subsystem (`evidenceBackup.service.ts`)
- **Interface Driven:** Consumes `IFileStorageService` (`LocalFileStorageService`), preserving storage engine abstraction.
- **Streaming Chunk Processing:** Streams binary files from disk directly to `.staging/{backupId}/evidence_payload/{projectId}/{fileName}` via Node.js `stream/promises` pipeline, preventing Node memory exhaustion.
- **Per-File & Aggregate Cryptographic Validation:**
  - Computes individual SHA-256 checksums for each file payload.
  - Feeds individual hashes into an aggregate SHA-256 hash tree stored in `evidence_manifest.json`.
- **Strict Path Containment (`assertPathContained`):**
  - Uses `path.relative` to ensure files resolve within the target storage root.
  - Enforces boundary delimiter checks (`resolvedTarget !== resolvedRoot && !resolvedTarget.startsWith(resolvedRoot + path.sep)`), strictly preventing sibling directory escapes (e.g. `/var/storage_fake` escaping `/var/storage`).
  - Traverses ancestor directories using `fs.realpathSync` to detect symlink escapes.
  - Explicitly rejects symlink destinations (`fs.lstatSync().isSymbolicLink()`).
- **Durable On-Disk Restore Journal & Deterministic Crash Recovery:**
  - Restoration state is tracked on disk in `.restore_journals/{backupId}.journal.json` across 5 explicit states:
    1. `PREPARED`: Staged files validated and rollback backup copies prepared.
    2. `PROMOTING`: Files are actively being promoted to production destination.
    3. `COMMITTED`: All files promoted and verified.
    4. `ROLLBACK_REQUIRED`: Crash or interruption occurred during promotion; rollback pending.
    5. `ROLLED_BACK`: Original files restored and orphaned new files purged.
  - **Durability Guarantee Boundary & Node.js Filesystem Limits:**
    - *Process-Crash & Exception Recovery:* Fully guaranteed via synchronous on-disk journaling (`.restore_journals/`) and `fs.fsyncSync` on every journal state transition. If the Node.js process is abruptly terminated (`kill -9`, SIGKILL, uncaught exception, or segfault), `recoverInterruptedRestore` detects the uncommitted state and safely reverts all partially promoted files.
    - *File-Data Synchronization:* Explicitly guaranteed for file data and file-level metadata via synchronous `fs.writeSync(fd, payload)` followed immediately by `fs.fsyncSync(fd)` prior to closing file descriptors or advancing journal states.
    - *Directory-Entry & Rename Durability:* Filesystem rename operations (`fs.renameSync(staging, target)`) and directory creation (`fs.mkdirSync`) modify directory entries in the filesystem table. In POSIX/Linux, persisting directory modifications requires an explicit directory-level `fsync(dir_fd)`. However, in Node.js on Windows/NTFS (and in portable Node runtime bindings generally), opening a directory descriptor for `fsync` is neither portable nor supported (`EISDIR` / `EPERM`).
    - *Power-Loss Durability Boundary:* Because directory-level `fsync` cannot be portably invoked in Node.js on Windows/NTFS, and underlying storage controllers/OS disk caches may buffer unwritten directory entries, **universal power-loss durability cannot be claimed**. Sudden, ungraceful power loss to the host machine could leave directory rename entries uncommitted if the host hardware cache was not flushed. Therefore, the implementation guarantees **Process-Crash Recovery** and **File-Data Synchronization**, while power-loss durability remains subject to host OS filesystem write barriers and hardware cache flushing policies.
  - **Six Interruption Cases Verified:**
    1. *Case 1 (Interruption before promotion):* Restore interrupted while in `PREPARED` state before any active files were modified. Recovery cleans staging/rollback copies and unlinks journal without modifying production files.
    2. *Case 2 (Interruption after first promotion):* Restore interrupted after file 1 promoted, file 2 still in staging. Recovery unlinks file 1, restores pre-existing copy from rollback, and cleans staging.
    3. *Case 3 (Interruption during subsequent promotion):* Mid-copy interruption where target file is incomplete or missing in journal record. Recovery unlinks partial target file and restores pre-existing version from rollback.
    4. *Case 4 (Interruption after all promotions before commit):* All files promoted, but process died before journal record transitioned to `COMMITTED`. Recovery fails closed, treating uncommitted restore as unconfirmed, and safely reverts to pre-restore baseline.
    5. *Case 5 (Interruption during rollback):* Process crashed while executing rollback (`ROLLBACK_REQUIRED`). Subsequent recovery resumes rollback from journal safely.
    6. *Case 6 (Interruption during recovery of an interrupted rollback):* Idempotent recovery routine can be called repeatedly without throwing errors or corrupting data.
  - **Process-Restart Recovery:** Verified in an independent Node.js child process (`child_process.spawnSync`) to confirm cross-process recovery resilience.
  - `recoverAllInterruptedRestores(root)` automatically audits and rolls back any pending journals on service startup.

### 2.4 Orchestration, Manifest Authenticity & Signing (`backupOrchestrator.service.ts`)
- **Consistency Model:** `COORDINATED_SEQUENTIAL_SNAPSHOT`.
  1. Snapshot PostgreSQL state (relational records, decisions, vector refs).
  2. Snapshot MongoDB state (evidence metadata, forensic logs, AI agent runs).
  3. Snapshot Physical Evidence files referenced across both databases.
  4. Aggregate individual component manifests into a root `full_system_manifest.json`.
  5. Compute HMAC-SHA256 signature over canonical manifest representation when signing secret is configured.
  6. Execute immediate end-to-end verification of all component archives and on-disk manifest files (`postgres_manifest.json`, `mongo_manifest.json`, `evidence_manifest.json`).
- **HMAC Manifest Authenticity & 11 Corruption/Tamper Cases:**
  - Computes `HMAC-SHA256` over the canonical pipe-delimited payload containing all restore-critical metadata: `backupId|timestamp|application|version|gitCheckpoint|consistencyModel|totalSizeBytes|pgBackupId:fileName:checksum|mongoBackupId:fileName:checksum:format|evidenceBackupId:fileName:checksum:totalFiles:totalSize`.
  - Secret key configured via `BACKUP_HMAC_SECRET` (isolated from the backup payload directory).
  - Verification uses `crypto.timingSafeEqual` with buffer length validation to prevent timing attacks.
  - Validated against all 11 corruption and tampering cases:
    1. Changed PG artifact (`postgres.dump` corrupted)
    2. Changed Mongo artifact (`mongodb.archive.gz` corrupted)
    3. Changed evidence artifact (payload file corrupted)
    4. Changed component manifest (`postgres_manifest.json` altered)
    5. Changed root manifest (`full_system_manifest.json` altered)
    6. Changed component backup ID (cross-job manifest mismatch)
    7. Missing signature (signature object omitted)
    8. Invalid signature (signature digest tampered)
    9. Wrong HMAC key (different signing key used)
    10. Missing HMAC key (verification key not configured)
    11. Tampered restore-critical metadata (`totalSizeBytes` altered in manifest)
- **Strict Component ID Linkage:** Verifies that `manifest.backupId` matches across all component manifests (`manifest.components.postgres.backupId === manifest.backupId`, etc.). Rejects any cross-job manifest mixing.
- **Concurrency Mutex Lock:** Process-local lock preventing concurrent backup collisions. If a backup is actively running, subsequent requests fail with an immediate error (`Concurrent backup rejected`).

### 2.5 Cross-Database Reconciliation Subsystem (`crossDbReconciliation.service.ts`)
- **Three-Way Consistency Audit:**
  - Audits relational references in PostgreSQL (`DecisionEvidenceRef`), document metadata in MongoDB (`EvidenceDocument`), and physical binary specimens in filesystem storage (`LocalFileStorageService`).
  - Identifies 4 discrepancy classes:
    1. `MISSING_PHYSICAL_FILE`: MongoDB document exists but binary file missing on disk (CRITICAL).
    2. `CHECKSUM_MISMATCH`: File on disk diverges from cryptographic SHA-256 in MongoDB (CRITICAL).
    3. `ORPHANED_MONGO_DOC`: MongoDB document not referenced by any PostgreSQL decision (WARNING).
    4. `ORPHANED_PHYSICAL_FILE`: Binary specimen on disk with no database references (WARNING).
- **Dual-Store Durable Audit Trail Architecture:**
  - Reconciliation actions (audits, repairs, failed operations) are persisted across a dual-store architecture:
    1. **Primary Collection:** MongoDB `reconciliation_audit_logs` (Mongoose model with immutable fields, unique index on `audit_id`, and `created_at` ordering).
    2. **Synchronous Local Journal:** Filesystem append-only JSONL journal (`storage/evidence/.audit/reconciliation_audit.jsonl`), written synchronously with `fs.fsyncSync`.
  - **Stable Audit ID Deduplication:** Every audit entry is stamped with a unique, stable `auditId` (e.g. `rec_audit_<timestamp>_<hex>`). This stable ID prevents duplicate records across retries or synchronization passes.
  - **Store Outage Resilience Matrix:**
    - *MongoDB Write Fails, Filesystem Succeeds:* Logged to local journal with `syncStatus: 'FILE_ONLY'`.
    - *Filesystem Write Fails, MongoDB Succeeds:* Logged to MongoDB with `syncStatus: 'MONGO_ONLY'`.
    - *Both Stores Succeed:* Logged across both stores with `syncStatus: 'DUAL_PERSISTED'`.
    - *Both Stores Fail:* Fails closed with an explicit critical audit error (`Critical Audit Failure: Unable to persist reconciliation audit record`).
  - **MongoDB Reconnect Backfill (`syncPendingAuditEntries`):** When MongoDB connectivity is restored after an outage, calling `syncPendingAuditEntries()` scans `.audit/reconciliation_audit.jsonl`, deduplicates via `audit_id`, and backfills any `FILE_ONLY` entries to MongoDB, transitioning their status to `DUAL_PERSISTED`.
  - **Cross-Restart Query Deduplication (`getDurableAuditTrail`):** Merges records from both MongoDB and the local filesystem JSONL file into an in-memory Map keyed by `auditId`, deduplicating entries across process restarts.
- **Authorization & Safety Invariants:**
  - Default read-only safety (`isAuditOnly: true`). HTTP `GET` requests never mutate state.
  - State mutations require explicit `POST /api/admin/reconciliation/repair` with `authorizeRepair: true`, `csrfGuard`, and global administrator authorization.
  - **Zero Automatic Deletion of Active Evidence:** Repair operations *never* delete active evidence files on disk. Deletions are strictly restricted to orphaned `.staging/` files older than 24 hours.

---

## 3. Known Consistency Model & Scheduling Limitations

> [!IMPORTANT]
> ### 1. Sequential Snapshot Limitation
> The `COORDINATED_SEQUENTIAL_SNAPSHOT` consistency model snapshots PostgreSQL, MongoDB, and Evidence storage sequentially.
> - **Boundary:** This is **not a globally atomic snapshot** across heterogeneous storage systems. There is no distributed two-phase commit (2PC) or distributed transactional snapshot spanning PostgreSQL, MongoDB, and local NTFS/ext4 filesystems.
> - **Implication:** High-frequency writes occurring during the brief backup window (~1-2 seconds) could theoretically record a PostgreSQL row whose MongoDB document was written immediately after the MongoDB snapshot phase.
> - **Mitigation:** The Cross-Database Reconciliation Subsystem (`CrossDbReconciliationService`) exists specifically to audit and detect any inter-database boundary skew.
>
> ### 2. Process-Local Scheduler Limitation
> The backup scheduler (`backupScheduler.service.ts`) runs as an in-process interval timer with an in-memory execution lock.
> - **Boundary:** In a horizontally scaled multi-instance deployment (e.g. 3 backend containers behind a load balancer), independent scheduler instances would run concurrently without a shared distributed lock (such as Redis Redlock or PostgreSQL advisory lock `pg_try_advisory_lock`).
> - **Current Verification:** Verified for single-instance / standalone production deployments. In multi-instance deployments, scheduled backups should be triggered via an external orchestrator (e.g., cron job or Kubernetes CronJob) targeting the `/api/admin/backups` endpoint, or a PostgreSQL advisory lock should be added to the scheduler.

---

## 4. Failure Scenarios vs Test Suite Assertions

A crucial architectural distinction exists between high-level **Disaster Recovery Failure Scenarios** and **Individual Test Assertions**:

- **15 Disaster Recovery Failure Scenarios:** High-level failure models and fault categories defined in the Disaster Recovery Architecture and Incident Runbook.
- **84 Individual Test Assertions:** Granular, deterministic programmatic assertions executed by `verifyDisasterRecoverySimulation.ts` across 21 test sections to empirically prove the resilience of each mechanism.

### Mapping of Failure Scenarios to Test Sections

| Incident / Scenario ID | Operational Failure Mode | Covered in DR Suite Section | Number of Assertions |
| :--- | :--- | :--- | :--- |
| **Scenario 1** | Total PostgreSQL database loss | Section 1 (PostgreSQL Backup & Isolated Restore) | 3 assertions (1.1 - 1.3) |
| **Scenario 2** | Total MongoDB collection loss | Section 2 (MongoDB BSON Fidelity Backup & Restore) | 4 assertions (2.1 - 2.4) |
| **Scenario 3** | Total Evidence binary storage loss | Section 3 (Evidence File Backup & Multi-Specimen Restore) | 2 assertions (3.1 - 3.2) |
| **Scenario 4** | Corrupted PostgreSQL archive dump | Section 4 (Corrupted PostgreSQL Archive Rejection) | 1 assertion (4.1) |
| **Scenario 5** | Corrupted MongoDB gzip archive | Section 5 (Corrupted MongoDB Archive Rejection) | 1 assertion (5.1) |
| **Scenario 6** | Corrupted / tampered physical evidence | Section 6 (Evidence Checksum Mismatch Rejection) | 1 assertion (6.1) |
| **Scenario 7** | Interrupted backup process crash | Section 7 (Interrupted Backup Recovery & Detection) | 1 assertion (7.1) |
| **Scenario 8** | Database references missing physical file | Section 8 (Missing Evidence File Detection) | 1 assertion (8.1) |
| **Scenario 9** | Unregistered / orphaned physical file on disk | Section 9 (Orphaned Physical File Detection) | 1 assertion (9.1) |
| **Scenario 10** | Partial component backup failure | Section 10 (Partial Component Backup Failure Handling) | 1 assertion (10.1) |
| **Scenario 11** | Concurrent backup collision race | Section 11 (Concurrent Backup Mutex Lock) | 1 assertion (11.1) |
| **Scenario 12** | Failed restore leaving storage corrupted | Section 12 (Failed Restore Preserving Original Data) | 1 assertion (12.1) |
| **Scenario 13** | Manifest tampering & cross-job mixing | Section 13 (Manifest Tampering & Component Linkage) | 2 assertions (13.1 - 13.2) |
| **Scenario 14** | Retention policy pruning valid backups | Section 14 (Retention Preserving Latest Valid Backup) | 1 assertion (14.1) |
| **Scenario 15** | Full multi-component recovery skew | Section 15 (Full Recovery Coordinated Consistency) | 2 assertions (15.1 - 15.2) |
| **Section 16** | Overwrite & path traversal boundaries | Section 16 (Security Boundaries & Overwrite Guard) | 7 assertions (16.1 - 16.4) |
| **Section 17** | Abrupt process termination during promotion | Section 17 (Durable Restore Journal Crash Recovery: Cases 1-6 & Restart) | 7 assertions (17.1 - 17.7) |
| **Section 18** | Traversal, sibling prefix & symlink escape | Section 18 (Strict Path Containment & Encoded Traversal Defense) | 7 assertions (18.1 - 18.7) |
| **Section 19** | Manifest forgery & component loss on disk | Section 19 (Manifest Authenticity & HMAC Verification: 18 Cases) | 18 assertions (19.1 - 19.18) |
| **Section 20** | Non-superuser restore command permissions | Section 20 (PostgreSQL Least-Privilege & pgvector Untrusted Verification) | 7 assertions (20.1 - 20.7) |
| **Section 21** | State mutation during read-only audit | Section 21 (Reconciliation Authorization, POST Repair & Dual-Store Trail)| 15 assertions (21.1 - 21.15) |
| **TOTAL** | **15 Core Disaster Scenarios + 6 Safety Invariants** | **21 Verification Sections** | **84 Passing Assertions** |

---

## 5. Empirical Durations vs Production Recovery Objectives

A clear distinction must be made between **Empirical Benchmark Durations** measured on the local verification fixture dataset and **Enterprise Operational Recovery Objectives (RTO/RPO)**:

| Metric | Target Enterprise Objective (SLA) | Empirical Test Benchmark (Fixture Dataset) | Measurement Conditions |
| :--- | :--- | :--- | :--- |
| **Recovery Point Objective (RPO)** | **< 24 Hours** (Daily schedule) or **< 1 Hour** (On-demand) | **Zero data loss** at snapshot boundary | Coordinated sequential snapshot boundary |
| **Full Backup Execution Time** | **< 15 Minutes** (Production volume) | **1.28 Seconds** (1,281 ms) | 16 PG tables, 6 Mongo collections, 3 binary specimens (219 KB) |
| **Full Recovery Time (RTO)** | **< 30 Minutes** (Production volume) | **3.26 Seconds** (3,260 ms) | Cold restore of PG schema/data, Mongo BSON, and verified evidence files |

On enterprise datasets with gigabytes of evidence specimens, RTO will scale proportionally with filesystem and disk I/O throughput. The streaming I/O architecture ensures linear time complexity $O(N)$ with constant memory consumption $O(1)$.

---

## 6. Manifest Schemas

### 6.1 PostgreSQL Manifest (`postgres_manifest.json`)
```json
{
  "backupId": "cc_backup_2026-11-22T13-33-16-242Z_93d3adca",
  "component": "postgres",
  "database": "causechain_dev",
  "format": "custom",
  "timestamp": "2026-11-22T13:33:16.242Z",
  "fileSize": 45508,
  "checksumSha256": "92e06900af90ea445e22653267b36152aa9adacb372a9ca6dfee939dbcc24a54",
  "fileName": "cc_backup_2026-11-22T13-33-16-242Z_93d3adca_postgres.dump",
  "executionDurationMs": 284,
  "gitCheckpoint": "ab314ed",
  "applicationVersion": "0.1.0",
  "status": "COMPLETED",
  "executionMode": "docker_container"
}
```

### 6.2 MongoDB Manifest (`mongo_manifest.json`)
```json
{
  "backupId": "cc_backup_2026-11-22T13-33-16-242Z_93d3adca",
  "component": "mongodb",
  "database": "causechain_dev",
  "format": "gzip_archive",
  "serializationFormat": "canonical_ejson_v2",
  "timestamp": "2026-11-22T13:33:16.526Z",
  "fileSize": 10327,
  "checksumSha256": "bab51b068f72...",
  "fileName": "cc_backup_2026-11-22T13-33-16-242Z_93d3adca_mongodb.archive.gz",
  "executionDurationMs": 112,
  "collections": [
    {
      "name": "evidence_documents",
      "documentCount": 3,
      "indexCount": 4,
      "indexes": [
        { "name": "_id_", "key": { "_id": 1 } },
        { "name": "project_id_1", "key": { "project_id": 1 }, "unique": false },
        { "name": "checksum_sha256_1", "key": { "checksum_sha256": 1 }, "unique": true }
      ]
    },
    { "name": "telemetry_snapshots", "documentCount": 0, "indexCount": 1, "indexes": [] },
    { "name": "ai_agent_runs", "documentCount": 8, "indexCount": 2, "indexes": [] },
    { "name": "forensic_events", "documentCount": 0, "indexCount": 1, "indexes": [] },
    { "name": "checksum_leases", "documentCount": 0, "indexCount": 1, "indexes": [] }
  ],
  "status": "COMPLETED",
  "executionMode": "programmatic_archive"
}
```

### 6.3 Evidence Storage Manifest (`evidence_manifest.json`)
```json
{
  "backupId": "cc_backup_2026-11-22T13-33-16-242Z_93d3adca",
  "component": "evidence_files",
  "timestamp": "2026-11-22T13:33:16.638Z",
  "totalFiles": 3,
  "totalSizeBytes": 163840,
  "checksumSha256": "a3b98c...",
  "fileName": "evidence_payload",
  "executionDurationMs": 42,
  "files": [
    {
      "evidenceId": "specimen_10k",
      "projectId": "proj-dr-sim-01",
      "originalStorageKey": "storage/evidence/proj-dr-sim-01/specimen_10k.dat",
      "relativeBackupPath": "evidence_payload/proj-dr-sim-01/specimen_10k.dat",
      "checksumSha256": "4faf...",
      "fileSizeBytes": 10240,
      "mimeType": "application/octet-stream",
      "fileName": "specimen_10k.dat"
    }
  ],
  "status": "COMPLETED"
}
```

### 6.4 Full-System Manifest (`full_system_manifest.json`)
```json
{
  "backupId": "cc_backup_2026-11-22T13-33-16-242Z_93d3adca",
  "timestamp": "2026-11-22T13:33:16.242Z",
  "application": "CAUSECHAIN",
  "version": "0.1.0",
  "gitCheckpoint": "ab314ed",
  "status": "COMPLETED",
  "durationMs": 1281,
  "totalSizeBytes": 219675,
  "backupDirectory": "C:\\Users\\testp\\Desktop\\PROJECTS\\CAUSECHAIN\\backups\\cc_backup_2026-11-22T13-33-16-242Z_93d3adca",
  "components": {
    "postgres": { "backupId": "cc_backup_2026-11-22T13-33-16-242Z_93d3adca", "...": "PostgresBackupManifest" },
    "mongodb": { "backupId": "cc_backup_2026-11-22T13-33-16-242Z_93d3adca", "...": "MongoBackupManifest" },
    "evidence": { "backupId": "cc_backup_2026-11-22T13-33-16-242Z_93d3adca", "...": "EvidenceBackupManifest" }
  },
  "consistencyModel": "COORDINATED_SEQUENTIAL_SNAPSHOT",
  "signature": {
    "algorithm": "HMAC-SHA256",
    "signature": "51c1096bf4ff857d...",
    "signedAt": "2026-11-22T13:33:17.523Z"
  },
  "verification": {
    "verifiedAt": "2026-11-22T13:33:17.525Z",
    "valid": true,
    "details": "All component manifests and SHA-256 checksums verified successfully."
  }
}
```

---

## 7. Retention & Lifecycle Subsystem (`retention.service.ts`)

1. **Configurable Count & Age Caps:**
   - `BACKUP_RETENTION_COUNT` (default: 7 copies).
   - `BACKUP_RETENTION_DAYS` (default: 30 days).
2. **Strict Preservation of Newest Valid Backup:** The newest valid backup is **never** pruned under any circumstance, even if count or age thresholds are exceeded.
3. **Active Lock Protection:** In-progress backups are locked in memory (`lockedBackups`), protecting them from concurrent pruning.
4. **Structured Audit Logging:** Pruning emits structured logs detailing backup ID, age in days, freed storage bytes, and reason (`EXCEEDED_COUNT` or `EXCEEDED_AGE`).

---

## 8. Cross-Database Reconciliation Engine (`crossDbReconciliation.service.ts`)

Audits PostgreSQL, MongoDB, and physical storage for anomalies:

| Category | Severity | Detection Logic | Remediation Path |
| :--- | :--- | :--- | :--- |
| `MISSING_PHYSICAL_FILE` | **CRITICAL** | MongoDB `EvidenceDocument` exists, but physical file does not exist at `storage_path`. | Mark evidence as unverified/missing; alert administrator; restore from backup. |
| `ORPHANED_PHYSICAL_FILE` | **WARNING** | Physical file exists on disk within project storage directory, but no MongoDB record references it. | Quarantine file to `.quarantine/` or register unlinked specimen. |
| `MISSING_MONGO_DOC` | **CRITICAL** | PostgreSQL `DecisionEvidenceRef` points to MongoDB ID that does not exist in MongoDB. | Clean up dead foreign reference or flag decision record for review. |
| `ORPHANED_MONGO_DOC` | **WARNING** | Active MongoDB `EvidenceDocument` exists with no linked PostgreSQL decision references. | Link document to an ADR or transition to archived. |
| `CHECKSUM_MISMATCH` | **CRITICAL** | Physical file on disk exists, but its SHA-256 differs from `checksum_sha256` recorded in MongoDB. | Move corrupted file to `.quarantine/` immediately; flag tampering incident. |
| `STALLED_RECOVERY` | **WARNING** | Files remaining in `.staging/` older than 24 hours. | Clean up abandoned staging fragments. |
| `INCOMPLETE_BACKUP` | **WARNING** | Backup directory lacking `full_system_manifest.json` or containing corrupted JSON. | Quarantine or delete unrecoverable backup directory. |

### Reconciliation Safety Invariants & Audit Trail
1. **Read-Only Default:** Audits execute in read-only mode by default (`isAuditOnly: true`, `repairedCount: undefined`). State mutations require explicit `authorizeRepair: true`.
2. **GET Method Immutability:** `GET /api/admin/reconciliation` strictly rejects `authorizeRepair=true` with HTTP 400 (`REPAIR_REQUIRES_POST`). HTTP GET requests can never trigger mutations or deletions.
3. **Dedicated Mutation Endpoint:** State mutations are strictly isolated to `POST /api/admin/reconciliation/repair`, protected by `authenticate`, `requireGlobalAdmin`, and `csrfGuard`.
4. **Project-Scoped Isolation:** Audits can be restricted to a single project via `projectId`. Evaluation and repairs are strictly confined to the targeted project boundary.
5. **Zero Automatic Evidence Deletion:** Even when `authorizeRepair: true` is passed, active evidence files and database documents are **NEVER** deleted. Automated repair is strictly limited to purging abandoned staging files (`.staging/`) older than 24 hours.
6. **Durable Multi-Tier Audit Trail:** Every repair operation generates an append-only, immutable audit entry (`ReconciliationAuditEntry`) recording `actorIdentity`, ISO `timestamp`, `operation` (e.g. `PURGE_STALE_STAGING_FILE`), `target` path, `reason`, `result` (`SUCCESS` or `FAILED`), and `failureDetails`.
   - *Tier 1 (MongoDB Primary Persistence):* Persisted to MongoDB collection `reconciliation_audit_logs` via `ReconciliationAuditLogModel`. All fields enforce `immutable: true` and `timestamps: { createdAt: 'created_at', updatedAt: false }`.
   - *Tier 2 (Synchronous File-Backed Journaling):* Synchronously written to `.audit/reconciliation_audit.jsonl` using `fs.openSync`, `fs.writeSync`, and `fs.fsyncSync`, guaranteeing zero data loss across process crashes and restarts.
   - *Retrieval & Querying:* Exposed exclusively via `GET /api/admin/reconciliation/audit-trail`, protected by `requireGlobalAdmin()`. Ordinary project users have zero read or write access.

---

## 9. Administrative API & Security Architecture (`backup.routes.ts`, `backup.controller.ts`)

Mounted under `/api/admin/backups` and `/api/admin/reconciliation`:
- **Global Admin RBAC (`requireGlobalAdmin`):** Regular users, project supervisors, and responders are rejected with HTTP 403 `FORBIDDEN_GLOBAL_ADMIN_REQUIRED`.
- **CSRF Origin Guard (`csrfGuard`):** All state-changing mutations (`POST`) require authorized `Origin` or `Referer` headers matching production CORS policy.
- **Strict Separation of Concerns:**
  - `GET /api/admin/reconciliation`: Diagnostic read-only audit. Rejects `authorizeRepair=true` with HTTP 400.
  - `POST /api/admin/reconciliation/repair`: Authorized repair execution capturing `actorIdentity` in durable audit logs.
  - `GET /api/admin/reconciliation/audit-trail`: Privileged retrieval of historical audit records surviving server restarts.
- **Strict Path Traversal Immunity:** Parameter `:backupId` is audited against `/^[a-zA-Z0-9_-]+$/`. Traversal attacks (`../../etc/passwd`, `..\..\windows\system32`, null bytes) are rejected with HTTP 400 `INVALID_BACKUP_ID`.
