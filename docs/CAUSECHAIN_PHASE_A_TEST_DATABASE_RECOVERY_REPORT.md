# CAUSECHAIN — Phase A Test Database Migration Recovery Report

**Date:** 2026-12-02  
**Branch / Commit:** `ui/arcade-redesign` (`62cb4b4`)  
**Target Scope:** `causechain_test` ONLY (PostgreSQL 16.16 on `localhost:5432`, container `causechain-postgres`)  
**Untouched Databases:** `causechain_dev` and any production/staging databases were **NOT** modified.

---

## 1. Preflight Verification & Target Database Identity

| Verification Item | Verified Value |
| :--- | :--- |
| Git Branch & HEAD | `ui/arcade-redesign` @ `62cb4b4` |
| Docker Container | `causechain-postgres` (`postgres:16-alpine`, `127.0.0.1:5432->5432/tcp`) |
| Target Database Identity | `causechain_test` on `localhost:5432` (server socket `172.17.0.2/32:5432`) |
| PostgreSQL Engine Version | `PostgreSQL 16.16 on x86_64-pc-linux-musl, compiled by gcc (Alpine 15.2.0) 15.2.0, 64-bit` |
| `pgvector` Extension | `vector` v`0.8.0` in schema `public` |
| `DIRECT_URL` Safety Check | Not defined in `backend/.env`; explicitly injected in-memory solely as validated `TEST_DATABASE_URL` (`/causechain_test` on `localhost:5432`) for each Prisma CLI command |
| Pre-Recovery Prisma Status | 3 migrations applied; 3 pending (`20261124110000_add_realtime_events`, `20261124120000_add_vector_embeddings`, `20261124150000_add_durable_orphan_storage_objects`) |

---

## 2. Pre-Change Backup Confirmation

Before any mutation on `causechain_test`, a full PostgreSQL custom-format dump (`pg_dump -Fc`) was written outside application source directories and verified with `pg_restore --list`:

- **Backup File:** `C:\Users\testp\causechain-recovery-backups\phase-a\causechain_test_pre_phase_a_2026-12-02T11-17-43-891Z.dump`
- **File Size:** `76,204` bytes
- **Verification:** `pg_restore --list` exited cleanly (`0`) with **`171` TOC entries** (including `EXTENSION - vector`, domain enums, tables, indexes, and `_prisma_migrations` data).

---

## 3. Exact Reconciliation & Deployment Steps Executed on `causechain_test`

### Step A — Reconcile `20261124110000_add_realtime_events`
1. Confirmed read-only schema equivalence of `public.realtime_events` (`0` rows, all 9 columns, PK `realtime_events_pkey`, FK `realtime_events_project_id_fkey` `ON UPDATE CASCADE ON DELETE CASCADE`, and all 5 indexes matching `migration.sql`).
2. Executed:
   ```text
   npx prisma migrate resolve --applied 20261124110000_add_realtime_events --schema=prisma/schema.prisma
   ```
   (`DIRECT_URL`, `DATABASE_URL`, and `TEST_DATABASE_URL` pinned to `causechain_test`).
3. **Result:** `_prisma_migrations` recorded `20261124110000_add_realtime_events` (`checksum`: `1e3a1e41ec35a451083b2baced1e5ed75053de23cb8181762787c910fbd59419`, `finished_at`: `2026-12-02T11:18:05.750Z`, `rolled_back_at`: `null`, `applied_steps_count`: `0`).

### Step B — Normalize `vector_embeddings` Drift & Reconcile `20261124120000_add_vector_embeddings`
1. Confirmed pre-conditions on `causechain_test`: `vector` extension `0.8.0`, `vector_embeddings` (`0` rows, `vector(768)`), HNSW index currently named `idx_vector_embeddings_cosine`, FK `vector_embeddings_project_id_fkey` missing `ON UPDATE CASCADE`.
2. Executed transactional DDL solely against `causechain_test`:
   ```sql
   BEGIN;
   ALTER INDEX "idx_vector_embeddings_cosine" RENAME TO "idx_vector_embeddings_hnsw";
   ALTER TABLE "vector_embeddings" DROP CONSTRAINT "vector_embeddings_project_id_fkey";
   ALTER TABLE "vector_embeddings"
     ADD CONSTRAINT "vector_embeddings_project_id_fkey"
     FOREIGN KEY ("project_id") REFERENCES "projects"("id")
     ON DELETE CASCADE ON UPDATE CASCADE;
   COMMIT;
   ```
