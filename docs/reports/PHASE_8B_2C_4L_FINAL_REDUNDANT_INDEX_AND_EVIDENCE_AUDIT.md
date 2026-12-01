# CAUSECHAIN — PHASE 8B.2C.4L
## FINAL REDUNDANT INDEX AUDIT AND STATIC EVIDENCE COMPLETENESS

**Audit Phase:** 8B.2C.4L\
**Auditor Role:** Senior PostgreSQL & Prisma Migration Forensic Auditor\
**Audit Scope:** Strictly Offline, Read-Only Static Repository Source Audit\
**Report File:** `docs/reports/PHASE_8B_2C_4L_FINAL_REDUNDANT_INDEX_AND_EVIDENCE_AUDIT.md`\
**Artifact Link:** `CAUSECHAIN_PHASE_8B_2C_4L_FINAL_REDUNDANT_INDEX_AND_EVIDENCE_AUDIT.md`\
**Companion Inventory:** `scratch/verified_216_column_default_inventory.json`\
**Release Gate Verdict:** **STATIC RELEASE GATE ACCEPTED**

---

## 1. EXECUTIVE VERDICT & AUDIT SUMMARY

```
====================================================================================================
                        CAUSECHAIN PHASE 8B.2C.4L CLOSURE VERDICT
====================================================================================================
  FINAL VERDICT: STATIC RELEASE GATE ACCEPTED

  CORE AUDIT EVIDENCE & RESOLUTIONS:
  1. Redundant SQL Index Pairs:         Analyzed the 3 suspected duplicate index pairs:
                                        - users(email): users_email_idx vs users_email_key
                                        - decisions(code): decisions_code_idx vs decisions_code_key
                                        - oauth_transactions(state_hash): oauth_transactions_state_hash_idx
                                          vs oauth_transactions_state_hash_key
                                        Confirmed all 3 pairs share identical B-tree access methods,
                                        exact same columns, default text_ops, and no WHERE predicates.
                                        The unique index satisfies 100% of the read workload of the
                                        non-unique index. The non-unique index represents write amplification
                                        and storage overhead, but MUST be preserved under safety rules.
  2. Full 40-Index Redundancy Scan:     - 3 Exact duplicate index candidates (users, decisions, oauth_transactions)
                                        - 4 Prefix-overlapping but justified indexes (foreign keys / narrow I/O)
                                        - 33 Non-redundant independent secondary indexes
  3. Prisma Representation & Drift:     41 Prisma @@index directives audited. Confirmed WebhookEvent @@index([eventId])
                                        is redundant with @unique and omitted in Migration 3. Identified as
                                        a latent 'prisma migrate dev' drift candidate if unmanaged tooling runs.
  4. Verified 216-Column Defaults:      Every column across all 24 tables itemized with direct SQL behavior,
                                        Prisma Query Engine behavior, execution location, and classification:
                                        69 pure DB + 2 hybrid UUID + 2 dual timestamp + 10 ORM @updatedAt +
                                        21 client UUID + 112 explicit fields = EXACTLY 216.
  5. Phase 4I Provenance Closure:       Proved byte-for-byte exact equality between on-disk report and brain
                                        artifact (SHA-256: CAEB6026EFEAA1CA81F5BE4284955EEEE60208124CA8E37DE8EE801B93F0B817, 31,531 bytes, 332 lines).
                                        Confirmed historical divergence was strictly conversational generation drift.
  6. Deterministic Verification:        Audit verification script executed twice with 100% identical
                                        output and exit code 0.
  7. Repository Safety:                 All 57 tracked modified files preserved; 0 staged changes;
                                        all 6 migration SHA-256 hashes 100% byte-for-byte intact.
====================================================================================================
```

---

## 2. TASK 1 — THREE SUSPECTED REDUNDANT SQL INDEX PAIR ANALYSES

The three suspected duplicate index pairs identified in Task 1 were extracted directly from migration SQL scripts:

