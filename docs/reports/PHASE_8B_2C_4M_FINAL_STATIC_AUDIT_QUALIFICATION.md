# CAUSECHAIN — PHASE 8B.2C.4M
## FINAL STATIC AUDIT QUALIFICATION AND EVIDENCE CORRECTION

**Audit Phase:** 8B.2C.4M\
**Auditor Role:** Senior PostgreSQL, Prisma & Migration Forensic Specialist\
**Audit Scope:** Strictly Offline, Read-Only Static Verification & Evidence Correction\
**Repository Working Copy:** `C:\Users\testp\Desktop\PROJECTS\CAUSECHAIN`\
**Execution Timestamp:** 2026-11-29T20:45:00+05:30\
**Verdict:** **STATIC AUDIT QUALIFIED & VERIFIED (LIVE PREFLIGHT PENDING)**\

---

## 1. EXECUTIVE VERDICT & CORE AUDIT SUMMARY

```
====================================================================================================
                        CAUSECHAIN PHASE 8B.2C.4M CLOSURE VERDICT
====================================================================================================
  VERDICT: STATIC AUDIT QUALIFIED & VERIFIED (LIVE STAGING PREFLIGHT PENDING)

  SCOPE DISTINCTION:
  This audit is strictly static, read-only, and offline.
  Passing these static gates certifies mathematical AST parity, DDL structural consistency,
  checksum integrity, and migration syntax correctness. It DOES NOT certify live database
  readiness, runtime cloud network connectivity, or production deployment authorization,
  which require live preflight execution on an authorized staging environment.

  CORRECTIONS & QUALIFICATIONS COMPLETED:
  1. Actual PostgreSQL Operator Classes:  Corrected Phase 4L wording. Columns 'email', 'code',
                                         and 'state_hash' are defined as VARCHAR(n). In PostgreSQL,
                                         their default B-tree operator class is 'varchar_ops',
                                         NOT 'text_ops'.
  2. Prefix-Overlapping Index Reassessment: Reassessed all 4 prefix-overlapping pairs. Separated DDL
                                         facts from workload hypotheses. Because no runtime query
                                         profiling or buffer cache measurements exist, all 4 pairs
                                         are strictly classified as POTENTIALLY REDUNDANT.
  3. LIKE Prefix Matching Correction:    Retracted universal 'LIKE prefix%' indexability claims from
                                         Phase 4L. Under non-C locales (e.g., en_US.UTF-8), standard
                                         B-tree varchar_ops CANNOT accelerate LIKE 'prefix%' without
                                         explicit 'varchar_pattern_ops' or COLLATE "C".
  4. WebhookEvent Prisma Drift:          Documented the exact schema mismatch (Prisma declares
                                         redundant @@index([eventId]) omitted in Migration 3).
                                         Documented that offline 'prisma migrate diff' from migrations
                                         requires a shadow DB; static AST confirms unmanaged
                                         'prisma migrate dev' would generate an unwanted CREATE INDEX.
  5. Repository & Migration Integrity:   100% verified: all 6 migrations intact, schema.prisma intact,
                                         Git branch 'master', HEAD 'ab314ed7...', 57 tracked modified
                                         files preserved, 0 staged changes.
====================================================================================================
```

---

## 2. TASK 1 — ACTUAL POSTGRESQL OPERATOR CLASSES & DDL EVIDENCE

### 2.1 Technical Analysis of PostgreSQL Operator Classes
In PostgreSQL's system catalog (`pg_catalog.pg_opclass`), index access methods associate data types with default operator classes.
- For the `text` data type, the default B-tree operator class is `text_ops`.
- For the `character varying` (`varchar`) data type, the default B-tree operator class is **`varchar_ops`**.

When an index is declared without an explicit operator class (e.g. `CREATE INDEX ON table(column);`), PostgreSQL automatically assigns the default operator class for that column's exact catalog data type.

### 2.2 Exact SQL Definitions and Operator Class Determination

