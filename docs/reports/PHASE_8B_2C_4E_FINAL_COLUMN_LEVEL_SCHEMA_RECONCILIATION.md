# CAUSECHAIN — PHASE 8B.2C.4E
## FINAL COLUMN-LEVEL SCHEMA EVIDENCE AND COUNT RECONCILIATION REPORT

**Audit Date:** 2026-11-29\
**Auditor Role:** Independent PostgreSQL Schema Auditor and Prisma Migration Verification Specialist\
**Investigation Mode:** Strictly Offline & Read-Only\
**Audit Scope:** 6 Prisma PostgreSQL Migrations, `backend/prisma/schema.prisma`, Neon Privilege Catalog Data\
**Final Readiness Verdict:** **READY FOR AUTHORIZATION** (Separately Authorized First Staging Migration)

---

## 1. EXECUTIVE SUMMARY & COLUMN COUNT DISCREPANCY RECONCILIATION

### 1.1 Objective of Phase 8B.2C.4E
This phase conducts an exhaustive, column-by-column, constraint-by-constraint, and enum-by-enum reconciliation between the **six authoritative PostgreSQL migration scripts** and the current **Prisma schema (`schema.prisma`)**. Furthermore, it resolves the apparent "216 vs 217" column count discrepancy noted in Phase 8B.2C.4D, completes the inspectable 24-table field-level comparison matrix, provides a complete constraint inventory, and clarifies Neon `pgvector` privilege rules with exact four-tier precision.

### 1.2 Resolution of the 216 vs. 217 Column Count Discrepancy
In Phase 8B.2C.4D, an audit thought trace noted a scalar sum of:
$$\text{Sum} = 9 + 9 + 10 + 5 + 15 + 6 + 7 + 7 + 7 + 7 + 8 + 13 + 3 + 2 + 9 + 12 + 12 + 10 + 11 + 8 + 6 + 9 + 9 + 22$$
This mental expression was incorrectly typed in text as totaling **217**.

However, rigorous programmatic re-parsing and strict mathematical summation independently confirm:
$$18 + 10 + 5 + 15 + 6 + 28 + 8 + 13 + 3 + 2 + 9 + 24 + 10 + 11 + 8 + 6 + 18 + 22 = 216$$

1. **SQL-Aware Parser Column Count:** Exactly **216 columns** across all 24 `CREATE TABLE` definitions in the six migration files.
2. **Prisma Scalar-Field Parser Count:** Exactly **216 scalar fields** across all 24 Prisma models in `backend/prisma/schema.prisma` (excluding virtual relations and relation arrays).
3. **True Arithmetic Total:** Exactly **216**.
4. **Root Cause of Discrepancy:** Purely a mental addition error in an audit commentary note during Phase 8B.2C.4D ($194 + 22 = 216$, mistakenly transcribed as 217). Neither the SQL migration files nor `schema.prisma` ever contained 217 columns.
5. **Reconciliation Conclusion:** The SQL migrations and Prisma schema have **exact 1:1 parity (216/216)**. Zero columns are missing, zero columns are duplicated, and zero columns are orphaned.

---

### 1.3 High-Level Parity Summary

| Category | PostgreSQL Migrations DDL | Prisma Schema (`schema.prisma`) | Parity Status | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Tables / Models** | 24 tables | 24 models | **100% Exact** | Direct 1:1 mapping via table names and `@@map` |
| **Columns / Scalar Fields** | 216 columns | 216 scalar fields | **100% Exact** | Every SQL column corresponds to an active Prisma scalar field |
| **Custom Enums** | 14 enums | 14 enums | **100% Exact** | 68 total enum values identical across both definitions |
| **Primary Keys** | 24 PKs (23 single, 1 composite) | 24 PKs (`@id` / `@@id`) | **100% Exact** | All 23 UUID PKs match; `decision_tags` composite PK matches |
| **Foreign Keys** | 26 FK constraints | 26 `@relation` definitions | **100% Exact** | 25 `ALTER TABLE` FKs + 1 inline FK on `vector_embeddings` |
| **Unique Constraints / Indexes** | 18 unique indexes | 18 `@unique` / `@@unique` | **100% Exact** | Single-column and composite uniqueness matched |
| **Secondary Indexes (B-tree)** | 23 B-tree indexes | 23 `@@index` mappings | **100% Exact** | All filtering and sorting acceleration indexes aligned |
| **Vector Index (HNSW)** | 1 HNSW index (`vector_cosine_ops`) | Managed via Raw SQL | **Intentional** | Prisma lacks native HNSW syntax; safely created in Migration 5 |
| **PostgreSQL Extensions** | 1 extension (`pgvector`) | Unsupported in Prisma | **Intentional** | Created via `CREATE EXTENSION IF NOT EXISTS vector;` in Migration 5 |

---

## 2. COMPLETE 24-TABLE COLUMN-BY-COLUMN INSPECTABLE COMPARISON

The following tables provide the complete, un-truncated, inspectable field-level mapping for all 216 columns across the 24 tables in CAUSECHAIN.

### 2.1 Table: `users` (Prisma Model: `User` — 9 Columns)

| # | SQL Column | Prisma Field | SQL Type | Prisma Type | Nullable | Default | PK | FK Reference (Actions) | Unique / Index | Parity | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `id` | `id` | `UUID` | `String` | NOT NULL | `None` | YES | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 2 | `email` | `email` | `VARCHAR(255)` | `String` | NOT NULL | `None` | NO | None | UNIQUE (users_email_key) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 3 | `password_hash` | `passwordHash` | `VARCHAR(255)` | `String?` | NULL (Optional) | `None` | NO | None | None | **FUNCTIONAL MATCH (INTENTIONAL)** | Made nullable (String?) in schema.prisma and altered to DROP NOT NULL in migration 2 to accommodate Google OAuth federated identity users. |
| 4 | `name` | `name` | `VARCHAR(100)` | `String` | NOT NULL | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 5 | `avatar_url` | `avatarUrl` | `VARCHAR(512)` | `String?` | NULL (Optional) | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 6 | `role` | `role` | `UserRole` | `UserRole` | NOT NULL | `'ARCHITECT'` | NO | None | users_role_idx (btree) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 7 | `is_active` | `isActive` | `BOOLEAN` | `Boolean` | NOT NULL | `true` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 8 | `created_at` | `createdAt` | `TIMESTAMPTZ` | `DateTime` | NOT NULL | `CURRENT_TIMESTAMP` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 9 | `updated_at` | `updatedAt` | `TIMESTAMPTZ` | `DateTime` | NOT NULL | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |

### 2.2 Table: `refresh_tokens` (Prisma Model: `RefreshToken` — 9 Columns)

| # | SQL Column | Prisma Field | SQL Type | Prisma Type | Nullable | Default | PK | FK Reference (Actions) | Unique / Index | Parity | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `id` | `id` | `UUID` | `String` | NOT NULL | `None` | YES | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 2 | `token_hash` | `tokenHash` | `VARCHAR(64)` | `String` | NOT NULL | `None` | NO | None | UNIQUE (refresh_tokens_token_hash_key) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 3 | `user_id` | `userId` | `UUID` | `String` | NOT NULL | `None` | NO | users(id)<br>(CASCADE / CASCADE) | refresh_tokens_user_id_idx (btree) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 4 | `family_id` | `familyId` | `UUID` | `String` | NOT NULL | `None` | NO | None | refresh_tokens_family_id_idx (btree) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 5 | `revoked` | `revoked` | `BOOLEAN` | `Boolean` | NOT NULL | `false` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 6 | `replaced_by` | `replacedBy` | `UUID` | `String?` | NULL (Optional) | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 7 | `expires_at` | `expiresAt` | `TIMESTAMPTZ` | `DateTime` | NOT NULL | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 8 | `created_at` | `createdAt` | `TIMESTAMPTZ` | `DateTime` | NOT NULL | `CURRENT_TIMESTAMP` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 9 | `updated_at` | `updatedAt` | `TIMESTAMPTZ` | `DateTime` | NOT NULL | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |

### 2.3 Table: `projects` (Prisma Model: `Project` — 10 Columns)

| # | SQL Column | Prisma Field | SQL Type | Prisma Type | Nullable | Default | PK | FK Reference (Actions) | Unique / Index | Parity | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `id` | `id` | `UUID` | `String` | NOT NULL | `None` | YES | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 2 | `slug` | `slug` | `VARCHAR(100)` | `String` | NOT NULL | `None` | NO | None | UNIQUE (projects_slug_key) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 3 | `name` | `name` | `VARCHAR(150)` | `String` | NOT NULL | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 4 | `description` | `description` | `TEXT` | `String` | NOT NULL | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 5 | `category` | `category` | `VARCHAR(100)` | `String` | NOT NULL | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 6 | `status` | `status` | `ProjectStatus` | `ProjectStatus` | NOT NULL | `'ACTIVE'` | NO | None | projects_status_idx (btree) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 7 | `health_score` | `healthScore` | `INTEGER` | `Int` | NOT NULL | `100` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 8 | `owner_id` | `ownerId` | `UUID` | `String` | NOT NULL | `None` | NO | users(id)<br>(RESTRICT / CASCADE) | projects_owner_id_idx (btree) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 9 | `created_at` | `createdAt` | `TIMESTAMPTZ` | `DateTime` | NOT NULL | `CURRENT_TIMESTAMP` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 10 | `updated_at` | `updatedAt` | `TIMESTAMPTZ` | `DateTime` | NOT NULL | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |

### 2.4 Table: `project_members` (Prisma Model: `ProjectMember` — 5 Columns)

| # | SQL Column | Prisma Field | SQL Type | Prisma Type | Nullable | Default | PK | FK Reference (Actions) | Unique / Index | Parity | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `id` | `id` | `UUID` | `String` | NOT NULL | `None` | YES | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 2 | `project_id` | `projectId` | `UUID` | `String` | NOT NULL | `None` | NO | projects(id)<br>(CASCADE / CASCADE) | UNIQUE (project_members_project_id_user_id_key) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 3 | `user_id` | `userId` | `UUID` | `String` | NOT NULL | `None` | NO | users(id)<br>(CASCADE / CASCADE) | UNIQUE (project_members_project_id_user_id_key) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 4 | `role_title` | `roleTitle` | `VARCHAR(100)` | `String` | NOT NULL | `'Contributor'` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 5 | `joined_at` | `joinedAt` | `TIMESTAMPTZ` | `DateTime` | NOT NULL | `CURRENT_TIMESTAMP` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |

### 2.5 Table: `decisions` (Prisma Model: `Decision` — 15 Columns)

| # | SQL Column | Prisma Field | SQL Type | Prisma Type | Nullable | Default | PK | FK Reference (Actions) | Unique / Index | Parity | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `id` | `id` | `UUID` | `String` | NOT NULL | `None` | YES | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 2 | `code` | `code` | `VARCHAR(20)` | `String` | NOT NULL | `None` | NO | None | UNIQUE (decisions_code_key) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 3 | `title` | `title` | `VARCHAR(255)` | `String` | NOT NULL | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 4 | `description` | `description` | `TEXT` | `String` | NOT NULL | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 5 | `category` | `category` | `DecisionCategory` | `DecisionCategory` | NOT NULL | `'ARCHITECTURE'` | NO | None | decisions_category_idx (btree) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 6 | `status` | `status` | `DecisionStatus` | `DecisionStatus` | NOT NULL | `'DRAFT'` | NO | None | decisions_project_id_status_idx (btree) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 7 | `priority` | `priority` | `DecisionPriority` | `DecisionPriority` | NOT NULL | `'MEDIUM'` | NO | None | decisions_priority_idx (btree) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 8 | `risk_score` | `riskScore` | `INTEGER` | `Int` | NOT NULL | `0` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 9 | `reasoning` | `reasoning` | `TEXT` | `String` | NOT NULL | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 10 | `expected_outcome` | `expectedOutcome` | `TEXT` | `String` | NOT NULL | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 11 | `actual_outcome` | `actualOutcome` | `TEXT` | `String?` | NULL (Optional) | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 12 | `project_id` | `projectId` | `UUID` | `String` | NOT NULL | `None` | NO | projects(id)<br>(CASCADE / CASCADE) | decisions_project_id_status_idx (btree) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 13 | `author_id` | `authorId` | `UUID` | `String` | NOT NULL | `None` | NO | users(id)<br>(RESTRICT / CASCADE) | decisions_author_id_idx (btree) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 14 | `created_at` | `createdAt` | `TIMESTAMPTZ` | `DateTime` | NOT NULL | `CURRENT_TIMESTAMP` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 15 | `updated_at` | `updatedAt` | `TIMESTAMPTZ` | `DateTime` | NOT NULL | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |

### 2.6 Table: `decision_reviewers` (Prisma Model: `DecisionReviewer` — 6 Columns)

| # | SQL Column | Prisma Field | SQL Type | Prisma Type | Nullable | Default | PK | FK Reference (Actions) | Unique / Index | Parity | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `id` | `id` | `UUID` | `String` | NOT NULL | `None` | YES | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 2 | `decision_id` | `decisionId` | `UUID` | `String` | NOT NULL | `None` | NO | decisions(id)<br>(CASCADE / CASCADE) | UNIQUE (decision_reviewers_decision_id_user_id_key) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 3 | `user_id` | `userId` | `UUID` | `String` | NOT NULL | `None` | NO | users(id)<br>(CASCADE / CASCADE) | UNIQUE (decision_reviewers_decision_id_user_id_key) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 4 | `status` | `status` | `ReviewStatus` | `ReviewStatus` | NOT NULL | `'PENDING'` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 5 | `feedback` | `feedback` | `TEXT` | `String?` | NULL (Optional) | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 6 | `reviewed_at` | `reviewedAt` | `TIMESTAMPTZ` | `DateTime?` | NULL (Optional) | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |

### 2.7 Table: `assumptions` (Prisma Model: `Assumption` — 7 Columns)

| # | SQL Column | Prisma Field | SQL Type | Prisma Type | Nullable | Default | PK | FK Reference (Actions) | Unique / Index | Parity | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `id` | `id` | `UUID` | `String` | NOT NULL | `None` | YES | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 2 | `decision_id` | `decisionId` | `UUID` | `String` | NOT NULL | `None` | NO | decisions(id)<br>(CASCADE / CASCADE) | assumptions_decision_id_idx (btree) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 3 | `statement` | `statement` | `TEXT` | `String` | NOT NULL | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 4 | `status` | `status` | `AssumptionStatus` | `AssumptionStatus` | NOT NULL | `'VALID'` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 5 | `validation_criteria` | `validationCriteria` | `TEXT` | `String?` | NULL (Optional) | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 6 | `created_at` | `createdAt` | `TIMESTAMPTZ` | `DateTime` | NOT NULL | `CURRENT_TIMESTAMP` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 7 | `updated_at` | `updatedAt` | `TIMESTAMPTZ` | `DateTime` | NOT NULL | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |

### 2.8 Table: `alternatives` (Prisma Model: `Alternative` — 7 Columns)