3. Verified catalog state post-DDL: `idx_vector_embeddings_hnsw` (`USING hnsw (embedding vector_cosine_ops)`), FK `FOREIGN KEY (project_id) REFERENCES projects(id) ON UPDATE CASCADE ON DELETE CASCADE`, `rowCount = 0`.
4. Executed:
   ```text
   npx prisma migrate resolve --applied 20261124120000_add_vector_embeddings --schema=prisma/schema.prisma
   ```
5. **Result:** `_prisma_migrations` recorded `20261124120000_add_vector_embeddings` (`checksum`: `7fc619b803a04a6644ef3a6802fb71979831b61ed3ed1fb1af982387aad7c4dc`, `finished_at`: `2026-12-02T11:18:42.864Z`, `rolled_back_at`: `null`, `applied_steps_count`: `0`).

### Step C — Deploy `20261124150000_add_durable_orphan_storage_objects`
1. Confirmed `"OrphanObjectStatus"` and `"orphan_storage_objects"` did not exist in `causechain_test` and `prisma migrate status` listed **only** `20261124150000_add_durable_orphan_storage_objects` as pending.
2. Executed:
   ```text
   npx prisma migrate deploy --schema=prisma/schema.prisma
   ```
3. **Result:** Applied `20261124150000_add_durable_orphan_storage_objects` cleanly (`checksum`: `7c9686527f0f7e8a692e6ec13aa42c1879140e987eead6237c01267d442b5865`, `finished_at`: `2026-12-02T11:19:23.246Z`, `rolled_back_at`: `null`, `applied_steps_count`: `1`).

---

## 4. Final `causechain_test` Migration History & Schema Verification

### 4.1 `_prisma_migrations` Ledger (All 6 Migrations Applied)

| Migration Name | SHA-256 Checksum | `finished_at` (UTC) | `applied_steps_count` | `rolled_back_at` |
| :--- | :--- | :--- | :---: | :---: |
| `20261116085502_init_causechain_schema` | `ffb56f13d94e2e587971ebae5f7df237d5b9c01d104b3eb4a8be5daff9eada5f` | `2026-11-16T09:06:27.425Z` | `1` | `null` |
| `20261123100000_add_google_oauth_federated_identity` | `1bafde6df2f9637eb3eada502f27696210f18b7dd6c9fa4c3e2640fa2d5cf9b7` | `2026-11-23T16:00:40.194Z` | `1` | `null` |
| `20261123210000_add_payment_billing_subscription` | `6cfbf5dda6c2d815531b81bdeec057a37646b9c37d5c2a3b6463b768af7c7c0d` | `2026-11-23T16:00:40.330Z` | `1` | `null` |
| `20261124110000_add_realtime_events` | `1e3a1e41ec35a451083b2baced1e5ed75053de23cb8181762787c910fbd59419` | `2026-12-02T11:18:05.750Z` | `0` | `null` |
| `20261124120000_add_vector_embeddings` | `7fc619b803a04a6644ef3a6802fb71979831b61ed3ed1fb1af982387aad7c4dc` | `2026-12-02T11:18:42.864Z` | `0` | `null` |
| `20261124150000_add_durable_orphan_storage_objects` | `7c9686527f0f7e8a692e6ec13aa42c1879140e987eead6237c01267d442b5865` | `2026-12-02T11:19:23.246Z` | `1` | `null` |

### 4.2 Prisma CLI & Catalog Health Checks

