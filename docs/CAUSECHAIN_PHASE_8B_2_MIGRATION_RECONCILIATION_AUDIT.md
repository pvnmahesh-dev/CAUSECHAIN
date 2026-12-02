# CAUSECHAIN — Phase 8B.2: Prisma Migration History Reconciliation (Read-Only Audit)

**Date:** 2026-12-02  
**Branch:** `ui/arcade-redesign` (`62cb4b4`)  
**Scope:** Strictly read-only inspection of `_prisma_migrations`, on-disk Prisma migration SQL/checksums, and live PostgreSQL 16.16 catalog objects across `causechain_dev` and `causechain_test`.  
**Database Changes Made:** **None** (all queries executed inside `BEGIN TRANSACTION READ ONLY`).

---

## 1. Executive Summary

| Migration Directory | `causechain_dev` Status | `causechain_test` Status | Object Equivalence to `migration.sql` | Safe for Direct `prisma migrate deploy` As-Is? |
| :--- | :--- | :--- | :--- | :--- |
| `20261124110000_add_realtime_events` | **DRIFTED** (table/indexes/FK exist; no `_prisma_migrations` row) | **DRIFTED** (same) | **100% Equivalent** (`0` rows in both DBs) | **Yes** (uses `IF NOT EXISTS` + exception-guarded FK), or `migrate resolve --applied` |
| `20261124120000_add_vector_embeddings` | **DRIFTED** (table/extension/vectors exist; no `_prisma_migrations` row + index/FK drift) | **DRIFTED** (same) | **Partial Drift** (`idx_vector_embeddings_cosine` vs `idx_vector_embeddings_hnsw`; `ON UPDATE NO ACTION` vs `ON UPDATE CASCADE`; `0` rows in both DBs) | **No — FAILS** (`CREATE TABLE "vector_embeddings"` lacks `IF NOT EXISTS`) |
| `20261124150000_add_durable_orphan_storage_objects` | **PENDING** (never applied) | **PENDING** (never applied) | **Absent** (neither enum nor table exists in either DB) | **Blocked** until `20261124110000` and `20261124120000` are reconciled |

**Cross-Database Consistency:** `causechain_dev` and `causechain_test` are **100% identical** in migration history rows, installed extensions, table schemas, constraints, indexes, and zero-row states for all three target objects.

---

## 2. Complete `_prisma_migrations` History & Checksum Audit

### 2.1 On-Disk Migrations vs Live `_prisma_migrations` Records

Computed SHA-256 checksums for all six `backend/prisma/migrations/*/migration.sql` files (raw bytes equal LF-normalized bytes on all six files):

| # | Migration Name | Disk Size | On-Disk `migration.sql` SHA-256 | `causechain_dev` DB Status & Checksum | `causechain_test` DB Status & Checksum | Match |
| :---: | :--- | :---: | :--- | :--- | :--- | :--- |
| 1 | `20261116085502_init_causechain_schema` | 13,773 B | `ffb56f13d94e2e587971ebae5f7df237d5b9c01d104b3eb4a8be5daff9eada5f` | Applied `2026-11-16T08:55:02.642Z` (`ffb56f13...eada5f`, `logs: null`, `rolled_back_at: null`, `applied_steps_count: 1`) | Applied `2026-11-16T09:06:27.425Z` (`ffb56f13...eada5f`, `logs: null`, `rolled_back_at: null`, `applied_steps_count: 1`) | Exact Match |
| 2 | `20261123100000_add_google_oauth_federated_identity` | 2,370 B | `1bafde6df2f9637eb3eada502f27696210f18b7dd6c9fa4c3e2640fa2d5cf9b7` | Applied `2026-11-23T16:00:32.924Z` (`1bafde6d...5cf9b7`, `applied_steps_count: 1`) | Applied `2026-11-23T16:00:40.194Z` (`1bafde6d...5cf9b7`, `applied_steps_count: 1`) | Exact Match |
| 3 | `20261123210000_add_payment_billing_subscription` | 5,440 B | `6cfbf5dda6c2d815531b81bdeec057a37646b9c37d5c2a3b6463b768af7c7c0d` | Applied `2026-11-23T16:00:33.051Z` (`6cfbf5dd...7c7c0d`, `applied_steps_count: 1`) | Applied `2026-11-23T16:00:40.330Z` (`6cfbf5dd...7c7c0d`, `applied_steps_count: 1`) | Exact Match |
| 4 | `20261124110000_add_realtime_events` | 1,236 B | `1e3a1e41ec35a451083b2baced1e5ed75053de23cb8181762787c910fbd59419` | **No row in `_prisma_migrations`** | **No row in `_prisma_migrations`** | Missing Record |
| 5 | `20261124120000_add_vector_embeddings` | 1,919 B | `7fc619b803a04a6644ef3a6802fb71979831b61ed3ed1fb1af982387aad7c4dc` | **No row in `_prisma_migrations`** | **No row in `_prisma_migrations`** | Missing Record |
| 6 | `20261124150000_add_durable_orphan_storage_objects` | 2,200 B | `7c9686527f0f7e8a692e6ec13aa42c1879140e987eead6237c01267d442b5865` | **No row in `_prisma_migrations`** | **No row in `_prisma_migrations`** | Missing Record |