#### 1. Pair 1 (`users`): `users_email_idx` vs `users_email_key`
- **Column DDL:** `"email" VARCHAR(255) NOT NULL` (`20261116085502_init`, Line 15)
- **Unique Index DDL:** `CREATE UNIQUE INDEX "users_email_key" ON "users"("email");` (`20261116085502_init`, Line 221)
- **Secondary Index DDL:** `CREATE INDEX "users_email_idx" ON "users"("email");` (`20261116085502_init`, Line 224)
- **Data Type:** `VARCHAR(255)` (`character varying(255)`).
- **Actual PostgreSQL Operator Class:** **`varchar_ops`** (Default B-tree operator class for `varchar`).
- **Correction of Phase 4L Wording:** Phase 4L loosely stated "Default `text_ops`". That statement is hereby corrected to the exact catalog default: **`varchar_ops`**. Both indexes bind to `varchar_ops`.

#### 2. Pair 2 (`decisions`): `decisions_code_idx` vs `decisions_code_key`
- **Column DDL:** `"code" VARCHAR(20) NOT NULL` (`20261116085502_init`, Line 47)
- **Unique Index DDL:** `CREATE UNIQUE INDEX "decisions_code_key" ON "decisions"("code");` (`20261116085502_init`, Line 254)
- **Secondary Index DDL:** `CREATE INDEX "decisions_code_idx" ON "decisions"("code");` (`20261116085502_init`, Line 263)
- **Data Type:** `VARCHAR(20)` (`character varying(20)`).
- **Actual PostgreSQL Operator Class:** **`varchar_ops`** (Default B-tree operator class for `varchar`).
- **Correction of Phase 4L Wording:** Corrected from `text_ops` to **`varchar_ops`**.

#### 3. Pair 3 (`oauth_transactions`): `oauth_transactions_state_hash_idx` vs `oauth_transactions_state_hash_key`
- **Column DDL:** `"state_hash" VARCHAR(64) NOT NULL` (`20261123100000_oauth`, Line 17)
- **Unique Index DDL:** `CREATE UNIQUE INDEX IF NOT EXISTS "oauth_transactions_state_hash_key" ON "oauth_transactions"("state_hash");` (`20261123100000_oauth`, Line 47)
- **Secondary Index DDL:** `CREATE INDEX IF NOT EXISTS "oauth_transactions_state_hash_idx" ON "oauth_transactions"("state_hash");` (`20261123100000_oauth`, Line 50)
- **Data Type:** `VARCHAR(64)` (`character varying(64)`).
- **Actual PostgreSQL Operator Class:** **`varchar_ops`** (Default B-tree operator class for `varchar`).
- **Correction of Phase 4L Wording:** Corrected from `text_ops` to **`varchar_ops`**.

---

## 3. TASK 2 — QUALIFICATION OF PREFIX-OVERLAPPING INDEXES

In Phase 4L, four secondary indexes were described as "prefix-overlapping but potentially justified" with hypotheses regarding buffer pool efficiency, contention reduction, and foreign key cascade performance.

In strict static auditing, **hypotheses must be decoupled from verified DDL facts**. Performance benefits cannot be asserted without physical execution metrics (`EXPLAIN (ANALYZE, BUFFERS)`), table bloat analysis, and buffer hit ratio telemetry.

### 3.1 Item-by-Item Reassessment

#### Pair 1: `decision_relationships`
- **Secondary Index DDL:** `CREATE INDEX "decision_relationships_source_decision_id_idx" ON "decision_relationships"("source_decision_id");` (`20261116085502_init`, Line 291)
  - Columns: `("source_decision_id")` (1 column, UUID)
- **Unique Composite Index DDL:** `CREATE UNIQUE INDEX "decision_relationships_source_decision_id_target_decision_i_key" ON "decision_relationships"("source_decision_id", "target_decision_id", "type");` (`20261116085502_init`, Line 297)
  - Columns: `("source_decision_id", "target_decision_id", "type")` (3 columns: UUID, UUID, Enum)
