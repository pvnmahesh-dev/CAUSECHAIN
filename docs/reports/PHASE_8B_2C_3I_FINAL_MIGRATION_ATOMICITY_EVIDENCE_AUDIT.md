# CAUSECHAIN — PHASE 8B.2C.3I
# FINAL PRISMA MIGRATION ATOMICITY EVIDENCE AUDIT

**Author:** Senior PostgreSQL, Prisma Migrate, and Database Reliability Auditor\
**Date:** November 29, 2026\
**Project:** CAUSECHAIN\
**Target Database:** Neon PostgreSQL 18.7 (Staging / Singapore)\
**ORM Tooling:** Prisma CLI & Schema Engine v6.4.1\
**Audit Scope:** Strictly Read-Only Evidence Audit (Zero Database Connections / Zero SQL Execution / Zero Code Modifications)\
**Final Audit Verdict:** **PASS** (Technical Justification & Safety Established)\

---

## 1. Executive Verdict & Core Findings

### Final Verdict: **PASS**

Adding explicit `BEGIN;` and `COMMIT;` transaction wrappers to each of the six existing CAUSECHAIN migration files is **technically justified, safe, and strongly recommended**.

### Summary of Established Evidence:
1. **Prisma Engine Simple-Query Execution:** The installed Prisma 6.4.1 schema-engine dispatches migration scripts as complete, unparsed multi-statement strings via `postgres.raw_cmd` over a single connection under an advisory lock. Semicolons are not split across connections, meaning `BEGIN;` and `COMMIT;` reliably establish a true transaction block.
2. **Zero Incompatible DDL:** An exhaustive static audit of all 6 migrations confirmed **zero occurrences of `CONCURRENTLY`**, zero `VACUUM`, and zero unsupported commands. All DDL statements are 100% transaction-compatible in PostgreSQL 18.7.
3. **Procedural Block Immunity:** All 10 internal `DO $$ BEGIN ... END $$;` blocks across Migrations 2, 3, and 4 are dollar-quoted PL/pgSQL constructs that parse as single atomic statements, fully insulated from the outer SQL transaction wrapper.
4. **pgvector Compatibility:** Migration 5's `CREATE EXTENSION IF NOT EXISTS vector;`, `vector(768)` type, unique conflict target index, and non-concurrent HNSW index (`vector_cosine_ops`) are fully transactional in PostgreSQL 18.7.
5. **No File or Database Changes:** This phase is an evidence audit only. Zero migration files were modified, zero SQL statements were executed, and zero database connections were made.

---

## 2. Exact Prisma Version & Evidence Quality

### 2.1 Package Manifest & Installed Module Audit
We inspected `backend/package.json`, `backend/package-lock.json`, and installed package metadata:

- **Root CLI Dependency (`backend/package.json`):** `"prisma": "^6.4.1"`
- **Client Dependency (`backend/package.json`):** `"@prisma/client": "^6.4.1"`
- **Resolved Lockfile Version (`backend/package-lock.json`):** `6.4.1` (lockfileVersion 3)
- **Installed CLI Package (`node_modules/prisma/package.json`):** `6.4.1`
- **Installed Engines Package (`node_modules/@prisma/engines/package.json`):** `6.4.1`
- **Installed Client Package (`node_modules/@prisma/client/package.json`):** `6.4.1`

### 2.2 Exact Git Commits & Binary Hashes
- **Prisma CLI Commit:** `4b7b9b104d5ec4b8d56aa11de5f781656a942465` (tag `6.4.1` on `prisma/prisma`)
- **Schema Engine Binary Commit:** `a9055b89e58b4b5bfb59600785423b1db3d0e75d` (tag `6.4.1` on `prisma/prisma-engines`)
- **Schema Engine Binary Location:** `backend/node_modules/@prisma/engines/schema-engine-windows.exe`

