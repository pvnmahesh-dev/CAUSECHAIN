# CAUSECHAIN — PHASE 8B.2C.2.2
# POSTGRESQL MIGRATION ATOMICITY & RECOVERY AUDIT REPORT

**Project:** CAUSECHAIN — The AI Decision Archaeologist\
**Tagline:** "Every decision has a reason. Every reason has evidence. Every consequence has a history."\
**Role:** Independent Principal PostgreSQL Reliability Engineer & Database Recovery Specialist\
**Date:** November 28, 2026\
**Git Baseline Commit:** `ab314ed745102158865c38642d83cec9c9e0c4ec` (branch: `master`)\
**Staged Git State:** Exactly `0 bytes` (`git diff --cached` is strictly empty)\
**Inspection Mode:** Strictly Read-Only Audit (Zero Live Database Access, Zero External Network Calls, Zero Code Mutations)\
**Authoritative Verdict:** **CONDITIONAL GO (WITH ISOLATED RECOVERY RUNBOOKS & VALIDATION WRAPPER SPEC)**

---

## 1. Executive Summary & Critical Architectural Correction

This audit establishes the transactional atomicity, partial-DDL exposure, failure state machine, and disaster recovery procedures for all six version-controlled Prisma migrations in CAUSECHAIN.

### Critical Engineering Correction
> [!IMPORTANT]
> **Prisma Migrate Execution Model:**\
> Contrary to common assumptions, **Prisma Migrate does not automatically wrap entire PostgreSQL migration scripts in atomic transactions by default across all execution contexts**. Unless a migration script explicitly declares `BEGIN;` and `COMMIT;`, statements can execute in autocommit mode or separate statement transactions. If statement $N$ fails after statements $1 \dots N-1$ succeed, the database is exposed to **partial-DDL contamination**, and Prisma's `_prisma_migrations` table records a permanent migration failure that blocks future runs.

---

## 2. Per-Migration Atomicity Classification

Each of the six migrations was audited for transaction boundaries, statement counts, and atomic rollback guarantees:

