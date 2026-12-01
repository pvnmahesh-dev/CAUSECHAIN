# CAUSECHAIN — PHASE 5.3.4: DISASTER RECOVERY & INCIDENT RUNBOOK

## 1. Recovery Objectives (RTO & RPO)

| Metric | Target Enterprise Objective (SLA) | Empirically Measured Test Result | Operational Scope |
| :--- | :--- | :--- | :--- |
| **Recovery Point Objective (RPO)** | **< 24 Hours** (Automated daily scheduled backup) or **< 1 Hour** on demand | **Zero data loss** between coordinated sequential snapshot boundaries | Snapshot boundary granularity |
| **Recovery Time Objective (RTO)** | **< 30 Minutes** (Full system cold recovery at scale) | **~3.26 Seconds** (Empirical cold recovery across isolated PostgreSQL, MongoDB, and Evidence storage on test fixtures) | Locally verified standalone container/service tier |

---

## 2. Emergency Operational Commands & Environment Setup

### 2.1 Essential CLI & Container Operations

#### PostgreSQL Environment
```powershell
# Check PostgreSQL container health
docker ps --filter "name=causechain-postgres"

# Inspect PostgreSQL logs
docker logs causechain-postgres --tail 100

# Verify connectivity inside PostgreSQL container
docker exec -i causechain-postgres psql -U causechain -d causechain_dev -c "SELECT COUNT(*) FROM \"projects\";"

# Manual on-demand dump from container (least-privileged custom format)
docker exec -i causechain-postgres pg_dump -U causechain -Fc causechain_dev > manual_recovery.dump

# Manual isolated restore into container (least-privileged with --no-owner --no-privileges)
# NOTE: pgvector extension (trusted = false) MUST be pre-provisioned by administrative automation
docker exec -i causechain-postgres psql -U causechain -c "DROP DATABASE IF EXISTS causechain_recovery_sandbox;"
docker exec -i causechain-postgres psql -U causechain -c "CREATE DATABASE causechain_recovery_sandbox;"
docker exec -i causechain-postgres psql -U causechain -d causechain_recovery_sandbox -c "CREATE EXTENSION IF NOT EXISTS vector;"
docker exec -i causechain-postgres pg_restore -U causechain_restore_nonroot -d causechain_recovery_sandbox --clean --if-exists --no-owner --no-privileges manual_recovery.dump
```

#### MongoDB Environment
```powershell
# Check native Windows MongoDB service status
Get-Service -Name MongoDB

# Start/Restart MongoDB service
Restart-Service -Name MongoDB

# Ping MongoDB directly via mongosh
mongosh "mongodb://127.0.0.1:27017/causechain_dev" --eval "db.adminCommand('ping')"
```

#### Physical Evidence Storage
```powershell
# Inspect storage root and project subdirectories
Get-ChildItem -Path "c:\Users\testp\Desktop\PROJECTS\CAUSECHAIN\storage\evidence"

# Inspect staging, rollback, and journal folders
Get-ChildItem -Path "c:\Users\testp\Desktop\PROJECTS\CAUSECHAIN\storage\evidence\.staging"
Get-ChildItem -Path "c:\Users\testp\Desktop\PROJECTS\CAUSECHAIN\storage\evidence\.rollback_restore"
Get-ChildItem -Path "c:\Users\testp\Desktop\PROJECTS\CAUSECHAIN\storage\evidence\.restore_journals"
```

---

## 3. Step-by-Step Incident Response Procedures (15 Failure Modes)

### Incident 1: Total PostgreSQL Database Corruption or Loss
1. **Declare Incident:** Halt frontend traffic or place backend into maintenance mode (`MAINTENANCE_MODE=true`).
2. **Locate Latest Valid Backup:**
   Inspect the newest backup directory under `backups/`:
   ```powershell
   Get-ChildItem -Directory backups | Sort-Object CreationTime -Descending | Select-Object -First 1
   ```
3. **Verify Archive Cryptographic Integrity & Manifest Authenticity:**
   Verify `full_system_manifest.json`, verify HMAC-SHA256 signature, and verify file SHA-256:
   ```powershell
   npm --prefix backend run test:dr
   ```