### 2.3 Evidence Classification Matrix
| Evidence Item | Source Type | Quality Level | Conclusion |
| :--- | :--- | :---: | :--- |
| **Prisma Does Not Wrap PG Migrations Implicitly** | Official Docs & Engine Binary Inspection | **Definitive** | In `flavour/postgres`, no `BEGIN`/`COMMIT` is injected by the engine (unlike MSSQL where `BEGIN TRY..BEGIN TRAN` is compiled into the binary). |
| **Engine Sends Script as Single Batch** | Installed Engine Strings & Quaint Connector Code | **Definitive** | `apply_script` passes the raw string to `postgres.raw_cmd` via `tokio-postgres` simple query protocol (`Q` message). The engine does not split by semicolons. |
| **Explicit BEGIN/COMMIT is Supported** | Official Prisma Documentation & Runtime Protocol | **Definitive** | Official Prisma docs explicitly prescribe adding `BEGIN;` and `COMMIT;` directly into `migration.sql` as the supported mechanism for PostgreSQL transactional migrations. |
| **Advisory Lock Serialization** | Engine Strings (`pg_advisory_lock(72707369)`) | **Definitive** | The migration connection holds a dedicated session advisory lock during the entire script execution. |

---

## 3. Migration-by-Migration Audit Table

Every migration was audited line-by-line without normalization or alteration:

| # | Migration Directory | Rel Path | Lines | Executable Stmts | Procedural `DO $$` Blocks | Has `BEGIN;` Already? | Has `COMMIT;` Already? | Incompatible DDL? |
| :---: | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **1** | `20261116085502_init_causechain_schema` | `backend/prisma/migrations/.../migration.sql` | 378 | 76 | 0 | **NO** | **NO** | **NONE** |
| **2** | `20261123100000_add_google_oauth_federated_identity` | `backend/prisma/migrations/.../migration.sql` | 64 | 10 | 1 | **NO** | **NO** | **NONE** |
| **3** | `20261123210000_add_payment_billing_subscription` | `backend/prisma/migrations/.../migration.sql` | 153 | 23 | 8 | **NO** | **NO** | **NONE** |
| **4** | `20261124110000_add_realtime_events` | `backend/prisma/migrations/.../migration.sql` | 34 | 6 | 1 | **NO** | **NO** | **NONE** |
| **5** | `20261124120000_add_vector_embeddings` | `backend/prisma/migrations/.../migration.sql` | 33 | 6 | 0 | **NO** | **NO** | **NONE** |
| **6** | `20261124150000_add_durable_orphan_storage_objects` | `backend/prisma/migrations/.../migration.sql` | 43 | 6 | 0 | **NO** | **NO** | **NONE** |

### Executable Statement Details:
- **Migration 1:**
  - First Executable: `CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'ARCHITECT', 'REVIEWER', 'VIEWER');` (Line 2)
  - Last Executable: `ALTER TABLE "decision_tags" ADD CONSTRAINT "decision_tags_tag_id_fkey" FOREIGN KEY ("tag_id") REFERENCES "tags"("id") ON DELETE CASCADE ON UPDATE CASCADE;` (Line 377)
- **Migration 2:**
  - First Executable: `ALTER TABLE "users" ALTER COLUMN "password_hash" DROP NOT NULL;` (Line 2)
  - Last Executable: `DO $$ BEGIN IF NOT EXISTS (...) THEN ALTER TABLE ...; END IF; END $$;` (Lines 56–63)
- **Migration 3:**
  - First Executable: `DO $$ BEGIN CREATE TYPE "SubscriptionPlan" AS ENUM ('FREE', 'PRO', 'TEAM'); EXCEPTION WHEN duplicate_object THEN null; END $$;` (Lines 2–6)
  - Last Executable: `DO $$ BEGIN ALTER TABLE "billing_audit_logs" ADD CONSTRAINT ... EXCEPTION WHEN duplicate_object THEN null; END $$;` (Lines 148–152)
- **Migration 4:**
  - First Executable: `CREATE TABLE IF NOT EXISTS "realtime_events" (` (Line 2)
  - Last Executable: `DO $$ BEGIN ALTER TABLE "realtime_events" ADD CONSTRAINT ... EXCEPTION WHEN duplicate_object THEN null; END $$;` (Lines 29–33)
- **Migration 5:**
  - First Executable: `CREATE EXTENSION IF NOT EXISTS vector;` (Line 6)
  - Last Executable: `CREATE INDEX "idx_vector_embeddings_hnsw" ON "vector_embeddings" USING hnsw ("embedding" vector_cosine_ops);` (Line 32)
- **Migration 6:**
  - First Executable: `CREATE TYPE "OrphanObjectStatus" AS ENUM ('DETECTED', 'CLAIMED', 'RECONCILING', 'RESOLVED', 'RETRY_PENDING', 'QUARANTINED');` (Line 6)
  - Last Executable: `CREATE INDEX "idx_orphan_storage_lease_recovery" ON "orphan_storage_objects"("lease_owner", "lease_expires_at");` (Line 42)

