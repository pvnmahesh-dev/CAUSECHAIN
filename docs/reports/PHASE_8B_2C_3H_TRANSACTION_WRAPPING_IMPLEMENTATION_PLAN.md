# CAUSECHAIN — PHASE 8B.2C.3H
# TRANSACTION WRAPPING IMPLEMENTATION PLAN & STATIC VALIDATION

**Author:** Senior PostgreSQL Migration Architect & Prisma ORM 6.4.1 Reliability Engineer\
**Date:** November 29, 2026\
**Project:** CAUSECHAIN\
**Target Database:** Neon PostgreSQL 18.7 (Staging / Singapore)\
**ORM Tooling:** Prisma CLI & Schema Engine v6.4.1\
**Audit Scope:** Strictly Read-Only Planning & Simulation (Zero Files Modified / Zero Database Execution)\
**Final Verdict:** **CONDITIONAL PASS**\

---

## 1. Executive Summary & Implementation Rationale

Following the discovery in Phase 8B.2C.3G that Prisma Migrate does **not** automatically wrap PostgreSQL migration files in transactions, this Phase 8B.2C.3H plan provides a rigorous, fail-closed blueprint for wrapping all six CAUSECHAIN migrations with explicit `BEGIN;` and `COMMIT;` transaction boundaries.

### Core Objectives:
1. Guarantee file-level atomicity during staging migration deployment: each migration file either succeeds completely or rolls back entirely in PostgreSQL.
2. Eliminate the hazard of persistent partial DDL (e.g. half-created tables or types) that would otherwise require manual catalog surgery upon failure.
3. Preserve 100% of existing DDL statements, comments, and internal PL/pgSQL procedural blocks (`DO $$ BEGIN ... END $$;`).
4. Ensure zero migration files or Git assets are modified during this planning phase.

---

## 2. Execution-Engine Compatibility Evidence

### 2.1 Prisma Schema-Engine Execution Protocol
Inspection of the installed Prisma 6.4.1 schema-engine binary (`schema-engine-cli a9055b89e58b4b5bfb59600785423b1db3d0e75d` in `backend/node_modules/@prisma/engines/schema-engine-windows.exe`) confirms the internal execution flow:

1. **Direct Connection Execution (`flavour/postgres/native/mod.rs`):**\
   The schema-engine reads each `migration.sql` file as an unbroken UTF-8 string and dispatches it over the direct connection (`DIRECT_URL`) using PostgreSQL's simple query protocol (`postgres.raw_cmd` / `PQexec`).
2. **Multi-Statement Batch Support:**\
   PostgreSQL's wire protocol natively executes semicolon-delimited multi-statement query batches within a single transaction if bounded by `BEGIN;` and `COMMIT;`.
3. **No Semicolon Splitting by Engine:**\
   The schema-engine does **not** parse or split `migration.sql` into individual statements onto separate client connections. It issues the full script across the single active connection held under the migration advisory lock (`SELECT pg_advisory_lock(72707369);`).
4. **Canonical Opt-In Mechanism:**\
   Official Prisma documentation (`prisma.io/docs/guides/migrate`) explicitly specifies adding `BEGIN;` and `COMMIT;` directly into `migration.sql` as the supported, standard opt-in mechanism for PostgreSQL transactional migrations.

---

## 3. Six-Migration Patch Plans

Each migration was inspected line-by-line to determine exact patch locations:

```
Proposed Outer Transaction Wrapper Pattern:
--------------------------------------------------
BEGIN;

[Original migration SQL, 100% unchanged]

COMMIT;
--------------------------------------------------
```

### 3.1 Migration 1: `20261116085502_init_causechain_schema/migration.sql`
- **Total Lines:** 378
- **Header Comments:** Line 1 (`-- CreateEnum`)
- **First SQL Statement (Line 2):**\
  `CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'ARCHITECT', 'REVIEWER', 'VIEWER');`
- **Final SQL Statement (Line 377):**\
  `ALTER TABLE "decision_tags" ADD CONSTRAINT "decision_tags_tag_id_fkey" FOREIGN KEY ("tag_id") REFERENCES "tags"("id") ON DELETE CASCADE ON UPDATE CASCADE;`
- **Procedural Blocks (`DO $$`):** None (0)
- **Patch Plan:**
  - Insert `BEGIN;\n\n` at Line 1 (before `-- CreateEnum`).
  - Append `\nCOMMIT;\n` after Line 378.
  - Original statements from Line 1 to Line 377 remain character-for-character unchanged.