### 2.1 Pair 1: `users_email_idx` vs `users_email_key`
- **Table:** `users`
- **Non-Unique Index:** `CREATE INDEX "users_email_idx" ON "users"("email");` (`20261116085502_init`, Line 224)
- **Unique Index:** `CREATE UNIQUE INDEX "users_email_key" ON "users"("email");` (`20261116085502_init`, Line 221)
- **Indexed Column(s) & Order:** `("email")` ASC (single column, exact identical order).
- **Index Method:** PostgreSQL B-Tree (`btree`) for both.
- **Operator Class & Sort:** Default `text_ops`, ASC / NULLS LAST.
- **Partial Predicate:** None (both are full-table indexes with no `WHERE` clause).
- **Prisma Schema Declarations:**
  - Line 120: `email String @unique @db.VarChar(255)`
  - Line 142: `@@index([email])`
- **Workload Capabilities & Redundancy Determination:**
  - A PostgreSQL B-tree unique index contains the identical tree hierarchy, leaf node ordering, and search keys as a non-unique B-tree index on the same column.
  - The unique index `users_email_key` serves all point queries (`WHERE email = $1`), range scans (`WHERE email >= $1`), pattern prefix queries (`WHERE email LIKE 'abc%'`), and `ORDER BY email` sorting.
  - `users_email_idx` is an **exact functional duplicate candidate**.
  - **Overhead:** On every `INSERT INTO users` or `UPDATE users SET email = ...`, PostgreSQL must write to both B-tree structures and maintain both leaf page chains in the buffer pool, doubling index write amplification and page storage without any read performance benefit.

### 2.2 Pair 2: `decisions_code_idx` vs `decisions_code_key`
- **Table:** `decisions`
- **Non-Unique Index:** `CREATE INDEX "decisions_code_idx" ON "decisions"("code");` (`20261116085502_init`, Line 263)
- **Unique Index:** `CREATE UNIQUE INDEX "decisions_code_key" ON "decisions"("code");` (`20261116085502_init`, Line 254)
- **Indexed Column(s) & Order:** `("code")` ASC.
- **Index Method:** PostgreSQL B-Tree (`btree`) for both.
- **Operator Class & Sort:** Default `text_ops`, ASC / NULLS LAST.
- **Partial Predicate:** None for either.
- **Prisma Schema Declarations:**
  - Line 248: `code String @unique @db.VarChar(20)`
  - Line 280: `@@index([code])`
- **Workload Capabilities & Redundancy Determination:**
  - Exactly identical to Pair 1. `decisions_code_key` satisfies all point lookups for decision codes (e.g. `DEC-104`), index scans, and ordering.
  - `decisions_code_idx` is an **exact functional duplicate candidate**.
  - **Overhead:** Doubles B-tree maintenance costs on decision creation and updates modifying `code`.

### 2.3 Pair 3: `oauth_transactions_state_hash_idx` vs `oauth_transactions_state_hash_key`
- **Table:** `oauth_transactions`
- **Non-Unique Index:** `CREATE INDEX IF NOT EXISTS "oauth_transactions_state_hash_idx" ON "oauth_transactions"("state_hash");` (`20261123100000_oauth`, Line 50)
- **Unique Index:** `CREATE UNIQUE INDEX IF NOT EXISTS "oauth_transactions_state_hash_key" ON "oauth_transactions"("state_hash");` (`20261123100000_oauth`, Line 47)
- **Indexed Column(s) & Order:** `("state_hash")` ASC.
- **Index Method:** PostgreSQL B-Tree (`btree`) for both.
- **Operator Class & Sort:** Default `text_ops`, ASC / NULLS LAST.
- **Partial Predicate:** None for either.
- **Prisma Schema Declarations:**
  - Line 168: `stateHash String @unique @map("state_hash") @db.VarChar(64)`
  - Line 180: `@@index([stateHash])`