- **Query Patterns Both Can Support:**
  - `WHERE source_decision_id = $1` (equality point lookups and range scans).
  - `WHERE source_decision_id = $1 ORDER BY source_decision_id` (ordering on leading column).
  - Foreign key constraint checks on `FOREIGN KEY (source_decision_id) REFERENCES decisions(id) ON DELETE CASCADE`.
- **Facts Established by DDL:**
  - Both indexes are B-tree indexes.
  - `source_decision_id` is the identical first column in both indexes.
  - The unique index enforces a 3-column uniqueness constraint; the secondary index does not enforce uniqueness.
- **Workload-Dependent Hypotheses (Unmeasured):**
  - Claiming that the 1-column index provides "narrower I/O", "reduces buffer pool contention", or "accelerates cascade deletes" is an unmeasured hypothesis. Without live buffer pool profiling, it is equally possible that maintaining two B-tree indexes creates net write amplification that degrades overall throughput.
- **Audit Classification:** **POTENTIALLY REDUNDANT**. (The composite index provides structural prefix coverage; no empirical workload evidence exists in the repository to substantiate separate maintenance).

#### Pair 2: `decision_evidence_refs`
- **Secondary Index DDL:** `CREATE INDEX "decision_evidence_refs_decision_id_idx" ON "decision_evidence_refs"("decision_id");` (`20261116085502_init`, Line 300)
  - Columns: `("decision_id")` (1 column, UUID)
- **Unique Composite Index DDL:** `CREATE UNIQUE INDEX "decision_evidence_refs_decision_id_mongo_evidence_id_key" ON "decision_evidence_refs"("decision_id", "mongo_evidence_id");` (`20261116085502_init`, Line 306)
  - Columns: `("decision_id", "mongo_evidence_id")` (2 columns: UUID, VARCHAR(36))
- **Query Patterns Both Can Support:**
  - `WHERE decision_id = $1`
  - Foreign key checks on `FOREIGN KEY (decision_id) REFERENCES decisions(id) ON DELETE CASCADE`.
- **Facts Established by DDL:**
  - `decision_id` is the identical leading key in both B-tree indexes.
- **Workload-Dependent Hypotheses (Unmeasured):**
  - Hypothesizing index-only count acceleration without empirical query logs or planner cost models is unverified.
- **Audit Classification:** **POTENTIALLY REDUNDANT**.

#### Pair 3: `decision_revisions`
- **Secondary Index DDL:** `CREATE INDEX "decision_revisions_decision_id_idx" ON "decision_revisions"("decision_id");` (`20261116085502_init`, Line 309)
  - Columns: `("decision_id")` (1 column, UUID)
- **Unique Composite Index DDL:** `CREATE UNIQUE INDEX "decision_revisions_decision_id_version_key" ON "decision_revisions"("decision_id", "version");` (`20261116085502_init`, Line 312)
  - Columns: `("decision_id", "version")` (2 columns: UUID, VARCHAR(20))
- **Query Patterns Both Can Support:**
  - `WHERE decision_id = $1`
  - Foreign key checks on `FOREIGN KEY (decision_id) REFERENCES decisions(id) ON DELETE CASCADE`.
- **Facts Established by DDL:**
  - `decision_id` is the identical leading key in both B-tree indexes.
  - Queries doing `WHERE decision_id = $1 ORDER BY version` are actually better served by the composite index than the single-column index.
- **Workload-Dependent Hypotheses (Unmeasured):**
  - Revision scan acceleration from the single-column index is an unverified hypothesis.
- **Audit Classification:** **POTENTIALLY REDUNDANT**.

#### Pair 4: `vector_embeddings`
- **Secondary Index DDL:** `CREATE INDEX "idx_vector_embeddings_project_type" ON "vector_embeddings"("project_id", "entity_type");` (`20261124120000_vector`, Line 28)
  - Columns: `("project_id", "entity_type")` (2 columns: UUID, VARCHAR(50))
- **Unique Composite Index DDL:** `CREATE UNIQUE INDEX "idx_vector_embeddings_project_entity" ON "vector_embeddings"("project_id", "entity_type", "entity_id");` (`20261124120000_vector`, Line 25)
  - Columns: `("project_id", "entity_type", "entity_id")` (3 columns: UUID, VARCHAR(50), UUID)