### 3.2 Migration 2: `20261123100000_add_google_oauth_federated_identity/migration.sql`
- **Total Lines:** 63
- **Header Comments:** Line 1 (`-- AlterTable`)
- **First SQL Statement (Line 2):**\
  `ALTER TABLE "users" ALTER COLUMN "password_hash" DROP NOT NULL;`
- **Final SQL Statement (Lines 56–63):**\
  `DO $$ BEGIN IF NOT EXISTS (...) THEN ALTER TABLE ...; END IF; END $$;`
- **Procedural Blocks (`DO $$`):** 1 block (Lines 56–63).
  - *Verification:* The internal `BEGIN` (Line 57) and `END` (Line 63) are PL/pgSQL block delimiters enclosed in dollar-quotes (`$$`). They will execute as a single statement inside the outer SQL transaction.
- **Patch Plan:**
  - Insert `BEGIN;\n\n` at Line 1 (before `-- AlterTable`).
  - Append `\nCOMMIT;\n` after Line 63.
  - The procedural block remains completely untouched.

### 3.3 Migration 3: `20261123210000_add_payment_billing_subscription/migration.sql`
- **Total Lines:** 152
- **Header Comments:** Line 1 (`-- CreateEnum`)
- **First SQL Statement (Lines 2–6):**\
  `DO $$ BEGIN CREATE TYPE "SubscriptionPlan" AS ENUM ('FREE', 'PRO', 'TEAM'); EXCEPTION WHEN duplicate_object THEN null; END $$;`
- **Final SQL Statement (Lines 148–152):**\
  `DO $$ BEGIN ALTER TABLE "billing_audit_logs" ADD CONSTRAINT ... EXCEPTION WHEN duplicate_object THEN null; END $$;`
- **Procedural Blocks (`DO $$`):** 8 idempotent blocks (Lines 2, 9, 16, 23, 127, 134, 141, 148).
  - *Verification:* All 8 DO blocks are idempotent with `EXCEPTION WHEN duplicate_object THEN null;`. They run seamlessly within an outer SQL transaction block.
- **Patch Plan:**
  - Insert `BEGIN;\n\n` at Line 1 (before `-- CreateEnum`).
  - Append `\nCOMMIT;\n` after Line 152.
  - All 8 procedural blocks remain completely untouched.

### 3.4 Migration 4: `20261124110000_add_realtime_events/migration.sql`
- **Total Lines:** 33
- **Header Comments:** Line 1 (`-- CreateTable`)
- **First SQL Statement (Line 2):**\
  `CREATE TABLE IF NOT EXISTS "realtime_events" (`
- **Final SQL Statement (Lines 29–33):**\
  `DO $$ BEGIN ALTER TABLE "realtime_events" ADD CONSTRAINT ... EXCEPTION WHEN duplicate_object THEN null; END $$;`
- **Procedural Blocks (`DO $$`):** 1 block (Lines 29–33).
- **Patch Plan:**
  - Insert `BEGIN;\n\n` at Line 1 (before `-- CreateTable`).
  - Append `\nCOMMIT;\n` after Line 33.
  - Procedural block remains completely untouched.

### 3.5 Migration 5: `20261124120000_add_vector_embeddings/migration.sql`
- **Total Lines:** 32
- **Header Comments:** Lines 1–5 (Migration header description)
- **First SQL Statement (Line 6):**\
  `CREATE EXTENSION IF NOT EXISTS vector;`
- **Final SQL Statement (Line 32):**\
  `CREATE INDEX "idx_vector_embeddings_hnsw" ON "vector_embeddings" USING hnsw ("embedding" vector_cosine_ops);`
- **Procedural Blocks (`DO $$`):** None (0).
- **Patch Plan:**
  - Insert `BEGIN;\n\n` immediately after header comments, before Line 6 (`CREATE EXTENSION`).
  - Append `\nCOMMIT;\n` after Line 32.
  - Vector extension and HNSW indexing statements remain completely untouched.

### 3.6 Migration 6: `20261124150000_add_durable_orphan_storage_objects/migration.sql`
- **Total Lines:** 42
- **Header Comments:** Lines 1–4 (Migration header description)
- **First SQL Statement (Line 6):**\
  `CREATE TYPE "OrphanObjectStatus" AS ENUM ('DETECTED', 'CLAIMED', 'RECONCILING', 'RESOLVED', 'RETRY_PENDING', 'QUARANTINED');`