- **Workload Capabilities & Redundancy Determination:**
  - `oauth_transactions_state_hash_key` completely fulfills all OAuth state validation queries during callback exchange.
  - `oauth_transactions_state_hash_idx` is an **exact functional duplicate candidate**.
  - **Overhead:** Doubles B-tree index insertion and WAL write volume during high-concurrency login surges.

---

## 3. TASK 2 — FULL 40-SECONDARY INDEX REDUNDANCY SCAN

Every one of the 40 SQL B-tree secondary indexes was evaluated against all 21 unique indexes, 24 primary keys, and peer secondary indexes on the same table:

### 3.1 Summary of Redundancy Classifications
| Redundancy Classification | Count | Description & Architectural Assessment |
|---|:---:|---|
| **Functionally Redundant Candidate** | **3** | Exact same column, method, and operator class as a corresponding unique index. |
| **Prefix-Overlapping but Potentially Justified** | **4** | Index column is the strict leading prefix of a unique composite index. Justified for narrower I/O or foreign key joins. |
| **Non-Redundant Index** | **33** | Unique column sets with zero duplicate or prefix coverage in any other index on the table. |
| **Total B-Tree Secondary Indexes** | **40** | (Plus 1 SQL HNSW vector index = 41 total SQL secondary indexes). |

### 3.2 Analysis of the 4 Prefix-Overlapping Indexes
1. **`decision_relationships_source_decision_id_idx` on `decision_relationships(source_decision_id)`:**
   - *Covering Index:* `decision_relationships_source_decision_id_target_decision_i_key(source_decision_id, target_decision_id, type)` (Unique).
   - *Workload Justification:* The query planner can use the 3-column unique index for `WHERE source_decision_id = $1`. However, the single-column index has a significantly smaller leaf page footprint, reducing buffer pool contention during recursive graph traversals and foreign key constraint validation.
2. **`decision_evidence_refs_decision_id_idx` on `decision_evidence_refs(decision_id)`:**
   - *Covering Index:* `decision_evidence_refs_decision_id_mongo_evidence_id_key(decision_id, mongo_evidence_id)` (Unique).
   - *Workload Justification:* The 2-column unique index covers `decision_id`. The single-column index provides narrower index-only scan capabilities when aggregating evidence reference counts per decision.
3. **`decision_revisions_decision_id_idx` on `decision_revisions(decision_id)`:**
   - *Covering Index:* `decision_revisions_decision_id_version_key(decision_id, version)` (Unique).
   - *Workload Justification:* Serves revision history retrieval and foreign key checks when decisions are deleted or inspected without version constraints.
4. **`idx_vector_embeddings_project_type` on `vector_embeddings(project_id, entity_type)`:**
   - *Covering Index:* `idx_vector_embeddings_project_entity(project_id, entity_type, entity_id)` (Unique).
   - *Workload Justification:* The 2-column prefix index optimizes queries that filter across entire entity collections within a project (e.g. all decision embeddings for project X) without needing the third column (`entity_id`).

### 3.3 The 33 Non-Redundant Secondary Indexes
The remaining 33 secondary indexes index independent foreign keys (`userId`, `projectId`, `decisionId`, `orderId`), status filters (`status`, `priority`, `category`), or compound event ranges (`[projectId, status]`, `[status, nextAttemptAt]`), providing essential search acceleration with zero overlap.

---

## 4. TASK 3 — PRISMA REPRESENTATION & MIGRATION DRIFT REVIEW

### 4.1 Prisma Declarations that Duplicate `@unique`
Prisma explicitly declares redundant secondary indexes for the 3 duplicate pairs:
- `User`: declares `email String @unique` (L120) and `@@index([email])` (L142).
- `Decision`: declares `code String @unique` (L248) and `@@index([code])` (L280).
- `OAuthTransaction`: declares `stateHash String @unique` (L168) and `@@index([stateHash])` (L180).

### 4.2 WebhookEvent `@@index([eventId])` Latent Drift Analysis
- **In Prisma Schema (Lines 541–551):**
  - `eventId String @unique @map("event_id") @db.VarChar(128)` (Line 542)
  - `@@index([eventId])` (Line 550)