No failed or rolled-back migration rows (`rolled_back_at IS NOT NULL`) exist in either database.

---

## 3. Per-Migration Expected vs Actual Schema Comparison

### 3.1 Migration 1: `20261124110000_add_realtime_events` — **Status: `DRIFTED`** (Out-of-Band Applied, Schema 100% Equivalent)

- **Origin & Purpose:** Creates `realtime_events` transactional outbox table, 4 secondary indexes (2 unique + 2 B-tree), and cascading FK to `projects(id)`.
- **Idempotency / Destructiveness:** **Idempotent & non-destructive.** Every statement uses `IF NOT EXISTS` (`CREATE TABLE IF NOT EXISTS`, `CREATE UNIQUE INDEX IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`) or an exception-caught `DO $$ ... EXCEPTION WHEN duplicate_object THEN null; END $$;` FK block. Zero `DROP`/`ALTER`/`DELETE` statements.
- **Dependencies:** Depends only on `projects(id)` (created in `20261116085502_init_causechain_schema`). Zero incoming foreign keys reference `realtime_events`.
- **Actual Catalog Check (`causechain_dev` & `causechain_test`):**
  - Table exists (`rowCount = 0` in both DBs).
  - **All 9 columns match verbatim:** `id` (`uuid`, `NOT NULL`), `event_id` (`varchar(128)`, `NOT NULL`), `project_id` (`uuid`, `NOT NULL`), `seq` (`integer`, `NOT NULL`), `event_type` (`varchar(100)`, `NOT NULL`), `payload` (`jsonb`, `NOT NULL`), `status` (`varchar(50)`, `NOT NULL`, `DEFAULT 'PENDING'::character varying`), `published_at` (`timestamptz`, nullable), `created_at` (`timestamptz`, `NOT NULL`, `DEFAULT CURRENT_TIMESTAMP`).
  - **All constraints match verbatim:**
    - `realtime_events_pkey` (`PRIMARY KEY (id)`)
    - `realtime_events_project_id_fkey` (`FOREIGN KEY (project_id) REFERENCES projects(id) ON UPDATE CASCADE ON DELETE CASCADE`)
  - **All 5 indexes match verbatim:**
    - `realtime_events_pkey` (`UNIQUE (id)`)
    - `realtime_events_event_id_key` (`UNIQUE (event_id)`)
    - `realtime_events_project_id_seq_key` (`UNIQUE (project_id, seq)`)
    - `realtime_events_project_id_status_idx` (`BTREE (project_id, status)`)
    - `realtime_events_project_id_created_at_idx` (`BTREE (project_id, created_at)`)

### 3.2 Migration 2: `20261124120000_add_vector_embeddings` — **Status: `DRIFTED`** (Out-of-Band Applied with Minor Index & FK Drift)