- **Query Patterns Both Can Support:**
  - `WHERE project_id = $1 AND entity_type = $2`
  - `WHERE project_id = $1`
- **Facts Established by DDL:**
  - `(project_id, entity_type)` is the exact 2-column leading prefix of the 3-column unique index.
- **Workload-Dependent Hypotheses (Unmeasured):**
  - Asserting performance gains by omitting `entity_id` is unmeasured.
- **Audit Classification:** **POTENTIALLY REDUNDANT**.

### 3.2 Summary Classification Table
| Index Pair Evaluated | Leading Prefix Overlap | DDL Uniqueness Difference | Audit Classification |
|---|:---:|:---:|:---:|
| `decision_relationships_source_decision_id_idx` vs `..._key` | Exact 1st column (`source_decision_id`) | Unique index has 3 cols | **POTENTIALLY REDUNDANT** |
| `decision_evidence_refs_decision_id_idx` vs `..._key` | Exact 1st column (`decision_id`) | Unique index has 2 cols | **POTENTIALLY REDUNDANT** |
| `decision_revisions_decision_id_idx` vs `..._key` | Exact 1st column (`decision_id`) | Unique index has 2 cols | **POTENTIALLY REDUNDANT** |
| `idx_vector_embeddings_project_type` vs `..._project_entity` | Exact 2 leading cols (`project_id, entity_type`) | Unique index has 3 cols | **POTENTIALLY REDUNDANT** |

*Note:* In adherence to strict audit safety rules, **no indexes are modified or removed**. These classifications serve as technical documentation for potential post-staging optimization.

---

## 4. TASK 3 — CORRECTION OF THE `LIKE 'prefix%'` INDEXABILITY CLAIM

### 4.1 Retraction of Phase 4L Claim
Phase 4L stated:
> *"In PostgreSQL, a unique B-tree index provides full B-tree ordering and search semantics. Any query executing `WHERE email = $1`, `WHERE email LIKE 'foo%'`, or `ORDER BY email` can be served by `users_email_key`."*

**This claim is technically incomplete and overgeneralized.**

### 4.2 Impact of Data Type, Collation, and Operator Class in PostgreSQL
In PostgreSQL:
1. **Collation and Sort Ordering:**
   Standard B-tree operator classes (`varchar_ops` and `text_ops`) order keys according to the database or column collation (e.g., ICU collations or glibc locales like `en_US.UTF-8`). Under natural language collations, character ordering is complex (e.g., case folding, diacritic weighting, ligature handling), meaning that byte-level prefix equality does not align with range collation ordering.
2. **Optimizer Behavior on `LIKE` Wildcards:**
   Because collation sorting does not match character prefix ranges under non-C locales, PostgreSQL's query planner **refuses to use a standard B-tree index** (`varchar_ops`) for `LIKE 'pattern%'` or regex `^pattern` queries!
3. **Prerequisites for Indexing `LIKE 'prefix%'`:**
   For a B-tree index on `VARCHAR` or `TEXT` to support prefix matching in PostgreSQL, one of the following two explicit DDL declarations is mandatory:
   - **Pattern Operator Class:** The index must be declared using `varchar_pattern_ops` (or `text_pattern_ops`), e.g.:
     `CREATE INDEX ON users (email varchar_pattern_ops);`
   - **C Collation:** The index or column must be explicitly declared with `COLLATE "C"`, e.g.:
     `CREATE INDEX ON users (email COLLATE "C");`
4. **Actual DDL Evidence in CAUSECHAIN:**
   - Neither `users_email_key` nor `users_email_idx` specifies `varchar_pattern_ops` or `COLLATE "C"`.
   - Neither `decisions_code_key` nor `oauth_transactions_state_hash_key` specifies pattern operator classes or C collation.
   - The migration DDL does not define database-level collation (which in managed PostgreSQL/Neon defaults to standard locale collations such as `en_US.UTF-8`).