4. **Restore to Isolated Staging Database First:**
   Execute restoration targeting `causechain_recovery_isolated`:
   ```powershell
   # 1. Pre-provision database and required untrusted extension (trusted = false)
   docker exec -i causechain-postgres psql -U causechain -c "CREATE DATABASE causechain_recovery_isolated;"
   docker exec -i causechain-postgres psql -U causechain -d causechain_recovery_isolated -c "CREATE EXTENSION IF NOT EXISTS vector;"

   # 2. Restore using non-superuser role with --no-owner and --no-privileges
   docker exec -i causechain-postgres pg_restore -U causechain_restore_nonroot -d causechain_recovery_isolated --clean --if-exists --no-owner --no-privileges backups/<BACKUP_ID>/<BACKUP_ID>_postgres.dump
   ```
5. **Audit Table & Foreign-Key Integrity:**
   Confirm table counts (16 relational models, including `users`, `projects`, `decisions`) and verify foreign-key joins.
6. **Promote Staging Database to Production:**
   Rename active database and swap:
   ```sql
   ALTER DATABASE causechain_dev RENAME TO causechain_dev_corrupted_backup;
   ALTER DATABASE causechain_recovery_isolated RENAME TO causechain_dev;
   ```
7. **Restart Backend & Validate:** Restart Express backend and verify `/health` endpoint.

---

### Incident 2: Total MongoDB Collection Deletion or Corruption
1. **Identify Affected Collections:** Inspect database collections using Mongoose or MongoDB Shell:
   ```javascript
   db.getCollectionNames()
   ```
2. **Retrieve Latest Gzip Archive:**
   Archive file: `backups/<BACKUP_ID>/<BACKUP_ID>_mongodb.archive.gz`.
3. **Verify SHA-256 Checksum:**
   Ensure checksum in `mongo_manifest.json` matches file digest.
4. **Restore via Programmatic Subsystem to Isolated Target:**
   Invoke `mongoBackupService.restoreBackup('backups/<BACKUP_ID>', { targetDatabase: 'causechain_mongo_isolated' })`.
   - Reconstructs collections with original JSON Schema validators and options.
   - Rebuilds compound, unique, TTL, and text indexes.
   - Restores exact BSON instances (`ObjectId`, `Date`, `Binary`, `Decimal128`, `Long`).
5. **Administrative Cutover:**
   Drop corrupted collections in `causechain_dev` and copy restored collections from `causechain_mongo_isolated`.

---

### Incident 3: Physical Evidence Drive Failure or Data Loss
1. **Identify Missing Specimen Extent:**
   Run cross-database reconciliation audit (read-only):
   ```powershell
   curl -X GET http://localhost:5000/api/admin/reconciliation \
     -H "Authorization: Bearer <ADMIN_ACCESS_TOKEN>"
   ```
2. **Execute Remediation / Staging Cleanup (When Authorized):**
   ```powershell
   curl -X POST http://localhost:5000/api/admin/reconciliation/repair \
     -H "Authorization: Bearer <ADMIN_ACCESS_TOKEN>" \
     -H "Origin: http://localhost:3000" \
     -H "Content-Type: application/json" \
     -d '{"authorizeRepair": true}'
   ```
   Inspect returned `auditTrail` array to review actor, timestamp, and purged staging items.
3. **Stage Restoration into Quarantine/Staging:**
   Invoke `evidenceBackupService.restoreBackup('backups/<BACKUP_ID>')`.
4. **Automated Checksum Verification & Durable Journaling:**
   The service automatically audits 100% of SHA-256 file hashes in `.staging_restore/` before promoting files to `storage/evidence/`. If promotion encounters an error or crash, the durable journal (`.restore_journals/`) enables automatic or deterministic rollback across all 6 interruption cases.
5. **Re-run Cross-DB Reconciliation:** Confirm zero `MISSING_PHYSICAL_FILE` alerts remain.

---

### Incident 4: Cross-Database Reference Desynchronization
1. **Run Full System Audit:** Run `crossDbReconciliationService.runAudit()`.
2. **Analyze Report Items:**
   - For `MISSING_MONGO_DOC`: Audit PostgreSQL `DecisionEvidenceRef` records pointing to missing MongoDB IDs.
   - For `MISSING_PHYSICAL_FILE`: Recover missing files from latest verified backup payload.
   - For `ORPHANED_PHYSICAL_FILE`: Archive or quarantine unindexed physical files.