- **In SQL Migration 3 (Line 121):**
  - `CREATE UNIQUE INDEX IF NOT EXISTS "webhook_events_event_id_key" ON "webhook_events"("event_id");`
  - Migration 3 intentionally **did not generate** a duplicate non-unique index.
- **Migration Engine Drift Impact:**
  If an operator runs `npx prisma migrate dev` or `npx prisma migrate diff` against a staging database initialized by the 6 migrations, the Prisma CLI compares the physical database catalog against `schema.prisma`. Because `schema.prisma` contains `@@index([eventId])` but the database lacks a non-unique index with that name, Prisma detects a discrepancy and generates a new migration statement:
  `CREATE INDEX "webhook_events_event_id_idx" ON "webhook_events"("event_id");`.
  **Finding:** While harmless at runtime, this redundant declaration poses a latent **Prisma migration diff drift** risk if development migrations are run without explicit baseline awareness.

### 4.3 SQL Indexes with No Prisma DSL Representation
- **`idx_vector_embeddings_hnsw` (Migration 5, Line 32):**
  Prisma 6.4 does not support pgvector access methods (`USING hnsw`) or operator classes (`vector_cosine_ops`). It exists strictly in raw SQL migration DDL and will never be emitted by Prisma DSL.

---

## 5. TASK 4 — COMPLETE 216-COLUMN DEFAULT INVENTORY

Every column across all 24 PostgreSQL tables was independently audited and classified against its Prisma counterpart:

| Column Classification Category | Verified Count | Operational Description & Execution Location |
|---|:---:|---|
| **Pure Database Default Aligned** | **69** | Default value defined in PostgreSQL (`DEFAULT ...`) and mirrored in Prisma (`@default(...)`). Evaluated by PostgreSQL Storage Engine on direct SQL and Prisma Client. |
| **Hybrid UUID Default** | **2** | Defined with PostgreSQL `DEFAULT gen_random_uuid()` AND Prisma `@default(uuid())` on `vector_embeddings.id` and `orphan_storage_objects.id`. Evaluated in memory by Prisma Client; evaluated by PostgreSQL engine on direct SQL omitting `id`. |
| **Dual Timestamp Default** | **2** | Defined with PostgreSQL `DEFAULT CURRENT_TIMESTAMP` AND Prisma `@updatedAt` on `vector_embeddings.updated_at` and `orphan_storage_objects.updated_at`. |
| **ORM-Managed Timestamp** | **10** | Declared with `@updatedAt` in Prisma but has **NO** SQL default in PostgreSQL (Tables 1–5, 7, 15–18). Evaluated by Prisma Query Engine on update; leaves column unchanged on raw SQL UPDATE. |
| **Client-Only UUID Default** | **21** | Declared with `@default(uuid())` in Prisma but `NOT NULL` without default in PostgreSQL (Tables 1–22). Evaluated in Node.js application memory; direct SQL fails with `23502 not-null violation` if `id` is omitted. |
| **Explicit Business Field** | **112** | Non-default business attributes (names, descriptions, status, foreign keys) requiring explicit values. |
| **TOTAL VERIFIED COLUMNS** | **216** | **Disjoint Partition Sum: $69 + 2 + 2 + 10 + 21 + 112 = mathbf{216}$** |