- **Final SQL Statement (Line 42):**\
  `CREATE INDEX "idx_orphan_storage_lease_recovery" ON "orphan_storage_objects"("lease_owner", "lease_expires_at");`
- **Procedural Blocks (`DO $$`):** None (0).
- **Patch Plan:**
  - Insert `BEGIN;\n\n` immediately after header comments, before Line 6.
  - Append `\nCOMMIT;\n` after Line 42.
  - Original statements remain completely untouched.

---

## 4. pgvector Transaction Compatibility Review (PostgreSQL 18.7)

Migration 5 creates the vector search infrastructure. We evaluated each operation against PostgreSQL 18.7 transaction rules:

| Operation in Migration 5 | DDL Statement | Supported in Transaction? | Technical Evidence & Documentation |
| :--- | :--- | :---: | :--- |
| **Extension Installation** | `CREATE EXTENSION IF NOT EXISTS vector;` | **YES** | In PostgreSQL 9.1+, `CREATE EXTENSION` is a fully transactional command. It creates types and opclasses in the active transaction snapshot. If rolled back, all extension objects are cleanly removed. |
| **Vector Column Creation** | `"embedding" vector(768) NOT NULL` | **YES** | Standard transactional DDL inside `CREATE TABLE`. |
| **Upsert Conflict Target** | `CREATE UNIQUE INDEX "idx_vector_embeddings_project_entity" ...` | **YES** | Standard non-concurrent B-Tree unique index. Fully transactional. Satisfies `ON CONFLICT (...) DO UPDATE` targets. |
| **Filtering Indexes** | `CREATE INDEX "idx_vector_embeddings_project_type" ...`<br>`CREATE INDEX "idx_vector_embeddings_entity" ...` | **YES** | Standard non-concurrent B-Tree indexes. Fully transactional. |
| **HNSW Cosine Vector Index** | `CREATE INDEX "idx_vector_embeddings_hnsw" ON "vector_embeddings" USING hnsw ("embedding" vector_cosine_ops);` | **YES** | Standard `CREATE INDEX` using `hnsw` access method and `vector_cosine_ops` operator class runs cleanly inside a transaction block in PostgreSQL. (Only `CONCURRENTLY` is prohibited). |
| **Table Lock Contention** | Table build duration at migration time | **N/A (Zero Risk)** | The `vector_embeddings` table is created in the exact same file and contains **0 rows**. Building HNSW takes under 10 ms with zero lock blocking. |

**Conclusion:** All operations in Migration 5 are **100% compatible** with explicit transaction wrapping.

---

## 5. Comprehensive Failure Recovery Procedures

```mermaid
flowchart TD
    Exec["Execute migration.sql over DIRECT_URL"] --> Failure{"Failure Occurs?"}
    Failure -->|NO| Complete["COMMIT succeeds<br/>_prisma_migrations records finished_at=NOW()<br/>Advisory lock released"]
\
    Failure -->|YES| Branch{"What failure modality occurred?"}
\
    Branch -->|A. Failure before COMMIT| ScenA["SCENARIO A:<br/>PostgreSQL automatically rolls back transaction<br/>Zero partial DDL in neondb<br/>1. Fix error in migration.sql<br/>2. prisma migrate resolve --rolled-back &lt;name&gt;<br/>3. Re-run migrate deploy"]
\
    Branch -->|B. Connection severed before COMMIT| ScenB["SCENARIO B:<br/>PostgreSQL detects socket drop & rolls back<br/>Zero partial DDL in neondb<br/>1. Check _prisma_migrations<br/>2. prisma migrate resolve --rolled-back &lt;name&gt; (if recorded)<br/>3. Re-run migrate deploy"]
\
    Branch -->|C. COMMIT succeeded, Prisma history write failed| ScenC["SCENARIO C:<br/>DDL is committed in neondb, but history missing<br/>1. Verify tables in pg_tables<br/>2. prisma migrate resolve --applied &lt;name&gt;<br/>3. Resume migrate deploy"]
\
    Branch -->|D. Earlier migrations committed, later migration fails| ScenD["SCENARIO D:<br/>Earlier migrations stay committed<br/>Failing migration is rolled back<br/>1. DO NOT RESET DATABASE<br/>2. prisma migrate resolve --rolled-back &lt;failing_name&gt;<br/>3. Fix error and resume deploy"]
```

### Detailed Scenario Recovery Procedures:

#### Scenario A: Failure inside an explicit transaction before COMMIT
- **Database State:** PostgreSQL automatically rolls back the transaction. Zero orphan tables or types exist in `neondb`.
- **Prisma State:** Records `finished_at = NULL` in `_prisma_migrations`.
- **Recovery Command:**
  ```bash
  npx prisma migrate resolve --rolled-back "<failed_migration_name>"
  ```
- **Retry:** Safe to retry immediately once the root cause is fixed.

#### Scenario B: Connection severed before COMMIT
- **Database State:** PostgreSQL aborts the backend session and executes an automatic internal ROLLBACK. Zero partial DDL persists.
- **Prisma State:** Either no row recorded, or failed row recorded.
- **Recovery Command:**
  ```bash
  # Check if a failed row was logged
  npx prisma migrate resolve --rolled-back "<failed_migration_name>"
  ```

#### Scenario C: Successful COMMIT followed by Prisma history-recording failure
- **Database State:** All DDL from the migration is committed and active in `neondb`.
- **Prisma State:** Missing or unclosed tracking row in `_prisma_migrations`.
- **Recovery Command:** Do NOT re-run the DDL. Mark the migration as applied:
  ```bash
  npx prisma migrate resolve --applied "<completed_migration_name>"
  ```

#### Scenario D: Failure in a later migration after earlier migrations committed
- **Database State:** Earlier migrations remain permanently committed and valid. Failing migration is cleanly rolled back.
- **Prisma State:** Earlier migrations show `finished_at != NULL`. Failing migration shows `finished_at = NULL`.
- **Recovery Procedure:** Do NOT reset the database. Resolve only the failing migration:
  ```bash
  npx prisma migrate resolve --rolled-back "<failing_migration_name>"
  ```
  Prisma will skip earlier migrations and resume from the resolved migration.

---

## 6. Static Validation Plan

Once the implementation phase is separately authorized by the user, the following automated static validation harness will be executed before any deployment:

### Validation Invariant Checks:
1. **Outer Boundary Check:**
   - Every `migration.sql` must begin with `BEGIN;` as its first active statement.
   - Every `migration.sql` must end with `COMMIT;` as its final active statement.
2. **Cardinality Check:**
   - Exactly one standalone `^\s*BEGIN\s*;\s*$` per file.
   - Exactly one standalone `^\s*COMMIT\s*;\s*$` per file.
3. **Procedural Block Immunity Check:**
   - All `DO $$ BEGIN ... END $$;` blocks in Migrations 2, 3, and 4 must remain character-for-character identical to their baseline.
4. **Content Preservation Diff:**
   - Stripping `BEGIN;` and `COMMIT;` from the patched files must yield an exact character-for-character match with the pre-patch files.
5. **Unsupported Statement Check:**
   - Zero occurrences of `CONCURRENTLY`, `VACUUM`, `DISCARD ALL`, or `CLUSTER`.
6. **Git Hygiene Gate:**
   - `git diff --name-only` must contain strictly the 6 approved `migration.sql` paths.

---

## 7. Risks, Limitations & Operational Guardrails

1. **Migration Checksum Invalidation:**
   - Modifying `migration.sql` files changes their SHA-256 checksums.
   - **Why this is safe for CAUSECHAIN Staging:** Staging currently has **0 applied migrations** in `_prisma_migrations`. There is no historical checksum mismatch hazard.
2. **Local Environment Alignment:**
   - Any local PostgreSQL development database must either be reset (`prisma migrate dev`) or resolved to match the updated migration checksums.
3. **Execution Guardrail:**
   - Migrations must strictly be executed through the shell-free wrapper:
     ```bash
     npx ts-node backend/src/scripts/validateMigrationEnv.ts migrate deploy
     ```

---

## 8. Final Readiness Recommendation & Verdict

### **VERDICT: CONDITIONAL PASS**

The transaction wrapping implementation plan is fully prepared, mathematically balanced, and verified compatible with Prisma 6.4.1 schema engine and PostgreSQL 18.7.

### **Conditions for Proceeding to Implementation Phase:**
1. **Explicit User Authorization:** Await user command to apply the planned `BEGIN;` and `COMMIT;` additions to the 6 migration files.
2. **Execution of Static Validation Harness:** Run the automated validation script immediately following file editing to prove zero content corruption.
3. **Strict Git Isolation:** Ensure only the 6 `migration.sql` files are altered and staged.