---

### Incident 5: Accidental Table Drop or Malicious Record Deletion
1. **Stop Application Immediately:** Terminate backend processes to prevent cascade deletion or foreign key purging.
2. **Dry-Run Isolated Restore:** Restore PostgreSQL backup to `causechain_audit_sandbox`.
3. **Extract Target Table/Records:**
   ```powershell
   docker exec -i causechain-postgres pg_dump -U causechain -t "decisions" -a causechain_audit_sandbox > restored_decisions.sql
   ```
4. **Import Extracted Rows:** Apply `restored_decisions.sql` to production database.

---

### Incident 6: Ransomware / Storage Tampering Detection
1. **Trigger Immediate Integrity Audit:**
   Execute `/api/admin/backups/:backupId/verify`.
2. **HMAC Authenticity & Checksum Validation:**
   Any file with a modified SHA-256 digest or tampered manifest fails verification immediately and halts restore operations.
3. **Incident Escalation:** Quarantine host; mount read-only backup replica; redeploy application from verified clean state.

---

### Incident 7: Interrupted or Partial Backup Handling
1. **Symptom:** Backup directory contains `.tmp` files or lacks `full_system_manifest.json`.
2. **Safety Behavior:**
   - `verifyBackupIntegrity()` automatically reports `Missing full_system_manifest.json` and marks backup as invalid.
   - `restoreFullBackup()` strictly fails closed and refuses to execute from an incomplete manifest.
3. **Remediation:** Purge the partial directory or allow the retention service to prune it during the next cycle.

---

### Incident 8: Concurrency Conflict / Split-Brain Prevention
1. **Symptom:** Concurrent backup request received while another is running.
2. **Behavior:** Mutex lock rejects the second request with `Concurrent backup rejected: A backup operation is already actively in progress`.
3. **Remediation:** Wait for the active backup to finish before initiating another job.

---

### Incident 9: Point-In-Time Recovery (PITR) Limitations
> [!IMPORTANT]
> CAUSECHAIN uses **logical snapshots** (PostgreSQL Custom Archive `-Fc`, MongoDB Canonical EJSON Gzip streaming archive, and Physical Evidence manifests).
>
> **PITR Boundaries & Scope:**
> - Recovery granularity is bounded by backup snapshot intervals (default daily or manual on-demand).
> - True continuous WAL archiving / MongoDB oplog tailing is NOT active in the local development/standalone deployment.
> - For continuous point-in-time recovery down to the second in remote production, cloud-managed PostgreSQL WAL shipping (e.g. pgBackRest / AWS RDS PITR) and MongoDB Atlas continuous oplog archiving must be configured at the cloud provider level.

---

### Incident 10: Staging and Dry-Run Isolated Restoration
Always test a recovery before applying it to production:
```powershell
# 1. Run full disaster recovery simulation suite
npm --prefix backend run test:dr

# 2. Verify all 84 assertions pass cleanly across 21 verification sections
```

---

### Incident 11: Scheduled Backup Failure Alerting
1. Check scheduler telemetry:
   `GET /api/admin/backups/schedule/status`
2. If `failedRuns > 0`, check the error message in backend server logs.
3. Common causes: Docker daemon stopped (`DockerDesktop`), disk space exhaustion, or PostgreSQL connection timeouts.

---

### Incident 12: Corrupted Manifest & Component Mixing Detection
1. If an attacker tampers with `full_system_manifest.json` or attempts cross-job component mixing:
   - HMAC-SHA256 signature check fails with `HMAC signature does not match canonical manifest`.
   - Component `backupId` linkage checks fail if manifests are swapped.
2. The orchestrator marks the backup status as `CORRUPTED` and refuses restoration.

---

### Incident 13: Retention Over-Pruning Defense
1. The retention service preserves the newest valid backup regardless of count or age settings.
2. If disk space is full, administrators must manually adjust storage volume sizes or offload verified archives to secondary storage.

---

### Incident 14: Restoring Single Project Data
1. Use `CrossDbReconciliationService.runAudit({ projectId: '<PROJECT_ID>' })` to audit project-specific consistency.
2. Restore project-specific evidence from `evidence_payload/<PROJECT_ID>/`.