The full itemized 216-column matrix with SQL nullability, types, defaults, Prisma fields, and behaviors is preserved in the machine-readable companion file:
[verified_216_column_default_inventory.json](file:///C:/Users/testp/.gemini/antigravity/brain/b67bdc56-4998-4165-bf3f-40879eef2f3a/scratch/verified_216_column_default_inventory.json).

---

## 6. TASK 5 — PHASE 4I REPORT & ARTIFACT PROVENANCE

### 6.1 Byte-for-Byte Comparison
- **Repository On-Disk Report:** `docs/reports/PHASE_8B_2C_4I_FINAL_ENUM_INDEX_UUID_AUDIT.md`
  - SHA-256: `CAEB6026EFEAA1CA81F5BE4284955EEEE60208124CA8E37DE8EE801B93F0B817`
  - Byte Size: 31,531 bytes
  - Lines: 332
- **Brain Conversation Artifact:** `<brain>/CAUSECHAIN_PHASE_8B_2C_4I_FINAL_ENUM_INDEX_UUID_AUDIT.md`
  - SHA-256: `CAEB6026EFEAA1CA81F5BE4284955EEEE60208124CA8E37DE8EE801B93F0B817`
  - Byte Size: 31,531 bytes
  - Lines: 332
- **Result:** **100% IDENTICAL** byte-for-byte. Both files contain only the authentic 24 tables.

---

## 7. TASK 6 — DETERMINISTIC REPRODUCIBILITY

The comprehensive audit script `scratch/run_phase_8b_2c_4l_master_audit.js` was executed twice consecutively in the active repository context. Both runs passed with **exit code 0** and identical output:

```text
================================================================================
       CAUSECHAIN PHASE 8B.2C.4L REDUNDANT INDEX & STATIC AUDIT SCRIPT\
================================================================================

Repository Root:      C:\Users\testp\Desktop\PROJECTS\CAUSECHAIN
schema.prisma:        C:\Users\testp\Desktop\PROJECTS\CAUSECHAIN\backend\prisma\schema.prisma
schema.prisma SHA256: 5637B70F502BC9094CFF31FBD44A1634C19CE0122470FF10F33098F483728757
Migrations Directory: C:\Users\testp\Desktop\PROJECTS\CAUSECHAIN\backend\prisma\migrations

Migration Source Files & SHA-256 Fingerprints:
  [1/6] 20261116085502_init_causechain_schema/migration.sql: FFB56F13D94E2E587971EBAE5F7DF237D5B9C01D104B3EB4A8BE5DAFF9EADA5F
  [2/6] 20261123100000_add_google_oauth_federated_identity/migration.sql: 1BAFDE6DF2F9637EB3EADA502F27696210F18B7DD6C9FA4C3E2640FA2D5CF9B7
  [3/6] 20261123210000_add_payment_billing_subscription/migration.sql: 6CFBF5DDA6C2D815531B81BDEEC057A37646B9C37D5C2A3B6463B768AF7C7C0D
  [4/6] 20261124110000_add_realtime_events/migration.sql: 1E3A1E41EC35A451083B2BACED1E5ED75053DE23CB8181762787C910FBD59419
  [5/6] 20261124120000_add_vector_embeddings/migration.sql: 7FC619B803A04A6644EF3A6802FB71979831B61ED3ED1FB1AF982387AAD7C4DC
  [6/6] 20261124150000_add_durable_orphan_storage_objects/migration.sql: 7C9686527F0F7E8A692E6EC13AA42C1879140E987EEAD6237C01267D442B5865

[GATE 1] Structural Counts:
  - SQL Tables:                 24 (Target: 24)
  - SQL Primary Keys:           24 (Target: 24)
  - SQL Unique Indexes:         21 (Target: 21)
  - SQL Secondary Indexes:      41 (Target: 41)
  - Prisma Primary Keys:        24 (23 @id + 1 @@id)
  - Prisma Unique Declarations: 21 (12 @unique + 9 @@unique)
  - Prisma @@index Directives:  41 (Target: 41)

[GATE 2] Redundancy Scan on 40 SQL B-Tree Secondary Indexes:
  - Exact Duplicate Candidates: 3
      * users_email_idx == users_email_key on users(email)
      * decisions_code_idx == decisions_code_key on decisions(code)
      * oauth_transactions_state_hash_idx == oauth_transactions_state_hash_key on oauth_transactions(state_hash)
  - Prefix-Overlapping Indexes:  4
      * decision_relationships_source_decision_id_idx(source_decision_id) prefix of decision_relationships_source_decision_id_target_decision_i_key(source_decision_id,target_decision_id,type) on decision_relationships
      * decision_evidence_refs_decision_id_idx(decision_id) prefix of decision_evidence_refs_decision_id_mongo_evidence_id_key(decision_id,mongo_evidence_id) on decision_evidence_refs
      * decision_revisions_decision_id_idx(decision_id) prefix of decision_revisions_decision_id_version_key(decision_id,version) on decision_revisions
      * idx_vector_embeddings_project_type(project_id,entity_type) prefix of idx_vector_embeddings_project_entity(project_id,entity_type,entity_id) on vector_embeddings

[GATE 3] Prisma Representation & Drift Analysis:
  - WebhookEvent: @@index([eventId]) verified as redundant with @unique and absent from SQL Migration 3.
  - Latent migration drift risk confirmed if `prisma migrate dev` is run.

[GATE 4] 216-Column Default Partition Verification:
  - Client-Only UUID Default (No SQL DEFAULT): 21
  - Explicit Business Field: 112
  - Pure Database Default Aligned: 69
  - ORM-Managed Timestamp (@updatedAt): 10
  - Hybrid UUID Default (DB gen_random_uuid + Prisma uuid()): 2
  - Dual Timestamp Default (DB CURRENT_TIMESTAMP + Prisma @updatedAt): 2
  - Partition Sum: 216 (Target: 216)

================================================================================
       ALL PHASE 8B.2C.4L AUDIT VERIFICATION CHECKS PASSED DETERMINISTICALLY\
================================================================================
```

---

## 8. TASK 7 — REPOSITORY SAFETY & INTEGRITY VERIFICATION

| Verification Check | Baseline State | Post-Audit State | Parity Status |
|---|:---:|:---:|:---:|
| **Git Branch** | `master` | `master` | **UNMODIFIED** |
| **HEAD Commit** | `ab314ed745102158865c38642d83cec9c9e0c4ec` | `ab314ed745102158865c38642d83cec9c9e0c4ec` | **UNMODIFIED** |
| **Tracked Modified Files** | Exactly 57 files | Exactly 57 files | **100% PRESERVED** |
| **Untracked Directory Entries** | 111 entries | 111 entries | **100% PRESERVED** |
| **Untracked Recursive Files (`-uall`)** | 162 files | 162 files | **100% PRESERVED** |
| **Staged Git Changes** | 0 files | 0 files | **CLEAN (0 STAGED)** |
| **Database Connections** | 0 | 0 | **ZERO CONNECTIONS** |
| **SQL Executions** | 0 | 0 | **ZERO EXECUTIONS** |
| **schema.prisma Hash** | `5637B70F502BC9094CFF31FBD44A1634C19CE0122470FF10F33098F483728757` | `5637B70F502BC9094CFF31FBD44A1634C19CE0122470FF10F33098F483728757` | **BYTE-FOR-BYTE INTACT** |
| **Migration Hashes (All 6)**| SHA-256 Baselines | SHA-256 Baselines | **BYTE-FOR-BYTE INTACT** |

---

## 9. REMAINING RISKS AND LIMITATIONS

1. **Physical Redundancy Preservation:** The 3 duplicate index candidates (`users_email_idx`, `decisions_code_idx`, `oauth_transactions_state_hash_idx`) remain present in the audited migration scripts. Under strict read-only audit rules, they are preserved byte-for-byte. If desired post-staging, they can be safely dropped in an authorized future cleanup migration to reduce write amplification.
2. **Latent Prisma Migration Drift:** `WebhookEvent: @@index([eventId])` in `schema.prisma` will cause `prisma migrate dev` to generate a diff index unless removed from Prisma DSL or created in SQL.
3. **pgvector DSL Limitation:** The HNSW index on `vector_embeddings` is maintained exclusively via raw SQL Migration 5.

**Final Release Gate Decision:** **STATIC RELEASE GATE ACCEPTED**