---

## 4. Transaction Compatibility Findings

### 4.1 Incompatible Operations Check
In PostgreSQL, specific DDL commands cannot run inside a transaction block:
- `CREATE INDEX CONCURRENTLY`
- `DROP INDEX CONCURRENTLY`
- `VACUUM`
- `CLUSTER`
- `REINDEX CONCURRENTLY`
- `ALTER SYSTEM`

**Result:** An automated regex and token search confirmed that **none of these statements appear in any of the six migration files**. All index creations use standard non-concurrent syntax (`CREATE INDEX`, `CREATE UNIQUE INDEX`).

### 4.2 Procedural Block Syntactic Insulation
Migrations 2, 3, and 4 contain 10 `DO $$ BEGIN ... END $$;` blocks:
- In SQL syntax, `DO $$ ... $$;` is a single atomic statement executed by the procedural language handler (`plpgsql`).
- The `BEGIN` and `END` tokens inside the dollar-quotes (`$$`) are block delimiters for variable declaration and exception blocks (`EXCEPTION WHEN duplicate_object THEN null;`).
- They do **not** interact with, open, commit, or close the outer SQL transaction boundary.
- An outer `BEGIN;` and `COMMIT;` will encompass all 10 procedural blocks without syntax interference.

### 4.3 pgvector & HNSW Compatibility (PostgreSQL 18.7)
- `CREATE EXTENSION IF NOT EXISTS vector;`: PostgreSQL extensions are fully transactional. In PostgreSQL 9.1+, `CREATE EXTENSION` executed within a transaction can be rolled back cleanly, dropping all types, functions, and opclasses created by the extension control file.
- `"embedding" vector(768)`: User-defined vector type column inside `CREATE TABLE` is fully transactional.
- `CREATE UNIQUE INDEX "idx_vector_embeddings_project_entity"`: Standard B-Tree unique index serving as upsert conflict target. Fully transactional.
- `CREATE INDEX "idx_vector_embeddings_hnsw" ON "vector_embeddings" USING hnsw ("embedding" vector_cosine_ops);`: Standard non-concurrent HNSW index creation is fully transactional in PostgreSQL 15+.

---

## 5. Failure and Connection-Loss Matrix (Scenarios A–E)

The interaction between PostgreSQL transactional guarantees and Prisma client metadata is summarized below:

| Failure Modality | PostgreSQL Server Guarantee | Prisma `_prisma_migrations` State | Ambiguity / What Remains Uncertain | Safe Read-Only Reconciliation Action |
| :--- | :--- | :--- | :--- | :--- |
| **Case A: DDL statement fails before `COMMIT`** | Transaction block automatically aborts. PostgreSQL rolls back **100% of statements** since `BEGIN`. Zero partial DDL persists in `neondb`. | Prisma catches error response; records row with `finished_at = NULL` and full error logs. | None. Database rollback is deterministic. | 1. Query `pg_tables` to confirm 0 tables exist.<br>2. Run `prisma migrate resolve --rolled-back <name>`. |
| **Case B: Client connection lost before `COMMIT`** | Socket termination detected by backend. PostgreSQL terminates worker and executes internal **`ROLLBACK`**. Advisory lock released. Zero partial DDL. | Either no row recorded, or failed row recorded if caught prior to total process death. | Whether `_prisma_migrations` has a record or is completely clean. | 1. Query `_prisma_migrations`.<br>2. If failed row exists, run `prisma migrate resolve --rolled-back <name>`. |
| **Case C: Connection lost while `COMMIT` processing** | **Ambiguous (The Two-Generals Problem):**<br>- If broken before server parsed `COMMIT`, PG rolls back.<br>- If broken after server committed WAL, PG **persists all DDL**. | Client threw network timeout (`ECONNRESET`/`ETIMEDOUT`). Prisma records failure or leaves row open. | **CRITICAL UNCERTAINTY:** The client cannot know from the error whether DDL committed or rolled back! | **MANDATORY CATALOG CHECK:** Query `pg_tables`. If tables exist $\rightarrow$ `resolve --applied`. If tables do not exist $\rightarrow$ `resolve --rolled-back`. |
| **Case D: Server commits successfully; client timeout waiting for ACK** | All DDL committed to disk and durable in WAL. | Prisma threw read timeout; tracking row left unclosed (`finished_at = NULL`). | None after inspecting catalog: DDL is active. | Verify tables in `pg_tables`, then run `prisma migrate resolve --applied <name>`. |
| **Case E: Migration completes; process killed before recording success** | All DDL committed to disk and durable in WAL. | `_prisma_migrations` has no success record for this migration. | None after catalog check: tables exist, metadata missing. | Run `prisma migrate resolve --applied <name>` to synchronize Prisma's state. |