- **`npx prisma migrate status`:** Reports `6 migrations found in prisma/migrations` and **`Database schema is up to date!`**
- **`npx prisma migrate diff --from-config-datasource --to-schema=prisma/schema.prisma --exit-code`:** Exits `2` due solely to **3 expected Prisma DSL vs SQL metadata differences** (zero missing Phase A migrations or structural drift on Phase A tables):
  1. `orphan_storage_objects.id` & `vector_embeddings.id`: SQL `DEFAULT gen_random_uuid()` vs `@default(uuid())` in `schema.prisma` (which delegates UUID generation to Prisma Client).
  2. `vector_embeddings`: Raw SQL HNSW index `idx_vector_embeddings_hnsw` on `embedding vector(768)` (`vector_cosine_ops`), which Prisma DSL (`Unsupported("vector(768)")`) intentionally does not model.
  3. `webhook_events`: Pre-existing `@@index([eventId])` on `WebhookEvent` in `schema.prisma` alongside `@unique` (from prior `20261123210000`, untouched by Phase A).
- **Schema & Data Integrity:**
  - `realtime_events`: Verified intact (`0` rows).
  - `vector_embeddings`: Verified intact (`0` rows), `idx_vector_embeddings_hnsw` reported `indisvalid = true`, `indisready = true`, `amname = "hnsw"`, FK `ON UPDATE CASCADE ON DELETE CASCADE`.
  - `OrphanObjectStatus` enum: Created with all 6 values (`DETECTED`, `CLAIMED`, `RECONCILING`, `RESOLVED`, `RETRY_PENDING`, `QUARANTINED`).
  - `orphan_storage_objects`: Created (`22` columns, `0` rows, PK `orphan_storage_objects_pkey`, unique index `idx_orphan_storage_provider_bucket_key`, and indexes `idx_orphan_storage_status_next_attempt`, `idx_orphan_storage_status_detected`, `idx_orphan_storage_lease_recovery`).

---

## 5. Verification Test Results (`NODE_ENV=test`, against `causechain_test`)

| Check / Command | Scope | Result |
| :--- | :--- | :--- |
| `npm run typecheck` | Backend TypeScript compiler (`tsc --noEmit`) | **Passed** (`exit 0`) |
| `npm run test:pgvector-contract` | Migration SQL, rollback SQL, repository SQL contract | **17 / 17 assertions passed** |
| `npm run test:vector-validation` | Vector input validation & boundary serialization | **16 / 16 assertions passed** |
| `npm run test:ai-council` | AI Decision Council + `pgvector` HNSW integration | **36 / 36 passed (0 failed)** |
| `npm run test:evidence` | M7 Stage 3 Evidence Security & Integration | **67 / 67 passed (0 failed)** |
| `npm run test:lifecycle` | Auth Lifecycle suite | **65 / 65 tests passed** |
| `npm run test:evidence-concurrency` | R2 orphan store unit + concurrency/crash recovery (`Category A: 50/50`, `Category B: 16/16`) | **67 / 67 assertions passed (0 failed)** |
| `npm run test:db` (`verifyLive`) | Full 15-layer live integration suite (PostgreSQL 16, MongoDB 8.0, Hybrid 50/50, Crypto 32/32, Refresh Token 23/23, Auth Middleware 37/37, RBAC 37/37, Route Boundary 16/16, Auth Lifecycle 65/65, Context Resolution 94/94, Decision REST API 33/33, Decision Concurrency 34/34, Evidence Security 67/67, Advanced Features 87/87, AI Council 36/36) | **15 / 15 layers passed (0 failures)** |

---

## 6. Confirmation That `causechain_dev` Remains Untouched

Post-Phase A read-only inspection of `causechain_dev` verified identical pre-recovery state:
- `_prisma_migrations` still contains only the original **3** rows (`20261116085502`, `20261123100000`, `20261123210000`).
- `vector_embeddings` in `causechain_dev` still retains `idx_vector_embeddings_cosine` and FK `ON DELETE CASCADE` (without `ON UPDATE CASCADE`).
- `"orphan_storage_objects"` and `"OrphanObjectStatus"` remain absent (`null` / `false`) in `causechain_dev`.

---

**STOPPED:** Phase A (`causechain_test`) recovery is complete and verified. **Phase B (`causechain_dev`) has NOT been started** and awaits explicit user authorization.