- **Origin & Purpose:** Enables `vector` (`pgvector`) extension and creates `vector_embeddings` (`768`-dim `vector(768)`), 3 B-tree indexes (1 unique + 2 lookup), and 1 HNSW cosine index (`vector_cosine_ops`).
- **Idempotency / Destructiveness:** **NON-IDEMPOTENT (`CREATE TABLE` / `CREATE INDEX` omit `IF NOT EXISTS`).** Line 8 of `migration.sql` explicitly documents `(strict DDL matching schema.prisma; no IF NOT EXISTS to prevent silent drift)`. Zero destructive SQL in `migration.sql`; rollback `down.sql` is separate.
- **Dependencies:** Depends on `vector` extension (`0.8.0` installed in `public`) and `projects(id)`. Zero incoming foreign keys reference `vector_embeddings`. Note `verifyPgvectorContract.ts` and `verifyStagingDeploymentReadiness.ts` statically require `migration.sql` and `down.sql` to name the HNSW index `"idx_vector_embeddings_hnsw"`.
- **Actual Catalog Check (`causechain_dev` & `causechain_test`):**
  - Extension `vector` (`0.8.0`) installed in schema `public` in both DBs (**matches**).
  - Table exists (`rowCount = 0` in both DBs).
  - **Columns:** All 9 columns match type and nullability identically:
    - `id` (`uuid NOT NULL DEFAULT gen_random_uuid()`)
    - `project_id` (`uuid NOT NULL`)
    - `entity_type` (`varchar(50) NOT NULL`)
    - `entity_id` (`varchar(100) NOT NULL`)
    - `content` (`text NOT NULL`)
    - `embedding` (`vector(768) NOT NULL` — exact `768` dimensions confirmed via `format_type`)
    - `metadata` (`jsonb DEFAULT '{}'::jsonb`)
    - `created_at` (`timestamptz NOT NULL DEFAULT now()`) — SQL `CURRENT_TIMESTAMP` alias (`now()`), functionally identical
    - `updated_at` (`timestamptz NOT NULL DEFAULT now()`) — SQL `CURRENT_TIMESTAMP` alias (`now()`), functionally identical
  - **Schema Drift Items Identified (Identical in BOTH DBs):**
    1. **HNSW Index Name Mismatch:**  
       - Expected (`migration.sql` & `down.sql`): `"idx_vector_embeddings_hnsw"`  
       - Actual (`causechain_dev` & `causechain_test`): `"idx_vector_embeddings_cosine"` (`CREATE INDEX idx_vector_embeddings_cosine ON public.vector_embeddings USING hnsw (embedding vector_cosine_ops)`)
    2. **Foreign Key `ON UPDATE` Clause Difference:**  
       - Expected (`migration.sql` & `schema.prisma`): `FOREIGN KEY (project_id) REFERENCES projects(id) ON UPDATE CASCADE ON DELETE CASCADE`  
       - Actual (`causechain_dev` & `causechain_test`): `FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE` (no `ON UPDATE CASCADE`, defaulting to `ON UPDATE NO ACTION`).

### 3.3 Migration 3: `20261124150000_add_durable_orphan_storage_objects` — **Status: `PENDING`** (Never Applied)

- **Objects Intended by `migration.sql`:**
  1. `ENUM "OrphanObjectStatus"` with values `('DETECTED', 'CLAIMED', 'RECONCILING', 'RESOLVED', 'RETRY_PENDING', 'QUARANTINED')`.
  2. Table `"orphan_storage_objects"` (22 columns, `id` PK `orphan_storage_objects_pkey`, `object_size_bytes BIGINT DEFAULT 0`, `status "OrphanObjectStatus" DEFAULT 'DETECTED'`, leasing fields `lease_owner`, `lease_expires_at`, `fencing_token INTEGER DEFAULT 1`, etc.).
  3. 4 Indexes: `idx_orphan_storage_provider_bucket_key` (`UNIQUE (provider, bucket, object_key)`), `idx_orphan_storage_status_next_attempt` (`(status, next_attempt_at)`), `idx_orphan_storage_status_detected` (`(status, detected_at)`), `idx_orphan_storage_lease_recovery` (`(lease_owner, lease_expires_at)`).
- **Idempotency / Destructiveness:** Uses plain `CREATE TYPE` / `CREATE TABLE` / `CREATE INDEX` without `IF NOT EXISTS`. Completely additive (zero `DROP` / `ALTER` on existing tables).
- **Actual Catalog Check (`causechain_dev` & `causechain_test`):**
  - `"OrphanObjectStatus"` enum does **not** exist (`0` rows in `pg_type`/`pg_enum`).
  - `"orphan_storage_objects"` table does **not** exist (`to_regclass = null`).