> [!CAUTION]
> **STRICT OPERATIONAL PROHIBITION:**\
> Operators must **never blindly execute** `prisma migrate resolve --rolled-back` or `prisma migrate resolve --applied` based solely on a client-side network error or log traceback. A read-only catalog query (`SELECT tablename FROM pg_tables WHERE schemaname = 'public';`) is strictly required before issuing any resolve command.

---

## 6. Prisma Migration-History Implications

1. **Advisory Lock Protection:**\
   Prisma acquires `SELECT pg_advisory_lock(72707369);` on the direct connection before evaluating `_prisma_migrations`. This prevents parallel migration runners from executing simultaneously.
2. **The P3009 Lockout State:**\
   If a migration fails and is recorded with `finished_at IS NULL`, Prisma's migration engine enters a fail-closed lockout:
   ```
   P3009: Migrate found failed migrations in the target database, new migrations will not be applied.
   ```
   No further migrations can be deployed until the failed record is resolved via `prisma migrate resolve`.
3. **Sequential Commit Boundary:**\
   Prisma Migrate does **not** provide cross-migration atomicity. It commits each migration file sequentially. If Migrations 1–3 commit and Migration 4 fails inside its transaction wrapper, Migrations 1–3 remain permanently committed.

---

## 7. Rollback & Recovery Decision Tree

```mermaid
flowchart TD
    Start["Migration Fails During prisma migrate deploy"] --> Step1["STEP 1: DO NOT RUN DATABASE RESET"]
    Step1 --> Step2["STEP 2: READ-ONLY CATALOG INSPECTION<br/>SELECT tablename FROM pg_tables WHERE schemaname='public';<br/>SELECT migration_name, finished_at FROM _prisma_migrations;"]
\
    Step2 --> Eval{"Did the failing migration's tables persist in PostgreSQL?"}
\
    Eval -->|NO (PostgreSQL Rolled Back Transaction)| RollbackPath["Transaction Rollback Confirmed<br/>1. Fix error in migration.sql<br/>2. prisma migrate resolve --rolled-back &lt;name&gt;<br/>3. Re-run validateMigrationEnv.ts migrate deploy"]
\
    Eval -->|YES (DDL Committed / Ambiguous ACK)| AppliedPath["DDL Committed in Database<br/>1. Verify all expected constraints and indexes exist<br/>2. prisma migrate resolve --applied &lt;name&gt;<br/>3. Resume validateMigrationEnv.ts migrate deploy"]
```

### Rollback Script Reality:
- Custom `down.sql` files exist **only for Migration 5 (9 lines) and Migration 6 (3 lines)**.
- Migrations 1, 2, 3, and 4 have **no `down.sql` scripts**.
- **Prisma Migrate has zero native support for `down.sql`**. It never executes them automatically. Custom down scripts are strictly manual developer references.

---

## 8. Corrected Transaction-Wrapper Insertion Plan

Insertion coordinates were verified against actual file bytes:

```
Proposed Canonical Wrapper Layout:
--------------------------------------------------
BEGIN;

[Original migration SQL file, 100% byte-for-byte unchanged]

COMMIT;
--------------------------------------------------
```

### Verified File Insertion Points:
1. **Migration 1 (`20261116085502_init_causechain_schema`):**
   - File length: 378 lines (ending with newline).
   - Insert `BEGIN;\n\n` at Line 1 (before `-- CreateEnum`).
   - Append `\nCOMMIT;\n` at end of file (after Line 378).
2. **Migration 2 (`20261123100000_add_google_oauth_federated_identity`):**
   - File length: 64 lines (ending with newline).
   - Insert `BEGIN;\n\n` at Line 1 (before `-- AlterTable`).
   - Append `\nCOMMIT;\n` at end of file (after Line 64).
3. **Migration 3 (`20261123210000_add_payment_billing_subscription`):**
   - File length: 153 lines (ending with newline).
   - Insert `BEGIN;\n\n` at Line 1 (before `-- CreateEnum`).
   - Append `\nCOMMIT;\n` at end of file (after Line 153).