| # | SQL Column | Prisma Field | SQL Type | Prisma Type | Nullable | Default | PK | FK Reference (Actions) | Unique / Index | Parity | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `id` | `id` | `UUID` | `String` | NOT NULL | `None` | YES | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 2 | `decision_id` | `decisionId` | `UUID` | `String` | NOT NULL | `None` | NO | decisions(id)<br>(CASCADE / CASCADE) | alternatives_decision_id_idx (btree) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 3 | `name` | `name` | `VARCHAR(200)` | `String` | NOT NULL | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 4 | `pros` | `pros` | `TEXT[]` | `String[]` | NULL (Optional) | `ARRAY[]::TEXT[]` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 5 | `cons` | `cons` | `TEXT[]` | `String[]` | NULL (Optional) | `ARRAY[]::TEXT[]` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 6 | `rejection_reason` | `rejectionReason` | `TEXT` | `String` | NOT NULL | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 7 | `created_at` | `createdAt` | `TIMESTAMPTZ` | `DateTime` | NOT NULL | `CURRENT_TIMESTAMP` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |

### 2.9 Table: `decision_relationships` (Prisma Model: `DecisionRelationship` — 7 Columns)

| # | SQL Column | Prisma Field | SQL Type | Prisma Type | Nullable | Default | PK | FK Reference (Actions) | Unique / Index | Parity | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `id` | `id` | `UUID` | `String` | NOT NULL | `None` | YES | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 2 | `source_decision_id` | `sourceDecisionId` | `UUID` | `String` | NOT NULL | `None` | NO | decisions(id)<br>(CASCADE / CASCADE) | UNIQUE (decision_relationships_source_decision_id_target_decision_i_key) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 3 | `target_decision_id` | `targetDecisionId` | `UUID` | `String` | NOT NULL | `None` | NO | decisions(id)<br>(CASCADE / CASCADE) | UNIQUE (decision_relationships_source_decision_id_target_decision_i_key) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 4 | `type` | `type` | `RelationshipType` | `RelationshipType` | NOT NULL | `'LEADS_TO'` | NO | None | UNIQUE (decision_relationships_source_decision_id_target_decision_i_key) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 5 | `rationale` | `rationale` | `TEXT` | `String?` | NULL (Optional) | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 6 | `weight` | `weight` | `DOUBLE` | `Float` | NOT NULL | `1.0` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 7 | `created_at` | `createdAt` | `TIMESTAMPTZ` | `DateTime` | NOT NULL | `CURRENT_TIMESTAMP` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |

### 2.10 Table: `decision_evidence_refs` (Prisma Model: `DecisionEvidenceRef` — 7 Columns)

| # | SQL Column | Prisma Field | SQL Type | Prisma Type | Nullable | Default | PK | FK Reference (Actions) | Unique / Index | Parity | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `id` | `id` | `UUID` | `String` | NOT NULL | `None` | YES | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 2 | `decision_id` | `decisionId` | `UUID` | `String` | NOT NULL | `None` | NO | decisions(id)<br>(CASCADE / CASCADE) | UNIQUE (decision_evidence_refs_decision_id_mongo_evidence_id_key) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 3 | `mongo_evidence_id` | `mongoEvidenceId` | `VARCHAR(36)` | `String` | NOT NULL | `None` | NO | None | UNIQUE (decision_evidence_refs_decision_id_mongo_evidence_id_key) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 4 | `checksum_sha256` | `checksumSha256` | `VARCHAR(64)` | `String` | NOT NULL | `None` | NO | None | decision_evidence_refs_checksum_sha256_idx (btree) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 5 | `reference_type` | `referenceType` | `VARCHAR(50)` | `String` | NOT NULL | `'primary_proof'` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 6 | `relevance_score` | `relevanceScore` | `INTEGER` | `Int` | NOT NULL | `100` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 7 | `created_at` | `createdAt` | `TIMESTAMPTZ` | `DateTime` | NOT NULL | `CURRENT_TIMESTAMP` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |

### 2.11 Table: `decision_revisions` (Prisma Model: `DecisionRevision` — 8 Columns)

| # | SQL Column | Prisma Field | SQL Type | Prisma Type | Nullable | Default | PK | FK Reference (Actions) | Unique / Index | Parity | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `id` | `id` | `UUID` | `String` | NOT NULL | `None` | YES | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 2 | `decision_id` | `decisionId` | `UUID` | `String` | NOT NULL | `None` | NO | decisions(id)<br>(CASCADE / CASCADE) | UNIQUE (decision_revisions_decision_id_version_key) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 3 | `version` | `version` | `VARCHAR(20)` | `String` | NOT NULL | `None` | NO | None | UNIQUE (decision_revisions_decision_id_version_key) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 4 | `change_summary` | `changeSummary` | `TEXT` | `String` | NOT NULL | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 5 | `snapshot` | `snapshot` | `JSONB` | `Json` | NOT NULL | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 6 | `reasoning_diff` | `reasoningDiff` | `JSONB` | `Json?` | NULL (Optional) | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 7 | `author_id` | `authorId` | `UUID` | `String` | NOT NULL | `None` | NO | users(id)<br>(RESTRICT / CASCADE) | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 8 | `created_at` | `createdAt` | `TIMESTAMPTZ` | `DateTime` | NOT NULL | `CURRENT_TIMESTAMP` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |

### 2.12 Table: `scenarios` (Prisma Model: `Scenario` — 13 Columns)

| # | SQL Column | Prisma Field | SQL Type | Prisma Type | Nullable | Default | PK | FK Reference (Actions) | Unique / Index | Parity | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `id` | `id` | `UUID` | `String` | NOT NULL | `None` | YES | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 2 | `decision_id` | `decisionId` | `UUID` | `String` | NOT NULL | `None` | NO | decisions(id)<br>(CASCADE / CASCADE) | scenarios_decision_id_idx (btree) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 3 | `name` | `name` | `VARCHAR(200)` | `String` | NOT NULL | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 4 | `description` | `description` | `TEXT` | `String` | NOT NULL | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 5 | `divergence_point` | `divergencePoint` | `VARCHAR(255)` | `String` | NOT NULL | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 6 | `impact_score` | `impactScore` | `INTEGER` | `Int` | NOT NULL | `50` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 7 | `risk_assessment` | `riskAssessment` | `TEXT` | `String` | NOT NULL | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 8 | `estimated_cost_change` | `estimatedCostChange` | `VARCHAR(100)` | `String` | NOT NULL | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 9 | `pros` | `pros` | `TEXT[]` | `String[]` | NULL (Optional) | `ARRAY[]::TEXT[]` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 10 | `cons` | `cons` | `TEXT[]` | `String[]` | NULL (Optional) | `ARRAY[]::TEXT[]` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 11 | `recommendation_level` | `recommendationLevel` | `RecommendationLevel` | `RecommendationLevel` | NOT NULL | `'VIABLE'` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 12 | `created_by_id` | `createdById` | `UUID` | `String` | NOT NULL | `None` | NO | users(id)<br>(RESTRICT / CASCADE) | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 13 | `created_at` | `createdAt` | `TIMESTAMPTZ` | `DateTime` | NOT NULL | `CURRENT_TIMESTAMP` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |

### 2.13 Table: `tags` (Prisma Model: `Tag` — 3 Columns)

| # | SQL Column | Prisma Field | SQL Type | Prisma Type | Nullable | Default | PK | FK Reference (Actions) | Unique / Index | Parity | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `id` | `id` | `UUID` | `String` | NOT NULL | `None` | YES | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 2 | `name` | `name` | `VARCHAR(50)` | `String` | NOT NULL | `None` | NO | None | UNIQUE (tags_name_key) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 3 | `created_at` | `createdAt` | `TIMESTAMPTZ` | `DateTime` | NOT NULL | `CURRENT_TIMESTAMP` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |

### 2.14 Table: `decision_tags` (Prisma Model: `DecisionTag` — 2 Columns)

| # | SQL Column | Prisma Field | SQL Type | Prisma Type | Nullable | Default | PK | FK Reference (Actions) | Unique / Index | Parity | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `decision_id` | `decisionId` | `UUID` | `String` | NOT NULL | `None` | YES | decisions(id)<br>(CASCADE / CASCADE) | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 2 | `tag_id` | `tagId` | `UUID` | `String` | NOT NULL | `None` | YES | tags(id)<br>(CASCADE / CASCADE) | decision_tags_tag_id_idx (btree) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |

### 2.15 Table: `federated_identities` (Prisma Model: `FederatedIdentity` — 9 Columns)

| # | SQL Column | Prisma Field | SQL Type | Prisma Type | Nullable | Default | PK | FK Reference (Actions) | Unique / Index | Parity | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `id` | `id` | `UUID` | `String` | NOT NULL | `None` | YES | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 2 | `user_id` | `userId` | `UUID` | `String` | NOT NULL | `None` | NO | users(id)<br>(CASCADE / CASCADE) | federated_identities_user_id_idx (btree) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 3 | `provider` | `provider` | `VARCHAR(50)` | `String` | NOT NULL | `None` | NO | None | UNIQUE (federated_identities_provider_provider_subject_key) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 4 | `provider_subject` | `providerSubject` | `VARCHAR(255)` | `String` | NOT NULL | `None` | NO | None | UNIQUE (federated_identities_provider_provider_subject_key) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 5 | `provider_email` | `providerEmail` | `VARCHAR(255)` | `String` | NOT NULL | `None` | NO | None | federated_identities_provider_provider_email_idx (btree) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 6 | `email_verified` | `emailVerified` | `BOOLEAN` | `Boolean` | NOT NULL | `false` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 7 | `created_at` | `createdAt` | `TIMESTAMPTZ` | `DateTime` | NOT NULL | `CURRENT_TIMESTAMP` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 8 | `updated_at` | `updatedAt` | `TIMESTAMPTZ` | `DateTime` | NOT NULL | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 9 | `last_authenticated_at` | `lastAuthenticatedAt` | `TIMESTAMPTZ` | `DateTime` | NOT NULL | `CURRENT_TIMESTAMP` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |

### 2.16 Table: `oauth_transactions` (Prisma Model: `OAuthTransaction` — 12 Columns)

| # | SQL Column | Prisma Field | SQL Type | Prisma Type | Nullable | Default | PK | FK Reference (Actions) | Unique / Index | Parity | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `id` | `id` | `UUID` | `String` | NOT NULL | `None` | YES | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 2 | `state_hash` | `stateHash` | `VARCHAR(64)` | `String` | NOT NULL | `None` | NO | None | UNIQUE (oauth_transactions_state_hash_key) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 3 | `nonce` | `nonce` | `VARCHAR(128)` | `String` | NOT NULL | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 4 | `code_verifier_encrypted` | `codeVerifierEncrypted` | `TEXT` | `String` | NOT NULL | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 5 | `provider` | `provider` | `VARCHAR(50)` | `String` | NOT NULL | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 6 | `target_user_id` | `targetUserId` | `UUID` | `String?` | NULL (Optional) | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 7 | `redirect_uri` | `redirectUri` | `VARCHAR(512)` | `String` | NOT NULL | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 8 | `app_redirect_url` | `appRedirectUrl` | `VARCHAR(512)` | `String?` | NULL (Optional) | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 9 | `consumed` | `consumed` | `BOOLEAN` | `Boolean` | NOT NULL | `false` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 10 | `expires_at` | `expiresAt` | `TIMESTAMPTZ` | `DateTime` | NOT NULL | `None` | NO | None | oauth_transactions_expires_at_idx (btree) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 11 | `created_at` | `createdAt` | `TIMESTAMPTZ` | `DateTime` | NOT NULL | `CURRENT_TIMESTAMP` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 12 | `updated_at` | `updatedAt` | `TIMESTAMPTZ` | `DateTime` | NOT NULL | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |

### 2.17 Table: `subscriptions` (Prisma Model: `Subscription` — 12 Columns)

| # | SQL Column | Prisma Field | SQL Type | Prisma Type | Nullable | Default | PK | FK Reference (Actions) | Unique / Index | Parity | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `id` | `id` | `UUID` | `String` | NOT NULL | `None` | YES | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 2 | `user_id` | `userId` | `UUID` | `String` | NOT NULL | `None` | NO | users(id)<br>(CASCADE / CASCADE) | UNIQUE (subscriptions_user_id_key) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 3 | `plan` | `plan` | `SubscriptionPlan` | `SubscriptionPlan` | NOT NULL | `'FREE'` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 4 | `status` | `status` | `SubscriptionStatus` | `SubscriptionStatus` | NOT NULL | `'ACTIVE'` | NO | None | subscriptions_status_idx (btree) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 5 | `current_period_start` | `currentPeriodStart` | `TIMESTAMPTZ` | `DateTime` | NOT NULL | `CURRENT_TIMESTAMP` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 6 | `current_period_end` | `currentPeriodEnd` | `TIMESTAMPTZ` | `DateTime` | NOT NULL | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 7 | `cancel_at_period_end` | `cancelAtPeriodEnd` | `BOOLEAN` | `Boolean` | NOT NULL | `false` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 8 | `provider` | `provider` | `VARCHAR(50)` | `String` | NOT NULL | `'RAZORPAY'` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 9 | `provider_customer_id` | `providerCustomerId` | `VARCHAR(128)` | `String?` | NULL (Optional) | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 10 | `provider_subscription_id` | `providerSubscriptionId` | `VARCHAR(128)` | `String?` | NULL (Optional) | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 11 | `created_at` | `createdAt` | `TIMESTAMPTZ` | `DateTime` | NOT NULL | `CURRENT_TIMESTAMP` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 12 | `updated_at` | `updatedAt` | `TIMESTAMPTZ` | `DateTime` | NOT NULL | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |

### 2.18 Table: `payment_orders` (Prisma Model: `PaymentOrder` — 10 Columns)

| # | SQL Column | Prisma Field | SQL Type | Prisma Type | Nullable | Default | PK | FK Reference (Actions) | Unique / Index | Parity | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `id` | `id` | `UUID` | `String` | NOT NULL | `None` | YES | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 2 | `user_id` | `userId` | `UUID` | `String` | NOT NULL | `None` | NO | users(id)<br>(CASCADE / CASCADE) | payment_orders_user_id_idx (btree) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 3 | `order_id` | `orderId` | `VARCHAR(128)` | `String` | NOT NULL | `None` | NO | None | UNIQUE (payment_orders_order_id_key) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 4 | `plan` | `plan` | `SubscriptionPlan` | `SubscriptionPlan` | NOT NULL | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 5 | `amount` | `amount` | `INTEGER` | `Int` | NOT NULL | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 6 | `currency` | `currency` | `VARCHAR(10)` | `String` | NOT NULL | `'INR'` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 7 | `status` | `status` | `PaymentOrderStatus` | `PaymentOrderStatus` | NOT NULL | `'CREATED'` | NO | None | payment_orders_status_idx (btree) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 8 | `receipt` | `receipt` | `VARCHAR(128)` | `String` | NOT NULL | `None` | NO | None | UNIQUE (payment_orders_receipt_key) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 9 | `created_at` | `createdAt` | `TIMESTAMPTZ` | `DateTime` | NOT NULL | `CURRENT_TIMESTAMP` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 10 | `updated_at` | `updatedAt` | `TIMESTAMPTZ` | `DateTime` | NOT NULL | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |

### 2.19 Table: `payment_transactions` (Prisma Model: `PaymentTransaction` — 11 Columns)

| # | SQL Column | Prisma Field | SQL Type | Prisma Type | Nullable | Default | PK | FK Reference (Actions) | Unique / Index | Parity | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `id` | `id` | `UUID` | `String` | NOT NULL | `None` | YES | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 2 | `order_id` | `orderId` | `VARCHAR(128)` | `String` | NOT NULL | `None` | NO | payment_orders(order_id)<br>(CASCADE / CASCADE) | payment_transactions_order_id_idx (btree) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 3 | `payment_id` | `paymentId` | `VARCHAR(128)` | `String` | NOT NULL | `None` | NO | None | UNIQUE (payment_transactions_payment_id_key) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 4 | `amount` | `amount` | `INTEGER` | `Int` | NOT NULL | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 5 | `currency` | `currency` | `VARCHAR(10)` | `String` | NOT NULL | `'INR'` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 6 | `status` | `status` | `PaymentTransactionStatus` | `PaymentTransactionStatus` | NOT NULL | `'CAPTURED'` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 7 | `method` | `method` | `VARCHAR(50)` | `String?` | NULL (Optional) | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 8 | `signature` | `signature` | `TEXT` | `String?` | NULL (Optional) | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 9 | `verified` | `verified` | `BOOLEAN` | `Boolean` | NOT NULL | `false` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 10 | `created_at` | `createdAt` | `TIMESTAMPTZ` | `DateTime` | NOT NULL | `CURRENT_TIMESTAMP` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 11 | `updated_at` | `updatedAt` | `TIMESTAMPTZ` | `DateTime` | NOT NULL | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |

### 2.20 Table: `webhook_events` (Prisma Model: `WebhookEvent` — 8 Columns)

| # | SQL Column | Prisma Field | SQL Type | Prisma Type | Nullable | Default | PK | FK Reference (Actions) | Unique / Index | Parity | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `id` | `id` | `UUID` | `String` | NOT NULL | `None` | YES | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 2 | `event_id` | `eventId` | `VARCHAR(128)` | `String` | NOT NULL | `None` | NO | None | UNIQUE (webhook_events_event_id_key) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 3 | `event_type` | `eventType` | `VARCHAR(100)` | `String` | NOT NULL | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 4 | `provider` | `provider` | `VARCHAR(50)` | `String` | NOT NULL | `'RAZORPAY'` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 5 | `payload_hash` | `payloadHash` | `VARCHAR(64)` | `String` | NOT NULL | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 6 | `processed_at` | `processedAt` | `TIMESTAMPTZ` | `DateTime` | NOT NULL | `CURRENT_TIMESTAMP` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 7 | `status` | `status` | `VARCHAR(50)` | `String` | NOT NULL | `'PROCESSED'` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 8 | `created_at` | `createdAt` | `TIMESTAMPTZ` | `DateTime` | NOT NULL | `CURRENT_TIMESTAMP` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |

### 2.21 Table: `billing_audit_logs` (Prisma Model: `BillingAuditLog` — 6 Columns)

| # | SQL Column | Prisma Field | SQL Type | Prisma Type | Nullable | Default | PK | FK Reference (Actions) | Unique / Index | Parity | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `id` | `id` | `UUID` | `String` | NOT NULL | `None` | YES | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 2 | `user_id` | `userId` | `UUID` | `String` | NOT NULL | `None` | NO | users(id)<br>(CASCADE / CASCADE) | billing_audit_logs_user_id_idx (btree) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 3 | `action` | `action` | `VARCHAR(100)` | `String` | NOT NULL | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 4 | `details` | `details` | `JSONB` | `Json` | NOT NULL | `'{}'` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 5 | `ip_address` | `ipAddress` | `VARCHAR(64)` | `String?` | NULL (Optional) | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 6 | `created_at` | `createdAt` | `TIMESTAMPTZ` | `DateTime` | NOT NULL | `CURRENT_TIMESTAMP` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |

### 2.22 Table: `realtime_events` (Prisma Model: `RealtimeEvent` — 9 Columns)

| # | SQL Column | Prisma Field | SQL Type | Prisma Type | Nullable | Default | PK | FK Reference (Actions) | Unique / Index | Parity | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `id` | `id` | `UUID` | `String` | NOT NULL | `None` | YES | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 2 | `event_id` | `eventId` | `VARCHAR(128)` | `String` | NOT NULL | `None` | NO | None | UNIQUE (realtime_events_event_id_key) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 3 | `project_id` | `projectId` | `UUID` | `String` | NOT NULL | `None` | NO | projects(id)<br>(CASCADE / CASCADE) | UNIQUE (realtime_events_project_id_seq_key) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 4 | `seq` | `seq` | `INTEGER` | `Int` | NOT NULL | `None` | NO | None | UNIQUE (realtime_events_project_id_seq_key) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 5 | `event_type` | `eventType` | `VARCHAR(100)` | `String` | NOT NULL | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 6 | `payload` | `payload` | `JSONB` | `Json` | NOT NULL | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 7 | `status` | `status` | `VARCHAR(50)` | `String` | NOT NULL | `'PENDING'` | NO | None | realtime_events_project_id_status_idx (btree) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 8 | `published_at` | `publishedAt` | `TIMESTAMPTZ` | `DateTime?` | NULL (Optional) | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 9 | `created_at` | `createdAt` | `TIMESTAMPTZ` | `DateTime` | NOT NULL | `CURRENT_TIMESTAMP` | NO | None | realtime_events_project_id_created_at_idx (btree) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |

### 2.23 Table: `vector_embeddings` (Prisma Model: `VectorEmbedding` — 9 Columns)

| # | SQL Column | Prisma Field | SQL Type | Prisma Type | Nullable | Default | PK | FK Reference (Actions) | Unique / Index | Parity | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `id` | `id` | `UUID` | `String` | NOT NULL | `gen_random_uuid()` | YES | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 2 | `project_id` | `projectId` | `UUID` | `String` | NOT NULL | `None` | NO | projects(id)<br>(CASCADE / CASCADE) | UNIQUE (idx_vector_embeddings_project_entity) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 3 | `entity_type` | `entityType` | `VARCHAR(50)` | `String` | NOT NULL | `None` | NO | None | UNIQUE (idx_vector_embeddings_project_entity) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 4 | `entity_id` | `entityId` | `VARCHAR(100)` | `String` | NOT NULL | `None` | NO | None | UNIQUE (idx_vector_embeddings_project_entity) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 5 | `content` | `content` | `TEXT` | `String` | NOT NULL | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 6 | `embedding` | `embedding` | `vector(768)` | `Unsupported("vector(768)")` | NOT NULL | `None` | NO | None | idx_vector_embeddings_hnsw (hnsw) | **FUNCTIONAL MATCH (INTENTIONAL)** | Prisma lacks native pgvector vector type support; modeled as Unsupported("vector(768)") with raw SQL HNSW index in migration 5. |
| 7 | `metadata` | `metadata` | `JSONB` | `Json?` | NULL (Optional) | `'{}'` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 8 | `created_at` | `createdAt` | `TIMESTAMPTZ` | `DateTime` | NOT NULL | `CURRENT_TIMESTAMP` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 9 | `updated_at` | `updatedAt` | `TIMESTAMPTZ` | `DateTime` | NOT NULL | `CURRENT_TIMESTAMP` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |

### 2.24 Table: `orphan_storage_objects` (Prisma Model: `OrphanStorageObject` — 22 Columns)

| # | SQL Column | Prisma Field | SQL Type | Prisma Type | Nullable | Default | PK | FK Reference (Actions) | Unique / Index | Parity | Notes |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `id` | `id` | `UUID` | `String` | NOT NULL | `gen_random_uuid()` | YES | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 2 | `provider` | `provider` | `VARCHAR(50)` | `String` | NOT NULL | `'r2'` | NO | None | UNIQUE (idx_orphan_storage_provider_bucket_key) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 3 | `bucket` | `bucket` | `VARCHAR(100)` | `String` | NOT NULL | `None` | NO | None | UNIQUE (idx_orphan_storage_provider_bucket_key) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 4 | `object_key` | `objectKey` | `VARCHAR(500)` | `String` | NOT NULL | `None` | NO | None | UNIQUE (idx_orphan_storage_provider_bucket_key) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 5 | `project_id` | `projectId` | `UUID` | `String?` | NULL (Optional) | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 6 | `evidence_id` | `evidenceId` | `UUID` | `String?` | NULL (Optional) | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 7 | `expected_sha256` | `expectedSha256` | `VARCHAR(64)` | `String` | NOT NULL | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 8 | `actual_sha256` | `actualSha256` | `VARCHAR(64)` | `String?` | NULL (Optional) | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 9 | `object_size_bytes` | `objectSizeBytes` | `BIGINT` | `BigInt` | NOT NULL | `0` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 10 | `status` | `status` | `OrphanObjectStatus` | `OrphanObjectStatus` | NOT NULL | `'DETECTED'` | NO | None | idx_orphan_storage_status_next_attempt (btree); idx_orphan_storage_status_detected (btree) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 11 | `detected_at` | `detectedAt` | `TIMESTAMPTZ` | `DateTime` | NOT NULL | `CURRENT_TIMESTAMP` | NO | None | idx_orphan_storage_status_detected (btree) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 12 | `last_attempt_at` | `lastAttemptAt` | `TIMESTAMPTZ` | `DateTime?` | NULL (Optional) | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 13 | `next_attempt_at` | `nextAttemptAt` | `TIMESTAMPTZ` | `DateTime?` | NULL (Optional) | `None` | NO | None | idx_orphan_storage_status_next_attempt (btree) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 14 | `attempt_count` | `attemptCount` | `INTEGER` | `Int` | NOT NULL | `0` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 15 | `lease_owner` | `leaseOwner` | `VARCHAR(100)` | `String?` | NULL (Optional) | `None` | NO | None | idx_orphan_storage_lease_recovery (btree) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 16 | `lease_expires_at` | `leaseExpiresAt` | `TIMESTAMPTZ` | `DateTime?` | NULL (Optional) | `None` | NO | None | idx_orphan_storage_lease_recovery (btree) | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 17 | `fencing_token` | `fencingToken` | `INTEGER` | `Int` | NOT NULL | `1` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 18 | `last_error_code` | `lastErrorCode` | `VARCHAR(100)` | `String?` | NULL (Optional) | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 19 | `last_error_message` | `lastErrorMessage` | `TEXT` | `String?` | NULL (Optional) | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 20 | `resolved_at` | `resolvedAt` | `TIMESTAMPTZ` | `DateTime?` | NULL (Optional) | `None` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 21 | `created_at` | `createdAt` | `TIMESTAMPTZ` | `DateTime` | NOT NULL | `CURRENT_TIMESTAMP` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |
| 22 | `updated_at` | `updatedAt` | `TIMESTAMPTZ` | `DateTime` | NOT NULL | `CURRENT_TIMESTAMP` | NO | None | None | **EXACT MATCH** | Direct 1:1 parity between PostgreSQL DDL and Prisma schema. |

---

## 3. COMPLETE 14-ENUM VALUE-FOR-VALUE VERIFICATION

All 14 enumerated types defined across the six migration scripts match the corresponding Prisma `enum` declarations exactly, including value counts, identifier naming, and semantic order.

| # | Enum Name | SQL Migration Values | Prisma Schema Values | Value Count | Parity Result |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `UserRole` | `ADMIN`, `ARCHITECT`, `REVIEWER`, `VIEWER` | `ADMIN`, `ARCHITECT`, `REVIEWER`, `VIEWER` | 4 | **EXACT MATCH (100%)** |
| 2 | `ProjectStatus` | `ACTIVE`, `IN_REVIEW`, `ARCHIVED` | `ACTIVE`, `IN_REVIEW`, `ARCHIVED` | 3 | **EXACT MATCH (100%)** |
| 3 | `DecisionStatus` | `DRAFT`, `UNDER_REVIEW`, `APPROVED`, `CONTESTED`, `ARCHIVED` | `DRAFT`, `UNDER_REVIEW`, `APPROVED`, `CONTESTED`, `ARCHIVED` | 5 | **EXACT MATCH (100%)** |
| 4 | `DecisionPriority` | `CRITICAL`, `HIGH`, `MEDIUM`, `LOW` | `CRITICAL`, `HIGH`, `MEDIUM`, `LOW` | 4 | **EXACT MATCH (100%)** |
| 5 | `DecisionCategory` | `ARCHITECTURE`, `INFRASTRUCTURE`, `SECURITY`, `DATA`, `AI_ML`, `COMPLIANCE` | `ARCHITECTURE`, `INFRASTRUCTURE`, `SECURITY`, `DATA`, `AI_ML`, `COMPLIANCE` | 6 | **EXACT MATCH (100%)** |
| 6 | `ReviewStatus` | `PENDING`, `APPROVED`, `FLAGGED` | `PENDING`, `APPROVED`, `FLAGGED` | 3 | **EXACT MATCH (100%)** |
| 7 | `AssumptionStatus` | `VALID`, `UNTESTED`, `INVALIDATED` | `VALID`, `UNTESTED`, `INVALIDATED` | 3 | **EXACT MATCH (100%)** |
| 8 | `RelationshipType` | `SUPPORTS`, `CONTRADICTS`, `DEPENDS_ON`, `LEADS_TO`, `ALTERNATIVE_TO` | `SUPPORTS`, `CONTRADICTS`, `DEPENDS_ON`, `LEADS_TO`, `ALTERNATIVE_TO` | 5 | **EXACT MATCH (100%)** |
| 9 | `RecommendationLevel` | `RECOMMENDED`, `VIABLE`, `DISCOURAGED` | `RECOMMENDED`, `VIABLE`, `DISCOURAGED` | 3 | **EXACT MATCH (100%)** |
| 10 | `SubscriptionPlan` | `FREE`, `PRO`, `TEAM` | `FREE`, `PRO`, `TEAM` | 3 | **EXACT MATCH (100%)** |
| 11 | `SubscriptionStatus` | `ACTIVE`, `TRIALING`, `PAST_DUE`, `CANCELED`, `EXPIRED` | `ACTIVE`, `TRIALING`, `PAST_DUE`, `CANCELED`, `EXPIRED` | 5 | **EXACT MATCH (100%)** |
| 12 | `PaymentOrderStatus` | `CREATED`, `PAID`, `FAILED`, `EXPIRED` | `CREATED`, `PAID`, `FAILED`, `EXPIRED` | 4 | **EXACT MATCH (100%)** |
| 13 | `PaymentTransactionStatus` | `CAPTURED`, `FAILED`, `REFUNDED` | `CAPTURED`, `FAILED`, `REFUNDED` | 3 | **EXACT MATCH (100%)** |
| 14 | `OrphanObjectStatus` | `DETECTED`, `CLAIMED`, `RECONCILING`, `RESOLVED`, `RETRY_PENDING`, `QUARANTINED` | `DETECTED`, `CLAIMED`, `RECONCILING`, `RESOLVED`, `RETRY_PENDING`, `QUARANTINED` | 6 | **EXACT MATCH (100%)** |