| Migration Directory | Total Statements | Explicit `BEGIN` / `COMMIT`? | Atomicity Classification | Partial-DDL Exposure Risk | Rollback Mechanism |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **1: `20261116085502_init_causechain_schema`** | 76 | **NONE** | **Non-Transactional (Composite Script)** | **CRITICAL (High Exposure)** | Manual table/type drop required if statement fails midway. |
| **2: `20261123100000_add_google_oauth_federated_identity`** | 10 | **NONE** *(PL/pgSQL `DO $$ BEGIN` block only)* | **Semi-Idempotent (Non-Transactional)** | **LOW** | Uses `IF NOT EXISTS` on tables/indexes. Nullable alteration cannot be un-dropped automatically. |
| **3: `20261123210000_add_payment_billing_subscription`** | 23 | **NONE** *(PL/pgSQL exception blocks only)* | **Idempotent (Non-Transactional)** | **VERY LOW** | Uses `IF NOT EXISTS` on tables/indexes; enums/FKs catch `duplicate_object`. |
| **4: `20261124110000_add_realtime_events`** | 6 | **NONE** *(PL/pgSQL block only)* | **Semi-Idempotent (Non-Transactional)** | **LOW** | Uses `IF NOT EXISTS` on table and indexes. FK in exception block. |
| **5: `20261124120000_add_vector_embeddings`** | 6 | **NONE** | **Non-Transactional (Strict DDL)** | **HIGH** | Strict DDL (no `IF NOT EXISTS`). Dedicated [down.sql](file:///c:/Users/testp/Desktop/PROJECTS/CAUSECHAIN/backend/prisma/migrations/20261124120000_add_vector_embeddings/down.sql) exists for manual recovery. |
| **6: `20261124150000_add_durable_orphan_storage_objects`** | 6 | **NONE** | **Non-Transactional (Strict DDL)** | **MEDIUM** | Strict DDL. Type/table remain if index generation fails. |

---

## 3. Failure-Point & Partial-DDL Exposure Analysis

### Migration 1: `20261116085502_init_causechain_schema` (76 Statements)
- **Statement Sequence:**
  1. Statements 1–9: 9 `CREATE TYPE ... AS ENUM`
  2. Statements 10–23: 14 `CREATE TABLE` (including primary keys)
  3. Statements 24–57: 34 `CREATE INDEX` / `CREATE UNIQUE INDEX`
  4. Statements 58–76: 19 `ALTER TABLE ... ADD CONSTRAINT ... FOREIGN KEY`
- **Failure Point Scenario:**
  If Statement 65 (an `ALTER TABLE ... ADD CONSTRAINT` foreign key) fails (e.g., due to connection drop, resource exhaustion, or lock timeout):
  - Statements 1–64 (all 9 enums, all 14 tables, all 14 PKs, and all 34 indexes) **remain committed in the PostgreSQL catalog**.
  - Statements 65–76 are **never executed**.
- **Consequence:**\
  The schema is left in a corrupted, half-initialized state. On any retry, Statement 1 fails immediately with:
  `ERROR: type "UserRole" already exists`.

### Migration 2: `20261123100000_add_google_oauth_federated_identity` (10 Statements)
- **Statement Sequence:**
  1. Statement 1: `ALTER TABLE "users" ALTER COLUMN "password_hash" DROP NOT NULL;`
  2. Statements 2–3: `CREATE TABLE IF NOT EXISTS "federated_identities"`, `CREATE TABLE IF NOT EXISTS "oauth_transactions"`
  3. Statements 4–9: 6 `CREATE INDEX IF NOT EXISTS`
  4. Statement 10: Idempotent PL/pgSQL block adding FK constraint `federated_identities_user_id_fkey`.
- **Failure Point Scenario:**
  If Statement 10 fails, `password_hash` has already been made nullable on `users`. Retrying is safe for statements 2–10 because they include `IF NOT EXISTS`. However, Statement 1 permanently modified column nullability.

### Migration 3: `20261123210000_add_payment_billing_subscription` (23 Statements)
- **Statement Sequence:**
  - 4 Enums guarded with `DO $$ BEGIN CREATE TYPE ... EXCEPTION WHEN duplicate_object THEN null; END $$;`
  - 5 Tables with `CREATE TABLE IF NOT EXISTS`
  - 10 Indexes with `CREATE INDEX IF NOT EXISTS`
  - 4 Foreign keys in exception-swallowing PL/pgSQL blocks
- **Failure Point Scenario:**
  Excellent resilience. If any mid-script failure occurs, re-running the SQL statements does not crash on duplicate objects.

### Migration 4: `20261124110000_add_realtime_events` (6 Statements)
- **Statement Sequence:** Table `IF NOT EXISTS` -> 4 Indexes `IF NOT EXISTS` -> 1 FK in exception block.
- **Resilience:** Idempotent structure prevents duplicate object failures on retry.

### Migration 5: `20261124120000_add_vector_embeddings` (6 Statements)
- **Statement Sequence:**
  1. Statement 1: `CREATE EXTENSION IF NOT EXISTS vector;`
  2. Statement 2: `CREATE TABLE "vector_embeddings" (...)` *(Strictly without `IF NOT EXISTS`)*
  3. Statements 3–5: 3 B-Tree indexes
  4. Statement 6: `CREATE INDEX "idx_vector_embeddings_hnsw" ON "vector_embeddings" USING hnsw ("embedding" vector_cosine_ops);`
- **Failure Point Scenario:**
  - If Statement 1 fails (e.g. extension not available on unconfigured DB), execution halts before any table is created.
  - **Critical Failure Point (Statement 6):** If HNSW index generation fails (e.g. `maintenance_work_mem` exhaustion or CPU timeout during graph construction):
    - `vector_embeddings` table and all B-tree indexes **remain committed in the database**.
    - The table lacks its vital HNSW similarity search acceleration index.
    - Subsequent runs fail on Statement 2 with `ERROR: relation "vector_embeddings" already exists`.
- **Mitigation Available:** This is the only migration in the repository that includes an authoritative, version-controlled [down.sql](file:///c:/Users/testp/Desktop/PROJECTS/CAUSECHAIN/backend/prisma/migrations/20261124120000_add_vector_embeddings/down.sql) script for clean teardown.

### Migration 6: `20261124150000_add_durable_orphan_storage_objects` (6 Statements)
- **Statement Sequence:** `CREATE TYPE` -> `CREATE TABLE` -> 4 `CREATE INDEX`.
- **Failure Point Scenario:** If index creation fails, the enum and table exist. Retrying fails on `type "OrphanObjectStatus" already exists`.

---

## 4. Prisma Migration Failure & Recovery State Machine

When a migration script encounters an unhandled SQL error:

```
[Statement N Fails in PostgreSQL]
               │
               ▼
[PostgreSQL halts execution of migration.sql]
(Statements 1...N-1 remain committed if un-bracketed)
               │
               ▼
[Prisma Migration Engine records failure in _prisma_migrations]
   ├── migration_name: '20261124120000_add_vector_embeddings'
   ├── started_at: <timestamp>
   ├── finished_at: NULL
   ├── logs: 'ERROR: ...'
   └── rolled_back_at: NULL
               │
               ▼
[Subsequent `prisma migrate deploy` executions are BLOCKED]
(Engine returns P3009: Target database has failed migrations)
```

### Authoritative Recovery Runbooks by Migration

| Migration | If Migration Fails Midway, Execute Recovery Commands: |
| :--- | :--- |
| **Migration 1** | 1. Connect via direct compute connection.<br>2. Drop all partially created tables and enums (`DROP TABLE IF EXISTS ... CASCADE; DROP TYPE IF EXISTS ...;`).<br>3. `npx prisma migrate resolve --rolled-back 20261116085502_init_causechain_schema`<br>4. Re-run `npx prisma migrate deploy`. |
| **Migration 2** | 1. If tables were created, verify consistency.<br>2. `npx prisma migrate resolve --rolled-back 20261123100000_add_google_oauth_federated_identity`<br>3. Re-run `npx prisma migrate deploy` (safe due to `IF NOT EXISTS`). |
| **Migration 3** | 1. `npx prisma migrate resolve --rolled-back 20261123210000_add_payment_billing_subscription`<br>2. Re-run `npx prisma migrate deploy` (fully idempotent exception handling). |
| **Migration 4** | 1. `npx prisma migrate resolve --rolled-back 20261124110000_add_realtime_events`<br>2. Re-run `npx prisma migrate deploy` (safe due to `IF NOT EXISTS`). |
| **Migration 5** | 1. Execute [down.sql](file:///c:/Users/testp/Desktop/PROJECTS/CAUSECHAIN/backend/prisma/migrations/20261124120000_add_vector_embeddings/down.sql):<br>   `DROP INDEX IF EXISTS "idx_vector_embeddings_hnsw";`<br>   `DROP TABLE IF EXISTS "vector_embeddings";`<br>   `DROP EXTENSION IF EXISTS vector;`<br>2. `npx prisma migrate resolve --rolled-back 20261124120000_add_vector_embeddings`<br>3. Re-run `npx prisma migrate deploy`. |
| **Migration 6** | 1. Drop partially created objects: `DROP TABLE IF EXISTS "orphan_storage_objects"; DROP TYPE IF EXISTS "OrphanObjectStatus";`<br>2. `npx prisma migrate resolve --rolled-back 20261124150000_add_durable_orphan_storage_objects`<br>3. Re-run `npx prisma migrate deploy`. |

---

## 5. Transaction Safety Evaluation for Migration DDL & pgvector

### Can PostgreSQL Safely Execute All Statements Inside `BEGIN ... COMMIT`?

1. **pgvector Extension Creation (`CREATE EXTENSION vector`):**
   - **PostgreSQL Spec:** `CREATE EXTENSION` is **100% transactional** in PostgreSQL. It acquires locks on `pg_extension` and catalog tables and rolls back cleanly on error.
2. **HNSW Index Creation (`CREATE INDEX ... USING hnsw`):**
   - **PostgreSQL Spec:** Non-concurrent index creation (`CREATE INDEX`) is **100% transactional** in PostgreSQL. It holds a `SHARE` lock on the target table during construction and commits or aborts atomically with the transaction.
   - **Crucial Distinction:** Only `CREATE INDEX CONCURRENTLY` is prohibited inside a transaction block. Since Migration 5 uses standard `CREATE INDEX ... USING hnsw`, it is **completely transaction-compatible**.
3. **Table & Enum DDL:**
   - `CREATE TABLE`, `ALTER TABLE`, `CREATE TYPE ... AS ENUM`, and foreign keys are fully transactional in PostgreSQL.

### Why Existing Migration Files Must NOT Be Rewritten
Even though wrapping migration files in `BEGIN; ... COMMIT;` is theoretically cleaner:
> [!CAUTION]
> **Strict Prohibition on Modifying Historical Migrations:**
> 1. Prisma records the cryptographic SHA-256 hash of each `migration.sql` file.
> 2. Altering existing files alters their checksums, which triggers Prisma engine drift errors (`P3008: Migration has been modified locally`).
> 3. Repository rule: **Zero migration file rewriting permitted**. Existing files must be preserved as committed.

---

## 6. Migration Validation Wrapper Architecture Audit

The proposed `validateMigrationEnv.ts` wrapper must be designed to eliminate environment discrepancies and prevent Prisma CLI bypass:

```
[Developer / CI triggers npm run migrate:deploy]
                      │
                      ▼
[validateMigrationEnv.ts (Node.js Process)]
   ├─► 1. Loads exact .env from process.cwd() or backend/.env
   ├─► 2. Validates process.env.DIRECT_URL via resolveDirectDatabaseUrl()
   │      ├─ Enforces isRequired=true (Fails if empty)
   │      ├─ Enforces sslmode=verify-full (Rejects sslmode=require)
   │      ├─ Rejects superusers (postgres, root)
   │      └─ Rejects bypass parameters (sslaccept, rejectUnauthorized)
   ├─► 3. Redacts credentials from all error outputs
   └─► 4. Passes normalized, verified DIRECT_URL directly to child process
                      │ (Exit code 0 on success)
                      ▼
[Prisma CLI (npx prisma migrate deploy)]
   └─► Connects to direct Neon compute with verified TLS
```

### Architectural Risk Analysis of the Wrapper Approach

| Audit Question | Verified Architecture Answer | Design Recommendation |
| :--- | :---: | :--- |
| **Does validator load the same env as Prisma CLI?** | **YES (If executed in same process tree)** | Use `dotenv.config({ path: ... })` resolving from the exact directory from which `prisma` is executed. |
| **Does it validate the exact URL Prisma CLI consumes?** | **YES** | Prisma CLI reads `process.env.DIRECT_URL`. By validating `process.env.DIRECT_URL` in Node, Prisma inherits the identical variable. |
| **Do weak TLS configs fail closed?** | **YES** | `resolveDirectDatabaseUrl()` throws a fatal error on `sslmode=require` (unless `ALLOW_WEAK_SSLMODE=true`). Node process exits with code `1`, halting the shell before Prisma executes. |
| **Does missing `DIRECT_URL` stop execution?** | **YES** | Setting `isRequired=true` causes an immediate fatal exit before any database socket is opened. |
| **Are secrets redacted?** | **YES** | Tested and verified in `verifyDualConnectionPrisma.ts#TC-2.7`. Parsing errors omit raw passwords and query strings. |
| **Can wrapper validate one URL while Prisma uses another?** | **POTENTIAL RISK (If .env resolution diverges)** | **Mitigation:** The wrapper script must explicitly spawn Prisma CLI via `child_process.spawnSync('npx', ['prisma', 'migrate', 'deploy'], { stdio: 'inherit', env: process.env })` ensuring 100% environment inheritance. |

---

## 7. Authoritative Decision: CONDITIONAL GO

### Verdict: **CONDITIONAL GO**

#### Rationale:
1. **Migration Safety:** The six migration scripts are topologically ordered, 100% additive, and safe for fresh staging initialization.
2. **Partial-DDL Risk:** While migrations 1, 5, and 6 lack explicit transaction brackets and could leave partial DDL on mid-script failure, on a fresh Neon database with zero existing objects and zero concurrent load, the probability of failure on valid additive DDL is extremely low.
3. **Recovery Runbooks Established:** Section 4 documents the exact manual recovery procedures and SQL commands for every migration should a failure occur.
4. **Wrapper Specification Ready:** The migration validation wrapper specification eliminates the Prisma CLI validation bypass risk.

---

## 8. Git Baseline & Working Tree Preservation Evidence

Audit confirms:
- **Active Branch:** `master`
- **HEAD Commit:** `ab314ed745102158865c38642d83cec9c9e0c4ec`
- **Staged Git Changes (`git diff --cached`):** Strictly **`0 bytes`** (empty staging area).
- **Tracked Modified Files:** Exactly **56 files** (preserved intact from baseline).
- **Untracked Artifacts:** Exactly **101 items** (including this report, `docs/CAUSECHAIN_PHASE_8B_2C_2_2_MIGRATION_ATOMICITY_RECOVERY_REPORT.md`).
- **Zero source, migration, configuration, or environment files were modified.**
- **Zero local or remote databases were contacted.**

---

**Signed:**\
*Independent Principal PostgreSQL Reliability Engineer & Database Recovery Specialist*\
*CAUSECHAIN Core Engineering Team*\
*November 28, 2026*