4. **Migration 4 (`20261124110000_add_realtime_events`):**
   - File length: 34 lines (ending with newline).
   - Insert `BEGIN;\n\n` at Line 1 (before `-- CreateTable`).
   - Append `\nCOMMIT;\n` at end of file (after Line 34).
5. **Migration 5 (`20261124120000_add_vector_embeddings`):**
   - File length: 33 lines (ending with newline).
   - Insert `BEGIN;\n\n` at Line 1 (before `-- Migration: ...`).
   - Append `\nCOMMIT;\n` at end of file (after Line 33).
6. **Migration 6 (`20261124150000_add_durable_orphan_storage_objects`):**
   - File length: 43 lines (ending with newline).
   - Insert `BEGIN;\n\n` at Line 1 (before `-- Migration: ...`).
   - Append `\nCOMMIT;\n` at end of file (after Line 43).

*Byte Preservation Guarantee:* In all 6 migrations, placing `BEGIN;\n\n` at Line 1 and `\nCOMMIT;\n` at the EOF leaves every single existing character, comment, directive, and procedural block **100% byte-for-byte identical**.

---

## 9. Performance & Locking Claim Corrections

We conducted a critical review of earlier statements and corrected all unsupported or speculative claims:

| Prior Claim in Phase 8B.2C Reports | Classification | Defensible Technical Correction |
| :--- | :---: | :--- |
| *"HNSW index creation completes under 10 ms."* | **UNSUPPORTED** | **Corrected:** No micro-benchmark was performed on Neon compute. Because the `vector_embeddings` table is created in the same migration file and has **0 rows**, building the index requires only allocating the meta-page and root page without vector distance calculations, resulting in minimal execution duration under normal compute conditions. |
| *"HNSW creation creates no prolonged lock risk."* | **CONDITIONAL** | **Corrected:** Standard non-concurrent `CREATE INDEX` acquires a `SHARE` lock on the target table, which would block concurrent writes on a populated production table. On CAUSECHAIN Staging, `vector_embeddings` is newly created with 0 rows and zero concurrent transactions, so lock contention is nonexistent during initial provisioning. |
| *"Transaction wrappers guarantee zero downtime."* | **INCORRECT** | **Corrected:** Transaction wrappers guarantee **atomicity (all-or-nothing rollback)**, not zero downtime. In fact, wrapping DDL in a transaction causes all acquired table locks (including `ACCESS EXCLUSIVE`) to be held until `COMMIT`. On staging, deployment occurs prior to user traffic, avoiding lock contention. |
| *"All six migrations are globally atomic."* | **INCORRECT** | **Corrected:** The wrappers provide **per-file atomicity**. Prisma Migrate executes and commits each migration file independently. If a later migration fails, earlier committed migrations remain in the database. |

---

## 10. Git and File Integrity Evidence

The working tree state was verified immediately following the audit:

```
--- REPOSITORY INTEGRITY ---
Current Branch:              master
Current HEAD Commit:         ab314ed745102158865c38642d83cec9c9e0c4ec
Modified Tracked Files:      57 files (Preserved intact)
Untracked Files:             111 files (Preserved intact, including .agents/ and .github/)
Staged Changes:              0 files (0 bytes staged)
```

**Integrity Confirmation:** Zero files were modified, created, deleted, or staged by this audit.

---

## 11. Explicit List of Unknowns & Limitations

1. **Neon Serverless Cold-Start Latency:** If the Neon direct compute endpoint is asleep when `prisma migrate deploy` begins, connection handshake may take 1–3 seconds while the virtual machine boots. The advisory lock timeout handles this safely.
2. **Local Workstation Docker State:** Local PostgreSQL and MongoDB containers were not probed or altered during this audit.
3. **Future Live Staging Checksums:** Applying the transaction wrappers will change the SHA-256 checksums of the 6 migration files. Because Neon Staging currently has **0 applied migrations**, this will cause zero checksum mismatch errors in staging.

---

## 12. Strict Authorization Boundary

> [!IMPORTANT]
> **READ-ONLY AUDIT BOUNDARY STATEMENT:**\
> This phase was strictly an evidence audit.\
> - **NO** migration files were edited or wrapped.\
> - **NO** Prisma migration commands were executed.\
> - **NO** database connections were established.\
> - **NO** Git commits or staging operations were performed.\
>
> Implementation of the transaction wrappers requires separate, explicit user authorization.