- **Why It Is Absent:**
  - Previously, migrations #1–#3 (`20261116`–`20261123`) were applied via Prisma on `2026-11-23`. Afterward, `realtime_events` and `vector_embeddings` were created out-of-band (likely via an earlier schema push/bootstrap DDL script that named the HNSW index `idx_vector_embeddings_cosine`), whereas `20261124150000_add_durable_orphan_storage_objects` was added afterward for Phase 8A R2 crash-durable orphan reconciliation (`prismaDurableOrphanStore.ts` + `durableOrphanRecovery.service.ts`), whose verification suite (`verifyEvidenceConcurrencyAndRecovery.ts`) exercised an in-memory mock SQL executor rather than running against PostgreSQL. Consequently, it was never applied to `causechain_dev` or `causechain_test`.
- **Dependencies & Data Impact:** Zero foreign keys into or out of `orphan_storage_objects` (`project_id` and `evidence_id` are unlinked UUID metadata columns). Only depends internally on `"OrphanObjectStatus"` created in Step 1 of its own `migration.sql`. Applying it has **zero risk** to existing tables or data, **but** execution via `prisma migrate deploy` is blocked behind `20261124110000` and `20261124120000`.

---

## 4. Risk Assessment

| Risk | Severity | Details |
| :--- | :---: | :--- |
| Running `prisma migrate deploy` immediately without reconciling `#4` & `#5` | **HIGH (Will Fail)** | Stops at `20261124120000_add_vector_embeddings` with `ERROR: relation "vector_embeddings" already exists` because `CREATE TABLE "vector_embeddings"` omits `IF NOT EXISTS`. |
| Resolving `20261124120000` as applied without aligning index/FK drift | **LOW–MEDIUM** | `verifyVectorEmbeddingValidation` and AI Council queries work functionally (cosine ops are identical), **but** `down.sql` (`DROP INDEX IF EXISTS "idx_vector_embeddings_hnsw"`) would miss `"idx_vector_embeddings_cosine"`, and strict schema drift audits (`prisma migrate diff`) would continue flagging the index name and missing `ON UPDATE CASCADE`. Both tables currently contain **`0` rows**, so aligning the index name and FK constraint is zero-data-loss and instantaneous. |
| Running `verifyLive` / R2 orphan storage persistence (`prismaDurableOrphanStore.ts`) currently | **HIGH (Runtime Failure)** | Any live call to `prismaDurableOrphanStore.ts` in `dev` or `test` will fail with `relation "orphan_storage_objects" does not exist` until `20261124150000` is deployed. |
| Production / staging safety | **CRITICAL** | Local `backend/.env` has no `DIRECT_URL` configured, and staging/production instances must be audited independently before applying any reconciliation script there. |

---

## 5. Recommended Recovery Strategy & Exact Commands (DO NOT RUN WITHOUT AUTHORIZATION)