### 4.3 Conclusion
**Standard B-tree indexes in CAUSECHAIN support equality (`=`), set membership (`IN`), range comparisons (`<`, `<=`, `>`, `>=`), and `ORDER BY` (under collation order), but CANNOT be claimed to accelerate `LIKE 'prefix%'` queries under non-C collations.** The Phase 4L claim is hereby corrected.

---

## 5. TASK 4 — PRISMA DRIFT CLARIFICATION & OFFLINE MECHANICS

### 5.1 Exact Declarations and DDL Comparison for `WebhookEvent`

- **Prisma Schema Declarations (`backend/prisma/schema.prisma`, Lines 541–551):**
  ```prisma
  model WebhookEvent {
    id          String   @id @default(uuid()) @db.Uuid
    eventId     String   @unique @map("event_id") @db.VarChar(128)
    eventType   String   @map("event_type") @db.VarChar(100)
    provider    String   @default("RAZORPAY") @db.VarChar(50)
    payloadHash String   @map("payload_hash") @db.VarChar(64)
    processedAt DateTime @default(now()) @map("processed_at") @db.Timestamptz
    status      String   @default("PROCESSED") @db.VarChar(50)
    createdAt   DateTime @default(now()) @map("created_at") @db.Timestamptz

    @@index([eventId])
    @@map("webhook_events")
  }
  ```
- **SQL Migration DDL (`20261123210000_add_payment_billing_subscription/migration.sql`, Lines 120–122):**
  ```sql
  -- CreateIndex
  CREATE UNIQUE INDEX IF NOT EXISTS "webhook_events_event_id_key" ON "webhook_events"("event_id");
  ```

### 5.2 The Exact Schema Mismatch
1. In `schema.prisma`, `eventId` has **both** `@unique` (mapping to unique index `webhook_events_event_id_key`) and `@@index([eventId])` (mapping to non-unique index `webhook_events_event_id_idx`).
2. In Migration 3, only `webhook_events_event_id_key` was generated. The secondary index `webhook_events_event_id_idx` was **omitted**.
3. Therefore, a database initialized strictly from the 6 migrations has 1 physical index on `webhook_events(event_id)`, whereas Prisma's datamodel expects 2.

### 5.3 Offline Tooling Analysis & Shadow Database Requirement
- **`prisma migrate diff` Mechanics:**
  When invoking `prisma migrate diff` with `--from-migrations`, Prisma's migration engine cannot compute the target schema from arbitrary SQL files in memory. As documented by the Prisma CLI help:
  `--shadow-database-url URL for the shadow database (only required if using --from-migrations or --to-migrations)`.
  Prisma requires executing the migration scripts against a live PostgreSQL shadow database to construct the schema catalog before generating a diff.
- **Strict Offline Compliance:**
  Because connecting to any live or shadow database is strictly prohibited in this audit, running `prisma migrate diff --from-migrations ...` was deliberately avoided.
- **Static AST & Engine Determination:**
  Static AST analysis confirms:
  If `prisma migrate dev` or `prisma migrate diff --from-url "$DATABASE_URL" --to-schema-datamodel backend/prisma/schema.prisma --script` is executed against a deployed database, Prisma will compare the physical database catalog against `schema.prisma`, detect the missing non-unique index, and generate:
  ```sql
  CREATE INDEX "webhook_events_event_id_idx" ON "webhook_events"("event_id");
  ```
  This represents a **latent drift artifact** that development workflows must be aware of.

---

## 6. TASK 5 — REPOSITORY AND MIGRATION INTEGRITY EVIDENCE

### 6.1 Migration File Fingerprints (SHA-256)
All six migration files in `backend/prisma/migrations` were re-verified byte-for-byte:

| Migration Directory & File | Size (Bytes) | SHA-256 Digest | Status |
|---|:---:|:---:|:---:|
| `[1/6] 20261116085502_init_causechain_schema/migration.sql` | 23,281 | `FFB56F13D94E2E587971EBAE5F7DF237D5B9C01D104B3EB4A8BE5DAFF9EADA5F` | **100% INTACT** |
| `[2/6] 20261123100000_add_google_oauth_federated_identity/migration.sql` | 4,244 | `1BAFDE6DF2F9637EB3EADA502F27696210F18B7DD6C9FA4C3E2640FA2D5CF9B7` | **100% INTACT** |
| `[3/6] 20261123210000_add_payment_billing_subscription/migration.sql` | 7,163 | `6CFBF5DDA6C2D815531B81BDEEC057A37646B9C37D5C2A3B6463B768AF7C7C0D` | **100% INTACT** |
| `[4/6] 20261124110000_add_realtime_events/migration.sql` | 4,449 | `1E3A1E41EC35A451083B2BACED1E5ED75053DE23CB8181762787C910FBD59419` | **100% INTACT** |
| `[5/6] 20261124120000_add_vector_embeddings/migration.sql` | 2,752 | `7FC619B803A04A6644EF3A6802FB71979831B61ED3ED1FB1AF982387AAD7C4DC` | **100% INTACT** |
| `[6/6] 20261124150000_add_durable_orphan_storage_objects/migration.sql` | 2,525 | `7C9686527F0F7E8A692E6EC13AA42C1879140E987EEAD6237C01267D442B5865` | **100% INTACT** |

### 6.2 Prisma Schema Fingerprint
- **File:** `backend/prisma/schema.prisma`
- **SHA-256 Digest:** `5637B70F502BC9094CFF31FBD44A1634C19CE0122470FF10F33098F483728757`
- **Integrity Status:** **100% INTACT** (matches baseline `5637B70F502BC9094CFF31FBD44A1634C19CE0122470FF10F33098F483728757`).

### 6.3 Git Working Copy State
| Git Verification Check | Recorded State | Required Target | Verification Status |
|---|:---:|:---:|:---:|
| **Git Current Branch** | `master` | `master` | **MATCH** |
| **HEAD Commit Hash** | `ab314ed745102158865c38642d83cec9c9e0c4ec` | `ab314ed745102158865c38642d83cec9c9e0c4ec` | **MATCH** |
| **Tracked Modified Files** | `57` | Exactly 57 files | **100% PRESERVED** |
| **Staged Git Changes** | `0` | 0 files | **CLEAN (0 STAGED)** |
| **Untracked Directory Entries** | `111` | 111 entries | **PRESERVED** |
| **Untracked Recursive Files (`-uall`)** | `163` | 163 files | **PRESERVED** |

---

## 7. TASK 6 — DETERMINISTIC REPRODUCIBILITY RESULTS

The master verification script `scratch/run_phase_8b_2c_4m_master_audit.js` was executed in two consecutive runs. Both runs completed with **exit code 0** and byte-for-byte identical output:

```text
================================================================================
       CAUSECHAIN PHASE 8B.2C.4M STATIC QUALIFICATION & AUDIT SCRIPT\
================================================================================
schema.prisma SHA-256: 5637B70F502BC9094CFF31FBD44A1634C19CE0122470FF10F33098F483728757

Migration Source Verification:
  [1/6] 20261116085502_init_causechain_schema: FFB56F13D94E2E587971EBAE5F7DF237D5B9C01D104B3EB4A8BE5DAFF9EADA5F
  [2/6] 20261123100000_add_google_oauth_federated_identity: 1BAFDE6DF2F9637EB3EADA502F27696210F18B7DD6C9FA4C3E2640FA2D5CF9B7
  [3/6] 20261123210000_add_payment_billing_subscription: 6CFBF5DDA6C2D815531B81BDEEC057A37646B9C37D5C2A3B6463B768AF7C7C0D
  [4/6] 20261124110000_add_realtime_events: 1E3A1E41EC35A451083B2BACED1E5ED75053DE23CB8181762787C910FBD59419
  [5/6] 20261124120000_add_vector_embeddings: 7FC619B803A04A6644EF3A6802FB71979831B61ED3ED1FB1AF982387AAD7C4DC
  [6/6] 20261124150000_add_durable_orphan_storage_objects: 7C9686527F0F7E8A692E6EC13AA42C1879140E987EEAD6237C01267D442B5865

Git Repository State Verification:
  Branch:                 master
  HEAD:                   ab314ed745102158865c38642d83cec9c9e0c4ec
  Tracked Modified Files: 57 (Target: 57)
  Staged Changes:         0 (Target: 0)
  Untracked (Collapsed):  111
  Untracked (Recursive):  163

[GATE 1] PostgreSQL Operator Classes & Types:
  users.email:                     VARCHAR(255) -> Default B-tree OpClass: varchar_ops (NOT text_ops)
  decisions.code:                  VARCHAR(20)  -> Default B-tree OpClass: varchar_ops (NOT text_ops)
  oauth_transactions.state_hash:   VARCHAR(64)  -> Default B-tree OpClass: varchar_ops (NOT text_ops)

[GATE 2] Reassessment of 4 Prefix-Overlapping Pairs:
  Table: decision_relationships
    Secondary: decision_relationships_source_decision_id_idx(source_decision_id)
    Unique:    decision_relationships_source_decision_id_target_decision_i_key(source_decision_id, target_decision_id, type)
    Classification: POTENTIALLY REDUNDANT
  Table: decision_evidence_refs
    Secondary: decision_evidence_refs_decision_id_idx(decision_id)
    Unique:    decision_evidence_refs_decision_id_mongo_evidence_id_key(decision_id, mongo_evidence_id)
    Classification: POTENTIALLY REDUNDANT
  Table: decision_revisions
    Secondary: decision_revisions_decision_id_idx(decision_id)
    Unique:    decision_revisions_decision_id_version_key(decision_id, version)
    Classification: POTENTIALLY REDUNDANT
  Table: vector_embeddings
    Secondary: idx_vector_embeddings_project_type(project_id, entity_type)
    Unique:    idx_vector_embeddings_project_entity(project_id, entity_type, entity_id)
    Classification: POTENTIALLY REDUNDANT

[GATE 3] LIKE Prefix-Matching Qualification:
  DDL Analysis: No COLLATE "C" or varchar_pattern_ops specified on character indexes.
  Behavior: Standard B-tree varchar_ops under non-C locales (e.g. en_US.UTF-8) CANNOT
  accelerate LIKE 'prefix%' queries. Universal indexability claim from Phase 4L retracted.

[GATE 4] WebhookEvent Prisma Drift Qualification:
  Prisma DSL: WebhookEvent defines eventId @unique AND @@index([eventId]).
  Migration 3 DDL: Creates only unique index webhook_events_event_id_key.
  Offline Diff Note: prisma migrate diff from migrations requires a shadow database;
  offline AST analysis confirms Prisma migrate dev would generate unwanted CREATE INDEX.

================================================================================
       ALL PHASE 8B.2C.4M STATIC QUALIFICATION CHECKS PASSED DETERMINISTICALLY
================================================================================
```

---

## 8. REMAINING RISKS, LIMITATIONS, AND NEXT STEPS

1. **Static vs. Dynamic Boundary:**
   - Static verification confirms AST parity, checksums, and syntax. It **does not verify** that a remote PostgreSQL/Neon cluster will successfully apply migrations under concurrent workloads, specific cluster collations, or network restrictions.
2. **Latent Drift on `WebhookEvent`:**
   - Prior to running development migrations, either remove `@@index([eventId])` from `schema.prisma` or acknowledge the generation of `webhook_events_event_id_idx`.
3. **Database Collation Planning:**
   - If prefix pattern matching (`LIKE 'pattern%'`) on `users.email` or `decisions.code` is required in production workloads, future migrations should introduce `varchar_pattern_ops` or explicit `COLLATE "C"` indexes.
4. **Empirical Index Workload Profiling:**
   - The 3 duplicate indexes and 4 prefix-overlapping indexes should be measured in a realistic staging load test using `pg_stat_user_indexes` and `EXPLAIN (ANALYZE, BUFFERS)` before determining whether dropping them provides net I/O and buffer pool benefits.

---

### Final Release Gate Decision

# **STATIC AUDIT QUALIFIED & VERIFIED (LIVE PREFLIGHT PENDING)**