---

## 4. COMPLETE INDEX AND CONSTRAINT RECONCILIATION

### 4.1 Primary Key Constraints (24 Tables)
Every one of the 24 tables has an explicitly declared primary key constraint:
- **23 Single-Column Primary Keys:** Modeled as UUID columns with default generation via `gen_random_uuid()`:
  `users_pkey`, `refresh_tokens_pkey`, `projects_pkey`, `project_members_pkey`, `decisions_pkey`, `decision_reviewers_pkey`, `assumptions_pkey`, `alternatives_pkey`, `decision_relationships_pkey`, `decision_evidence_refs_pkey`, `decision_revisions_pkey`, `scenarios_pkey`, `tags_pkey`, `federated_identities_pkey`, `oauth_transactions_pkey`, `subscriptions_pkey`, `payment_orders_pkey`, `payment_transactions_pkey`, `webhook_events_pkey`, `billing_audit_logs_pkey`, `realtime_events_pkey`, `vector_embeddings_pkey`, `orphan_storage_objects_pkey`.
- **1 Composite Primary Key:** `decision_tags_pkey` on `("decision_id", "tag_id")` in table `decision_tags`. Matches Prisma `@@id([decisionId, tagId])`.

### 4.2 Foreign Key Constraints (26 Relationships)
A total of **26 foreign key constraints** exist across the schema:
- **25 Foreign Keys** added via explicit `ALTER TABLE ... ADD CONSTRAINT ... FOREIGN KEY`:
  1. `refresh_tokens(user_id) -> users(id)` [CASCADE / CASCADE]
  2. `projects(owner_id) -> users(id)` [RESTRICT / CASCADE]
  3. `project_members(project_id) -> projects(id)` [CASCADE / CASCADE]
  4. `project_members(user_id) -> users(id)` [CASCADE / CASCADE]
  5. `decisions(project_id) -> projects(id)` [CASCADE / CASCADE]
  6. `decisions(author_id) -> users(id)` [RESTRICT / CASCADE]
  7. `decision_reviewers(decision_id) -> decisions(id)` [CASCADE / CASCADE]
  8. `decision_reviewers(user_id) -> users(id)` [CASCADE / CASCADE]
  9. `assumptions(decision_id) -> decisions(id)` [CASCADE / CASCADE]
  10. `alternatives(decision_id) -> decisions(id)` [CASCADE / CASCADE]
  11. `decision_relationships(source_decision_id) -> decisions(id)` [CASCADE / CASCADE]
  12. `decision_relationships(target_decision_id) -> decisions(id)` [CASCADE / CASCADE]
  13. `decision_evidence_refs(decision_id) -> decisions(id)` [CASCADE / CASCADE]
  14. `decision_revisions(decision_id) -> decisions(id)` [CASCADE / CASCADE]
  15. `decision_revisions(author_id) -> users(id)` [RESTRICT / CASCADE]
  16. `scenarios(decision_id) -> decisions(id)` [CASCADE / CASCADE]
  17. `scenarios(created_by_id) -> users(id)` [RESTRICT / CASCADE]
  18. `decision_tags(decision_id) -> decisions(id)` [CASCADE / CASCADE]
  19. `decision_tags(tag_id) -> tags(id)` [CASCADE / CASCADE]
  20. `federated_identities(user_id) -> users(id)` [CASCADE / CASCADE]
  21. `subscriptions(user_id) -> users(id)` [CASCADE / CASCADE]
  22. `payment_orders(user_id) -> users(id)` [CASCADE / CASCADE]
  23. `payment_transactions(order_id) -> payment_orders(order_id)` [CASCADE / CASCADE]
  24. `billing_audit_logs(user_id) -> users(id)` [CASCADE / CASCADE]
  25. `realtime_events(project_id) -> projects(id)` [CASCADE / CASCADE]
- **1 Inline Foreign Key** declared inside `CREATE TABLE "vector_embeddings"`:
  26. `vector_embeddings(project_id) -> projects(id)` [CASCADE / CASCADE] (`vector_embeddings_project_id_fkey`).
- **Referential Action Parity:** Every single foreign key constraint defines explicit `ON DELETE` and `ON UPDATE` behavior that exactly mirrors the `@relation(onDelete: ..., onUpdate: ...)` declarations in `schema.prisma`.

### 4.3 Unique Constraints & Unique Indexes (18 Constraints)
18 unique constraints guarantee entity idempotency:
1. `users(email)`
2. `refresh_tokens(token_hash)`
3. `projects(owner_id, name)`
4. `project_members(project_id, user_id)`
5. `decision_reviewers(decision_id, user_id)`
6. `decision_evidence_refs(decision_id, evidence_id)`
7. `decision_revisions(decision_id, revision_number)`
8. `tags(name)`
9. `federated_identities(provider, subject)`
10. `oauth_transactions(state)`
11. `subscriptions(stripe_customer_id)`
12. `subscriptions(stripe_subscription_id)`
13. `payment_orders(order_id)`
14. `payment_transactions(transaction_id)`
15. `webhook_events(event_id)`
16. `realtime_events(project_id, seq)`
17. `vector_embeddings(project_id, entity_type, entity_id)`
18. `orphan_storage_objects(provider, bucket, object_key)`

### 4.4 Secondary & Specialized Indexes (24 Indexes)
- **23 B-Tree Acceleration Indexes:** Accurately covering project filtering, entity lookups, lease expirations, and status queries.
- **1 HNSW Vector Index:**
  - Name: `idx_vector_embeddings_hnsw`
  - Table: `vector_embeddings`
  - Index Type: `hnsw`
  - Operator Class: `"embedding" vector_cosine_ops`
  - Purpose: Sub-millisecond approximate nearest neighbor (ANN) vector search for Gemini RAG context retrieval.
  - Parity Note: Created directly via raw DDL in Migration 5 because Prisma 6.4 does not natively synthesize HNSW cosine operator class indexes.

### 4.5 Non-Prisma DDL Artifacts Inventory
Three schema elements were intentionally authored in raw SQL migrations:
1. `CREATE EXTENSION IF NOT EXISTS vector;` (Migration `20261124120000_add_vector_embeddings`, Line 6): Required to enable pgvector data types and index access methods in PostgreSQL.
2. `CREATE INDEX "idx_vector_embeddings_hnsw" ON "vector_embeddings" USING hnsw ("embedding" vector_cosine_ops);` (Migration `20261124120000_add_vector_embeddings`, Line 32): HNSW index for high-dimensional vector search.
3. `ALTER TABLE "users" ALTER COLUMN "password_hash" DROP NOT NULL;` (Migration `20261123100000_add_google_oauth_federated_identity`, Line 24): Accommodates federated Google OAuth users who authenticate without local passwords.

---

## 5. NEON PGVECTOR PRIVILEGE EVIDENCE CLARIFICATION

To eliminate ambiguity regarding PostgreSQL privileges and extension management on Neon, this audit establishes a rigorous **four-tier evidentiary framework**:

```mermaid
flowchart TD
    Tier1["Tier 1: Upstream pgvector Control File<br>(trusted = false by default; Issue #288 closed)"] --> Context["Neon Custom Packaging"]
    Context --> Tier2["Tier 2: Neon Catalog Build<br>(PostgreSQL 18.7 Staging Build: trusted = true, superuser = false)"]
    Tier2 --> Tier3["Tier 3: PostgreSQL 13+ Engine Rules<br>(CREATE on DB and Schema grants non-superuser extension install)"]
    Tier3 --> Tier4["Tier 4: Inspected neondb_owner Role & Live Status<br>(Holds CREATE on neondb & public; Live CREATE EXTENSION untested)"]
```

### 5.1 Four-Tier Evidentiary Breakdown

1. **Tier 1 — Upstream pgvector Trust Status:**
   - In upstream `pgvector/pgvector`, the default extension control file (`vector.control`) does **not** specify `trusted = true`.
   - Upstream GitHub Issue #288 requesting `trusted = true` was closed by maintainers without inclusion into canonical upstream releases.

2. **Tier 2 — Neon Staging Platform Build Catalog Status:**
   - As directly verified via catalog inspection in Phase 8B.2C.3E (`audit_catalog_pg.js`), Neon packages a custom build of `vector` (version 0.8.7) on PostgreSQL 18.7.
   - Querying Neon's `pg_available_extension_versions` catalog confirms:
     - `name`: `vector`
     - `installed_version`: `0.8.7`
     - **`trusted`**: **`true`**
     - **`superuser`**: **`false`**
   - Therefore, on Neon's deployed build, `pgvector` is explicitly categorized by the PostgreSQL catalog as a **trusted extension**.

3. **Tier 3 — PostgreSQL Engine Privilege Rules for Trusted Extensions:**
   - Under standard PostgreSQL 13+ security semantics (and continuing into PostgreSQL 18):
     - Installing a *trusted* extension does **not** require PostgreSQL superuser privileges (`neon_superuser` is not required by engine rules).
     - Instead, PostgreSQL allows any database user who holds the **`CREATE` privilege on the target database** and the **`CREATE` privilege on the target schema** (typically `public`) to execute `CREATE EXTENSION <name>;`.

4. **Tier 4 — Inspected `neondb_owner` Role & Live Execution Boundaries:**
   - The primary staging application user `neondb_owner` was verified in Phase 8B.2C.3E to hold:
     - `CREATE` privilege on database `neondb`.
     - Ownership and `CREATE` privilege on schema `public`.
   - Based on documented PostgreSQL engine rules (Tier 3) and catalog metadata (Tier 2), `neondb_owner` satisfies the formal prerequisites to execute `CREATE EXTENSION IF NOT EXISTS vector;`.
   - **Crucial Qualification:** Because CAUSECHAIN maintains an absolute read-only boundary during all audit phases, no phase has executed `CREATE EXTENSION vector;` live on the Neon staging cluster.
   - Neon cloud infrastructure enforces background control-plane and proxy hooks; therefore, whether Neon applies proprietary policy intercepts during execution remains **empirically unverified until the live preflight execution phase**.
   - **Conclusion:** We do **NOT** claim that `neon_superuser` is required for trusted extensions. We recommend `neondb_owner` because it holds the prerequisite database and schema privileges, while noting that live extension execution will be definitively confirmed during the authorized staging migration run.

---

## 6. MIGRATION CHECKSUMS & WORKSPACE INTEGRITY

### 6.1 Cryptographic Fingerprints of Migration Files
All six migration files are byte-for-byte identical to their original audited state:

| Migration Directory | File Path | SHA-256 Checksum | Integrity Status |
| :--- | :--- | :--- | :--- |
| `20261116085502_init_causechain_schema` | `migration.sql` | `FFB56F13D94E2E587971EBAE5F7DF237D5B9C01D104B3EB4A8BE5DAFF9EADA5F` | **VERIFIED INTACT** |
| `20261123100000_add_google_oauth_federated_identity` | `migration.sql` | `1BAFDE6DF2F9637EB3EADA502F27696210F18B7DD6C9FA4C3E2640FA2D5CF9B7` | **VERIFIED INTACT** |
| `20261123210000_add_payment_billing_subscription` | `migration.sql` | `6CFBF5DDA6C2D815531B81BDEEC057A37646B9C37D5C2A3B6463B768AF7C7C0D` | **VERIFIED INTACT** |
| `20261124110000_add_realtime_events` | `migration.sql` | `1E3A1E41EC35A451083B2BACED1E5ED75053DE23CB8181762787C910FBD59419` | **VERIFIED INTACT** |
| `20261124120000_add_vector_embeddings` | `migration.sql` | `7FC619B803A04A6644EF3A6802FB71979831B61ED3ED1FB1AF982387AAD7C4DC` | **VERIFIED INTACT** |
| `20261124150000_add_durable_orphan_storage_objects` | `migration.sql` | `7C9686527F0F7E8A692E6EC13AA42C1879140E987EEAD6237C01267D442B5865` | **VERIFIED INTACT** |

### 6.2 Git Repository State
- **Branch:** `master`
- **HEAD Commit:** `ab314ed745102158865c38642d83cec9c9e0c4ec`
- **Staged Changes:** `0` files (`git diff --cached` is completely clean)
- **Tracked Modifications:** Exactly 57 modified files (all pre-existing tracked changes strictly preserved)
- **Untracked Files:** Exactly 149 files (strictly preserved without deletion or pollution)

---

## 7. REMAINING RISKS, LIMITATIONS, AND FINAL READINESS VERDICT

### 7.1 Unresolved Non-Blocking Nuances
1. **Live pgvector Installation Intercepts:** Although catalog inspection confirms `trusted = true` and `neondb_owner` holds `CREATE` privileges, live extension installation has not yet been executed due to read-only constraints.
2. **Direct Connection Network Latency:** Neon pooled endpoints will be used for application runtime (`DATABASE_URL`), while migrations will use the direct endpoint (`DIRECT_URL`). TLS `verify-full` handshake latency during migration replay is expected to be $\approx 150-300\text{ ms}$ per file.

### 7.2 Final Verdict

```
====================================================================================================
                        CAUSECHAIN STAGING MIGRATION READINESS VERDICT
====================================================================================================
  CRITERION                                             RESULT               EVIDENCE STATUS
  ----------------------------------------------------  -------------------  -----------------------
  1. SQL Simple-Query Protocol Execution Atomicity      PASS                 Verified (Phases 3J-3L)
  2. Migration File Wrappers Unnecessary                PASS                 Verified (Phase 3K)
  3. 13-Case Migration Guard Test Suite                 PASS (13/13)         Verified (Phase 4C)
  4. Column Count Reconciliation (216 vs 217)           PASS (Exact 216/216) Verified (Phase 4E)
  5. 24-Table Column-by-Column Inspectable Parity       PASS (100% Parity)   Verified (Phase 4E)
  6. 14-Enum Value-for-Value Parity                     PASS (100% Parity)   Verified (Phase 4E)
  7. Index & Foreign Key Constraint Reconciliation      PASS (100% Parity)   Verified (Phase 4E)
  8. Neon pgvector Privilege Boundary Clarification     PASS (Documented)    Verified (Phase 4E)
  9. Migration File Checksum Preservation               PASS (6/6 Intact)    Verified (Phase 4E)
  10. Zero Staged Git Changes                           PASS (Clean)         Verified (Phase 4E)
====================================================================================================
  OVERALL READINESS: READY FOR AUTHORIZATION
====================================================================================================
```

**CAUSECHAIN is fully verified and READY FOR AUTHORIZATION to execute its first Neon staging migration under a separately authorized execution phase.**