All existing `realtime_events` and `vector_embeddings` tables have **`0` rows** in both `causechain_dev` and `causechain_test`. Because `vector_embeddings` has minor drift (`idx_vector_embeddings_cosine` + missing `ON UPDATE CASCADE`), the **cleanest and safest approach** is:
1. Leave `realtime_events` as-is (already 100% equivalent) and mark `20261124110000_add_realtime_events` applied (or let `migrate deploy` no-op it). Marking via `migrate resolve --applied` guarantees an accurate `_prisma_migrations` ledger.
2. Normalize the two tiny DDL differences on `vector_embeddings` inside a transaction (`ALTER INDEX "idx_vector_embeddings_cosine" RENAME TO "idx_vector_embeddings_hnsw";` and recreate `vector_embeddings_project_id_fkey` with `ON UPDATE CASCADE ON DELETE CASCADE`), then record `20261124120000_add_vector_embeddings` as applied via `prisma migrate resolve --applied`.
3. Apply `20261124150000_add_durable_orphan_storage_objects` cleanly using `prisma migrate deploy` (which will execute ONLY #6 cleanly and record its checksum in `_prisma_migrations`).
4. Verify zero drift using `prisma migrate status` and read-only `prisma migrate diff`.

### Step-by-Step Authorized Execution Commands (Repeat Sequentially per Target DB: First `causechain_test`, Then `causechain_dev`)

> **Important:** Set `DIRECT_URL` in the shell environment to the isolated target database URL (first `TEST_DATABASE_URL` for `causechain_test`, validate end-to-end, then `DATABASE_URL` for `causechain_dev`). Never pass production URLs without separate backup & staging validation.

#### Phase A — Reconcile `causechain_test` First (Isolated Test Validation)

1. **Take a safety backup of `causechain_test` (optional/best practice):**
   ```powershell
   docker exec causechain-postgres pg_dump -U <DB_USER> -Fc causechain_test > backups/causechain_test_pre_8b2.dump
   ```

2. **Normalize `vector_embeddings` index name and FK `ON UPDATE CASCADE` on `causechain_test`:**
   ```sql
   BEGIN;
   ALTER INDEX IF EXISTS "idx_vector_embeddings_cosine" RENAME TO "idx_vector_embeddings_hnsw";
   ALTER TABLE "vector_embeddings" DROP CONSTRAINT IF EXISTS "vector_embeddings_project_id_fkey";
   ALTER TABLE "vector_embeddings"
     ADD CONSTRAINT "vector_embeddings_project_id_fkey"
     FOREIGN KEY ("project_id") REFERENCES "projects"("id")
     ON DELETE CASCADE ON UPDATE CASCADE;
   COMMIT;
   ```

3. **Mark the two already-present out-of-band migrations as applied in `_prisma_migrations`:**
   ```powershell
   Push-Location backend
   $env:DIRECT_URL = $env:TEST_DATABASE_URL   # resolved cleanly without printing credentials
   npx prisma migrate resolve --applied "20261124110000_add_realtime_events" --schema=prisma/schema.prisma
   npx prisma migrate resolve --applied "20261124120000_add_vector_embeddings" --schema=prisma/schema.prisma
   ```

4. **Apply the missing migration (`20261124150000_add_durable_orphan_storage_objects`) cleanly via Prisma:**
   ```powershell
   npx prisma migrate deploy --schema=prisma/schema.prisma
   ```

5. **Verify zero pending migrations & zero schema drift against `schema.prisma`:**
   ```powershell
   npx prisma migrate status --schema=prisma/schema.prisma
   npx prisma migrate diff --from-config-datasource --to-schema=prisma/schema.prisma --exit-code
   ```

6. **Run post-reconciliation verification on `causechain_test` (`NODE_ENV=test`):**
   ```powershell
   $env:NODE_ENV = "test"
   npm run test:pgvector-contract
   npm run test:ai-council
   npm run test:evidence
   ```

#### Phase B — Repeat Identical Sequence for `causechain_dev` (Only After Phase A Passes Completely)

1. Take pre-change dump of `causechain_dev` (`backups/causechain_dev_pre_8b2.dump`).
2. Run the exact same `ALTER INDEX` + `FOREIGN KEY` normalization SQL on `causechain_dev`.
3. Set `$env:DIRECT_URL` to local `causechain_dev` URL, execute `prisma migrate resolve --applied` for `20261124110000_add_realtime_events` and `20261124120000_add_vector_embeddings`.
4. Execute `npx prisma migrate deploy --schema=prisma/schema.prisma` to create `"OrphanObjectStatus"` and `"orphan_storage_objects"`.
5. Confirm `npx prisma migrate status` prints `Database schema is up to date!` and `npx prisma migrate diff` returns exit code `0`.

---

## 6. Recommended Execution Priority

Execute **Phase A (`causechain_test`) first**, verify `prisma migrate status` reports all 6 migrations applied and `prisma migrate diff` returns empty/clean, confirm `test:ai-council` and `test:db` continue passing with `0` failures, and only then execute **Phase B (`causechain_dev`)**.

---

**STOPPED:** Audit complete. No database objects, `_prisma_migrations` records, Prisma files, or application files were modified. Awaiting explicit user authorization before executing any Phase A / Phase B commands.