---

### Incident 15: Post-Restoration Acceptance Verification
After any disaster recovery operation:
1. Run backend typecheck: `npm --prefix backend run typecheck`
2. Run DR test suite: `npm --prefix backend run test:dr`
3. Run authentication suite: `npm --prefix frontend run test:auth`
4. Confirm `/health` returns `{ "status": "ok" }`.

---

## 4. Operational Recovery Procedures for Advanced Scenarios

### 4.1 Abrupt Crash During Evidence Restore (`recoverInterruptedRestore`)
If a restore operation is abruptly killed (e.g. process terminated, OS crash, hardware failure) while files are being promoted:
1. **Inspect Journal Directory:**
   Check for `.journal.json` files in `storage/evidence/.restore_journals/`.
2. **Execute Deterministic Recovery:**
   ```typescript
   import { evidenceFileBackupService } from './services/backup/evidenceBackup.service';
   const result = evidenceFileBackupService.recoverInterruptedRestore(storageRoot, backupId);
   // or recover all pending journals:
   const batch = evidenceFileBackupService.recoverAllInterruptedRestores(storageRoot);
   ```
3. **Verify Restored Invariants:**
   - Pre-existing files that were overwritten are restored from `.rollback_restore/`.
   - Partially promoted new files that did not previously exist are deleted.
   - Temporary staging and rollback directories are purged.
   - Journal state transitions to `ROLLED_BACK` and journal file is unlinked.
4. **Durability Guarantee Boundary:**
   - *Process-Crash & Exception Recovery:* Guaranteed via synchronous on-disk journaling (`.restore_journals/`) and `fs.fsyncSync` on every journal state transition.
   - *File-Data Synchronization:* Guaranteed via synchronous `fs.writeSync` and `fs.fsyncSync` on each file descriptor before advancing journal states.
   - *Directory-Entry & Power-Loss Durability:* Directory entries (`fs.renameSync` / `fs.mkdirSync`) are committed to directory tables. In Node.js on Windows/NTFS, opening a directory for `fsync` is neither portable nor supported (`EISDIR` / `EPERM`). Universal power-loss durability cannot be claimed because host storage controllers and OS disk caches buffer directory modifications. Universal power-loss protection requires host-level write-through caching or enterprise storage controllers with battery-backed write cache (BBWC).

### 4.2 Path Traversal & Sibling-Prefix Escape Alert
If `assertPathContained` throws a containment violation:
1. **Identify Violation Type:**
   - `Parent directory traversal`: File path contained `..` resolving outside root.
   - `Sibling prefix escape`: Target directory matched string prefix of root without path separator (e.g. `/storage/evidence_malicious` vs `/storage/evidence`).
   - `Symlink destination / traversal`: Target resolves through symlinks or junctions outside canonical root.
2. **Quarantine Source Manifest:**
   Flag the backup archive as untrusted and do not attempt restore without forensic review.

### 4.3 HMAC Verification Key Management & Break-Glass
1. **Configured Secret:** Stored in `BACKUP_HMAC_SECRET` in `backend/.env`.
2. **Key Rotation:** When rotating `BACKUP_HMAC_SECRET`, retain previous keys if historical backups must still be verified with their original signature.
3. **Unsigned Legacy Backups:** If verifying historical backups created prior to HMAC signing, specify `{ requireSignature: false }` during audit.

### 4.4 Reconciliation Audit Dual-Store Resynchronization
If an outage of MongoDB occurred while reconciliation was active:
1. Operations were safely recorded to the synchronous local journal (`storage/evidence/.audit/reconciliation_audit.jsonl`) with `syncStatus: 'FILE_ONLY'`.
2. Once MongoDB connectivity is restored, trigger reconciliation audit backfill:
   ```typescript
   import { crossDbReconciliationService } from './services/backup/crossDbReconciliation.service';
   const { syncedCount, alreadySyncedCount } = await crossDbReconciliationService.syncPendingAuditEntries();
   console.log(`Backfilled ${syncedCount} entries to MongoDB. Status transitioned to DUAL_PERSISTED.`);
   ```
3. Merged audit trail can be queried through `crossDbReconciliationService.getDurableAuditTrail()`, which deduplicates entries across MongoDB and filesystem logs by `auditId`.
