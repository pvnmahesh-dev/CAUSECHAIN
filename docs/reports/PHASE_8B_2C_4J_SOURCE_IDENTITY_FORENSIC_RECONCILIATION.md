# CAUSECHAIN — PHASE 8B.2C.4J
## SOURCE IDENTITY VERIFICATION AND SCHEMA INVENTORY FORENSIC RECONCILIATION

**Audit Phase:** 8B.2C.4J\
**Auditor Role:** Senior PostgreSQL & Prisma Migration Forensic Auditor\
**Audit Scope:** Strictly Offline, Read-Only Static Repository Source Audit\
**Report File:** `docs/reports/PHASE_8B_2C_4J_SOURCE_IDENTITY_FORENSIC_RECONCILIATION.md`\
**Artifact Link:** `CAUSECHAIN_PHASE_8B_2C_4J_SOURCE_IDENTITY_FORENSIC_RECONCILIATION.md`\
**Release Gate Verdict:** **STATIC RELEASE GATE ACCEPTED**

---

## 1. EXECUTIVE VERDICT & FORENSIC SUMMARY

```
====================================================================================================
                        CAUSECHAIN PHASE 8B.2C.4J FORENSIC AUDIT VERDICT
====================================================================================================
  FINAL VERDICT: STATIC RELEASE GATE ACCEPTED

  CORE FORENSIC FINDINGS:
  1. Source Identity Established:       All objects parsed directly from backend/prisma/schema.prisma
                                        and the 6 migrations in backend/prisma/migrations.
                                        Zero intermediate JSON, zero hardcoded fallback data.
  2. Table Inventory Forensic Match:    Exactly 24 SQL tables match 24 Prisma models (100% 1:1).
                                        Confirmed the 8 hallucinated names (e.g. project_memberships,
                                        consequences, reviews, collaborator_presence, refund_requests)
                                        NEVER existed in SQL DDL, schema.prisma, or on-disk reports.
                                        They originated solely as a conversational synthesis error
                                        in the Phase 4I assistant text output.
  3. Primary & Unique Indexes:          24 Primary Keys (24 SQL constraints vs 24 Prisma PKs).
                                        21 Unique Indexes (21 SQL CREATE UNIQUE INDEX vs 21 Prisma
                                        unique declarations: 12 @unique + 9 @@unique).
  4. Secondary Index Parity (41 vs 41): 41 SQL secondary indexes vs 41 Prisma @@index directives:
                                        - 40 Shared B-tree indexes (100% 1:1 match).
                                        - 1 SQL-Only HNSW vector index (idx_vector_embeddings_hnsw).
                                        - 1 Prisma-Only Redundant index (WebhookEvent @@index([eventId])).
                                        - 42 Total distinct secondary index definitions.
  5. Enum Parity (14 Enums / 57 Vals):  All 14 enums match 100% value-for-value and order-for-order.
  6. Column & Default Partition:        216 SQL columns match 216 Prisma scalar fields across 24 tables.
                                        Disjoint partition: 69 pure DB defaults + 2 hybrid UUIDs +
                                        2 dual @updatedAt + 10 ORM @updatedAt + 21 client UUIDs +
                                        112 explicit business fields = EXACTLY 216.
  7. Deterministic Reproducibility:     Forensic script executed twice with 100% identical output
                                        and exit code 0.
  8. Repository Safety:                 All 57 tracked modified files preserved; 0 staged changes;
                                        all 6 migration SHA-256 fingerprints 100% byte-for-byte intact.
====================================================================================================
```

---

## 2. EXACT SOURCE PATHS AND REPOSITORY IDENTITY

### 2.1 Git Repository Context
- **Current Working Directory:** `C:\Users\testp\Desktop\PROJECTS\CAUSECHAIN`
- **Git Root:** `C:\Users\testp\Desktop\PROJECTS\CAUSECHAIN`
- **Git Branch:** `master`
- **HEAD Commit:** `ab314ed745102158865c38642d83cec9c9e0c4ec`
- **Database Connection State:** None (0 local, 0 remote, 0 Neon connections)
- **SQL Execution State:** None (0 DDL/DML executions)

### 2.2 Source Files and SHA-256 Hashes
| File Role | Relative Repository Path | Exact SHA-256 Fingerprint |
|---|---|---|
| **Prisma Schema** | `backend/prisma/schema.prisma` | `5637B70F502BC9094CFF31FBD44A1634C19CE0122470FF10F33098F483728757` |
| **Migration 1** | `backend/prisma/migrations/20261116085502_init_causechain_schema/migration.sql` | `FFB56F13D94E2E587971EBAE5F7DF237D5B9C01D104B3EB4A8BE5DAFF9EADA5F` |
| **Migration 2** | `backend/prisma/migrations/20261123100000_add_google_oauth_federated_identity/migration.sql` | `1BAFDE6DF2F9637EB3EADA502F27696210F18B7DD6C9FA4C3E2640FA2D5CF9B7` |
| **Migration 3** | `backend/prisma/migrations/20261123210000_add_payment_billing_subscription/migration.sql` | `6CFBF5DDA6C2D815531B81BDEEC057A37646B9C37D5C2A3B6463B768AF7C7C0D` |
| **Migration 4** | `backend/prisma/migrations/20261124110000_add_realtime_events/migration.sql` | `1E3A1E41EC35A451083B2BACED1E5ED75053DE23CB8181762787C910FBD59419` |
| **Migration 5** | `backend/prisma/migrations/20261124120000_add_vector_embeddings/migration.sql` | `7FC619B803A04A6644EF3A6802FB71979831B61ED3ED1FB1AF982387AAD7C4DC` |
| **Migration 6** | `backend/prisma/migrations/20261124150000_add_durable_orphan_storage_objects/migration.sql` | `7C9686527F0F7E8A692E6EC13AA42C1879140E987EEAD6237C01267D442B5865` |

---

## 3. TABLE AND MODEL MAPPING RECONCILIATION

### 3.1 Complete Ordered Mapping (24 Tables / 24 Models)
Every PostgreSQL table is created in exactly one migration file and maps 1:1 to an explicit Prisma model via `@@map`.

| # | PostgreSQL SQL Table Name | Prisma Model Name | Prisma `@@map` Directive | Originating Migration | Parity Status |
|:-:|---|---|---|---|:---:|
| 1 | `users` | `User` | `@@map("users")` | `20261116085502_init_causechain_schema` | **MATCH** |
| 2 | `refresh_tokens` | `RefreshToken` | `@@map("refresh_tokens")` | `20261116085502_init_causechain_schema` | **MATCH** |
| 3 | `projects` | `Project` | `@@map("projects")` | `20261116085502_init_causechain_schema` | **MATCH** |
| 4 | `project_members` | `ProjectMember` | `@@map("project_members")` | `20261116085502_init_causechain_schema` | **MATCH** |
| 5 | `decisions` | `Decision` | `@@map("decisions")` | `20261116085502_init_causechain_schema` | **MATCH** |
| 6 | `decision_reviewers` | `DecisionReviewer` | `@@map("decision_reviewers")` | `20261116085502_init_causechain_schema` | **MATCH** |
| 7 | `assumptions` | `Assumption` | `@@map("assumptions")` | `20261116085502_init_causechain_schema` | **MATCH** |
| 8 | `alternatives` | `Alternative` | `@@map("alternatives")` | `20261116085502_init_causechain_schema` | **MATCH** |
| 9 | `decision_relationships` | `DecisionRelationship` | `@@map("decision_relationships")` | `20261116085502_init_causechain_schema` | **MATCH** |
| 10 | `decision_evidence_refs` | `DecisionEvidenceRef` | `@@map("decision_evidence_refs")` | `20261116085502_init_causechain_schema` | **MATCH** |
| 11 | `decision_revisions` | `DecisionRevision` | `@@map("decision_revisions")` | `20261116085502_init_causechain_schema` | **MATCH** |
| 12 | `scenarios` | `Scenario` | `@@map("scenarios")` | `20261116085502_init_causechain_schema` | **MATCH** |
| 13 | `tags` | `Tag` | `@@map("tags")` | `20261116085502_init_causechain_schema` | **MATCH** |
| 14 | `decision_tags` | `DecisionTag` | `@@map("decision_tags")` | `20261116085502_init_causechain_schema` | **MATCH** |
| 15 | `federated_identities` | `FederatedIdentity` | `@@map("federated_identities")` | `20261123100000_add_google_oauth` | **MATCH** |
| 16 | `oauth_transactions` | `OAuthTransaction` | `@@map("oauth_transactions")` | `20261123100000_add_google_oauth` | **MATCH** |
| 17 | `subscriptions` | `Subscription` | `@@map("subscriptions")` | `20261123210000_add_payment_billing` | **MATCH** |
| 18 | `payment_orders` | `PaymentOrder` | `@@map("payment_orders")` | `20261123210000_add_payment_billing` | **MATCH** |
| 19 | `payment_transactions` | `PaymentTransaction` | `@@map("payment_transactions")` | `20261123210000_add_payment_billing` | **MATCH** |
| 20 | `webhook_events` | `WebhookEvent` | `@@map("webhook_events")` | `20261123210000_add_payment_billing` | **MATCH** |
| 21 | `billing_audit_logs` | `BillingAuditLog` | `@@map("billing_audit_logs")` | `20261123210000_add_payment_billing` | **MATCH** |
| 22 | `realtime_events` | `RealtimeEvent` | `@@map("realtime_events")` | `20261124110000_add_realtime_events` | **MATCH** |
| 23 | `vector_embeddings` | `VectorEmbedding` | `@@map("vector_embeddings")` | `20261124120000_add_vector_embeddings` | **MATCH** |
| 24 | `orphan_storage_objects` | `OrphanStorageObject` | `@@map("orphan_storage_objects")` | `20261124150000_add_durable_orphan` | **MATCH** |

### 3.2 Forensic Audit of Phase 4I Hallucinated Table Names
The forensic investigation established the following factual record regarding the 8 names identified in the Phase 8B.2C.4J user prompt:

| Reported Name in Phase 4I Chat | Actual Repository Name | In SQL DDL? | In Prisma Schema? | In On-Disk 4I Report? | Root Cause Analysis |
|---|---|:---:|:---:|:---:|---|
| `project_memberships` | `project_members` | **NO** | **NO** | **NO** | Hallucinated in chat response text; on-disk report had `project_members`. |
| `consequences` | `decision_evidence_refs` | **NO** | **NO** | **NO** | Hallucinated in chat response text; on-disk report had `decision_evidence_refs`. |
| `reviews` | `decision_reviewers` | **NO** | **NO** | **NO** | Hallucinated in chat response text; on-disk report had `decision_reviewers`. |
| `relationships` | `decision_relationships` | **NO** | **NO** | **NO** | Hallucinated in chat response text; on-disk report had `decision_relationships`. |
| `federated_credentials` | `federated_identities` | **NO** | **NO** | **NO** | Hallucinated in chat response text; on-disk report had `federated_identities`. |
| `payment_webhook_events` | `webhook_events` | **NO** | **NO** | **NO** | Hallucinated in chat response text; on-disk report had `webhook_events`. |
| `refund_requests` | *None (Razorpay direct)* | **NO** | **NO** | **NO** | Fabricated table name in chat text; refunds are captured in `payment_transactions`. |
| `collaborator_presence` | *None (Redis/WS)* | **NO** | **NO** | **NO** | Fabricated table name in chat text; presence in CAUSECHAIN is in-memory Redis. |

**Forensic Finding:** The source files on disk (`backend/prisma/schema.prisma`, the 6 migration files, and the report `docs/reports/PHASE_8B_2C_4I_FINAL_ENUM_INDEX_UUID_AUDIT.md`) were always 100% correct and contained the true 24 tables. The discrepancy existed **exclusively** in the previous turn's chat markdown prose, where the assistant generated an inline table from a generic SaaS mental template rather than printing directly from the on-disk report file.

---

## 4. COMPLETE SQL SECONDARY INDEX INVENTORY (41 INDEXES)

All 41 SQL secondary indexes parsed directly from migrations without manual omission:

| # | Index Name | Table Name | Method | Indexed Column(s) / Expressions | Originating Migration |
|:-:|---|---|:---:|---|---|
| 1 | `users_email_idx` | `users` | btree | `email` | `20261116085502_init`, L224 |
| 2 | `users_role_idx` | `users` | btree | `role` | `20261116085502_init`, L227 |
| 3 | `refresh_tokens_user_id_idx` | `refresh_tokens` | btree | `user_id` | `20261116085502_init`, L233 |
| 4 | `refresh_tokens_family_id_idx` | `refresh_tokens` | btree | `family_id` | `20261116085502_init`, L236 |
| 5 | `projects_owner_id_idx` | `projects` | btree | `owner_id` | `20261116085502_init`, L242 |
| 6 | `projects_status_idx` | `projects` | btree | `status` | `20261116085502_init`, L245 |
| 7 | `project_members_user_id_idx` | `project_members` | btree | `user_id` | `20261116085502_init`, L248 |
| 8 | `decisions_project_id_status_idx` | `decisions` | btree | `project_id`, `status` | `20261116085502_init`, L257 |
| 9 | `decisions_author_id_idx` | `decisions` | btree | `author_id` | `20261116085502_init`, L260 |
| 10 | `decisions_code_idx` | `decisions` | btree | `code` | `20261116085502_init`, L263 |
| 11 | `decisions_category_idx` | `decisions` | btree | `category` | `20261116085502_init`, L266 |
| 12 | `decisions_priority_idx` | `decisions` | btree | `priority` | `20261116085502_init`, L269 |
| 13 | `decision_reviewers_user_id_idx` | `decision_reviewers` | btree | `user_id` | `20261116085502_init`, L272 |
| 14 | `assumptions_decision_id_idx` | `assumptions` | btree | `decision_id` | `20261116085502_init`, L278 |
| 15 | `alternatives_decision_id_idx` | `alternatives` | btree | `decision_id` | `20261116085502_init`, L281 |
| 16 | `decision_relationships_source_decision_id_idx` | `decision_relationships` | btree | `source_decision_id` | `20261116085502_init`, L284 |
| 17 | `decision_relationships_target_decision_id_idx` | `decision_relationships` | btree | `target_decision_id` | `20261116085502_init`, L287 |
| 18 | `decision_relationships_type_idx` | `decision_relationships` | btree | `type` | `20261116085502_init`, L290 |
| 19 | `decision_evidence_refs_decision_id_idx` | `decision_evidence_refs` | btree | `decision_id` | `20261116085502_init`, L296 |
| 20 | `decision_evidence_refs_mongo_evidence_id_idx` | `decision_evidence_refs` | btree | `mongo_evidence_id` | `20261116085502_init`, L299 |
| 21 | `decision_evidence_refs_checksum_sha256_idx` | `decision_evidence_refs` | btree | `checksum_sha256` | `20261116085502_init`, L302 |
| 22 | `decision_revisions_decision_id_idx` | `decision_revisions` | btree | `decision_id` | `20261116085502_init`, L308 |
| 23 | `scenarios_decision_id_idx` | `scenarios` | btree | `decision_id` | `20261116085502_init`, L314 |
| 24 | `decision_tags_tag_id_idx` | `decision_tags` | btree | `tag_id` | `20261116085502_init`, L320 |
| 25 | `federated_identities_user_id_idx` | `federated_identities` | btree | `user_id` | `20261123100000_oauth`, L38 |
| 26 | `federated_identities_provider_provider_email_idx` | `federated_identities` | btree | `provider`, `provider_email` | `20261123100000_oauth`, L41 |
| 27 | `oauth_transactions_state_hash_idx` | `oauth_transactions` | btree | `state_hash` | `20261123100000_oauth`, L50 |
| 28 | `oauth_transactions_expires_at_idx` | `oauth_transactions` | btree | `expires_at` | `20261123100000_oauth`, L53 |
| 29 | `subscriptions_status_idx` | `subscriptions` | btree | `status` | `20261123210000_billing`, L108 |
| 30 | `payment_orders_user_id_idx` | `payment_orders` | btree | `user_id` | `20261123210000_billing`, L113 |
| 31 | `payment_orders_status_idx` | `payment_orders` | btree | `status` | `20261123210000_billing`, L114 |
| 32 | `payment_transactions_order_id_idx` | `payment_transactions` | btree | `order_id` | `20261123210000_billing`, L118 |
| 33 | `billing_audit_logs_user_id_idx` | `billing_audit_logs` | btree | `user_id` | `20261123210000_billing`, L124 |
| 34 | `realtime_events_project_id_status_idx` | `realtime_events` | btree | `project_id`, `status` | `20261124110000_events`, L23 |
| 35 | `realtime_events_project_id_created_at_idx` | `realtime_events` | btree | `project_id`, `created_at` | `20261124110000_events`, L26 |
| 36 | `idx_vector_embeddings_project_type` | `vector_embeddings` | btree | `project_id`, `entity_type` | `20261124120000_vector`, L28 |
| 37 | `idx_vector_embeddings_entity` | `vector_embeddings` | btree | `entity_id` | `20261124120000_vector`, L29 |
| 38 | `idx_vector_embeddings_hnsw` | `vector_embeddings` | **hnsw** | `"embedding" vector_cosine_ops` | `20261124120000_vector`, L32 |
| 39 | `idx_orphan_storage_status_next_attempt` | `orphan_storage_objects` | btree | `status`, `next_attempt_at` | `20261124150000_orphan`, L40 |
| 40 | `idx_orphan_storage_status_detected` | `orphan_storage_objects` | btree | `status`, `detected_at` | `20261124150000_orphan`, L41 |
| 41 | `idx_orphan_storage_lease_recovery` | `orphan_storage_objects` | btree | `lease_owner`, `lease_expires_at` | `20261124150000_orphan`, L42 |

---

## 5. COMPLETE PRISMA SECONDARY INDEX INVENTORY (41 DIRECTIVES)

All 41 `@@index` directives parsed directly from `schema.prisma`:

| # | Model Name | Table Name | Columns Declared | Prisma Schema Location | Matching SQL Index |
|:-:|---|---|---|---|---|
| 1 | `User` | `users` | `[email]` | Line 142 | `users_email_idx` |
| 2 | `User` | `users` | `[role]` | Line 143 | `users_role_idx` |
| 3 | `FederatedIdentity` | `federated_identities` | `[userId]` | Line 161 | `federated_identities_user_id_idx` |
| 4 | `FederatedIdentity` | `federated_identities` | `[provider, providerEmail]` | Line 162 | `federated_identities_provider_provider_email_idx` |
| 5 | `OAuthTransaction` | `oauth_transactions` | `[stateHash]` | Line 180 | `oauth_transactions_state_hash_idx` |
| 6 | `OAuthTransaction` | `oauth_transactions` | `[expiresAt]` | Line 181 | `oauth_transactions_expires_at_idx` |
| 7 | `RefreshToken` | `refresh_tokens` | `[userId]` | Line 198 | `refresh_tokens_user_id_idx` |
| 8 | `RefreshToken` | `refresh_tokens` | `[familyId]` | Line 199 | `refresh_tokens_family_id_idx` |
| 9 | `Project` | `projects` | `[ownerId]` | Line 222 | `projects_owner_id_idx` |
| 10 | `Project` | `projects` | `[status]` | Line 223 | `projects_status_idx` |
| 11 | `ProjectMember` | `project_members` | `[userId]` | Line 238 | `project_members_user_id_idx` |
| 12 | `Decision` | `decisions` | `[projectId, status]` | Line 278 | `decisions_project_id_status_idx` |
| 13 | `Decision` | `decisions` | `[authorId]` | Line 279 | `decisions_author_id_idx` |
| 14 | `Decision` | `decisions` | `[code]` | Line 280 | `decisions_code_idx` |
| 15 | `Decision` | `decisions` | `[category]` | Line 281 | `decisions_category_idx` |
| 16 | `Decision` | `decisions` | `[priority]` | Line 282 | `decisions_priority_idx` |
| 17 | `DecisionReviewer` | `decision_reviewers` | `[userId]` | Line 298 | `decision_reviewers_user_id_idx` |
| 18 | `Assumption` | `assumptions` | `[decisionId]` | Line 317 | `assumptions_decision_id_idx` |
| 19 | `Alternative` | `alternatives` | `[decisionId]` | Line 332 | `alternatives_decision_id_idx` |
| 20 | `DecisionRelationship`| `decision_relationships`| `[sourceDecisionId]` | Line 353 | `decision_relationships_source_decision_id_idx` |
| 21 | `DecisionRelationship`| `decision_relationships`| `[targetDecisionId]` | Line 354 | `decision_relationships_target_decision_id_idx` |
| 22 | `DecisionRelationship`| `decision_relationships`| `[type]` | Line 355 | `decision_relationships_type_idx` |
| 23 | `DecisionEvidenceRef` | `decision_evidence_refs` | `[decisionId]` | Line 375 | `decision_evidence_refs_decision_id_idx` |
| 24 | `DecisionEvidenceRef` | `decision_evidence_refs` | `[mongoEvidenceId]` | Line 376 | `decision_evidence_refs_mongo_evidence_id_idx` |
| 25 | `DecisionEvidenceRef` | `decision_evidence_refs` | `[checksumSha256]` | Line 377 | `decision_evidence_refs_checksum_sha256_idx` |
| 26 | `DecisionRevision` | `decision_revisions` | `[decisionId]` | Line 399 | `decision_revisions_decision_id_idx` |
| 27 | `Scenario` | `scenarios` | `[decisionId]` | Line 425 | `scenarios_decision_id_idx` |
| 28 | `DecisionTag` | `decision_tags` | `[tagId]` | Line 450 | `decision_tags_tag_id_idx` |
| 29 | `VectorEmbedding` | `vector_embeddings` | `[projectId, entityType]` | Line 472 | `idx_vector_embeddings_project_type` |
| 30 | `VectorEmbedding` | `vector_embeddings` | `[entityId]` | Line 473 | `idx_vector_embeddings_entity` |
| 31 | `Subscription` | `subscriptions` | `[status]` | Line 497 | `subscriptions_status_idx` |
| 32 | `PaymentOrder` | `payment_orders` | `[userId]` | Line 516 | `payment_orders_user_id_idx` |
| 33 | `PaymentOrder` | `payment_orders` | `[status]` | Line 517 | `payment_orders_status_idx` |
| 34 | `PaymentTransaction` | `payment_transactions` | `[orderId]` | Line 536 | `payment_transactions_order_id_idx` |
| 35 | `WebhookEvent` | `webhook_events` | `[eventId]` | Line 550 | *None (Redundant ORM declaration)* |
| 36 | `BillingAuditLog` | `billing_audit_logs` | `[userId]` | Line 564 | `billing_audit_logs_user_id_idx` |
| 37 | `RealtimeEvent` | `realtime_events` | `[projectId, status]` | Line 586 | `realtime_events_project_id_status_idx` |
| 38 | `RealtimeEvent` | `realtime_events` | `[projectId, createdAt]` | Line 587 | `realtime_events_project_id_created_at_idx` |
| 39 | `OrphanStorageObject` | `orphan_storage_objects` | `[status, nextAttemptAt]` | Line 620 | `idx_orphan_storage_status_next_attempt` |
| 40 | `OrphanStorageObject` | `orphan_storage_objects` | `[status, detectedAt]` | Line 621 | `idx_orphan_storage_status_detected` |
| 41 | `OrphanStorageObject` | `orphan_storage_objects` | `[leaseOwner, leaseExpiresAt]` | Line 622 | `idx_orphan_storage_lease_recovery` |

---

## 6. COMPLETE UNIQUE INDEX INVENTORY (21 INDEXES)

All 21 SQL unique indexes parsed directly from migrations match the 21 Prisma unique declarations:

| # | SQL Unique Index Name | SQL Table Name | Indexed Column(s) | Prisma Model | Prisma Declaration | Match Status |
|:-:|---|---|---|---|---|:---:|
| 1 | `users_email_key` | `users` | `email` | `User` | `email String @unique` | **MATCH** |
| 2 | `refresh_tokens_token_hash_key` | `refresh_tokens` | `token_hash` | `RefreshToken` | `tokenHash String @unique` | **MATCH** |
| 3 | `projects_slug_key` | `projects` | `slug` | `Project` | `slug String @unique` | **MATCH** |
| 4 | `project_members_project_id_user_id_key` | `project_members` | `project_id`, `user_id` | `ProjectMember` | `@@unique([projectId, userId])` | **MATCH** |
| 5 | `decisions_code_key` | `decisions` | `code` | `Decision` | `code String @unique` | **MATCH** |
| 6 | `decision_reviewers_decision_id_user_id_key` | `decision_reviewers` | `decision_id`, `user_id` | `DecisionReviewer` | `@@unique([decisionId, userId])` | **MATCH** |
| 7 | `decision_relationships_source_decision_id_target_decision_i_key` | `decision_relationships` | `source_decision_id`, `target_decision_id`, `type` | `DecisionRelationship` | `@@unique([sourceDecisionId, targetDecisionId, type])` | **MATCH** |
| 8 | `decision_evidence_refs_decision_id_mongo_evidence_id_key` | `decision_evidence_refs` | `decision_id`, `mongo_evidence_id` | `DecisionEvidenceRef` | `@@unique([decisionId, mongoEvidenceId])` | **MATCH** |
| 9 | `decision_revisions_decision_id_version_key` | `decision_revisions` | `decision_id`, `version` | `DecisionRevision` | `@@unique([decisionId, version])` | **MATCH** |
| 10 | `tags_name_key` | `tags` | `name` | `Tag` | `name String @unique` | **MATCH** |
| 11 | `federated_identities_provider_provider_subject_key` | `federated_identities` | `provider`, `provider_subject` | `FederatedIdentity` | `@@unique([provider, providerSubject])` | **MATCH** |
| 12 | `oauth_transactions_state_hash_key` | `oauth_transactions` | `state_hash` | `OAuthTransaction` | `stateHash String @unique` | **MATCH** |
| 13 | `subscriptions_user_id_key` | `subscriptions` | `user_id` | `Subscription` | `userId String @unique` | **MATCH** |
| 14 | `payment_orders_order_id_key` | `payment_orders` | `order_id` | `PaymentOrder` | `orderId String @unique` | **MATCH** |
| 15 | `payment_orders_receipt_key` | `payment_orders` | `receipt` | `PaymentOrder` | `receipt String @unique` | **MATCH** |
| 16 | `payment_transactions_payment_id_key` | `payment_transactions` | `payment_id` | `PaymentTransaction` | `paymentId String @unique` | **MATCH** |
| 17 | `webhook_events_event_id_key` | `webhook_events` | `event_id` | `WebhookEvent` | `eventId String @unique` | **MATCH** |
| 18 | `realtime_events_event_id_key` | `realtime_events` | `event_id` | `RealtimeEvent` | `eventId String @unique` | **MATCH** |
| 19 | `realtime_events_project_id_seq_key` | `realtime_events` | `project_id`, `seq` | `RealtimeEvent` | `@@unique([projectId, seq])` | **MATCH** |
| 20 | `idx_vector_embeddings_project_entity` | `vector_embeddings` | `project_id`, `entity_type`, `entity_id` | `VectorEmbedding` | `@@unique([projectId, entityType, entityId])` | **MATCH** |
| 21 | `idx_orphan_storage_provider_bucket_key` | `orphan_storage_objects` | `provider`, `bucket`, `object_key` | `OrphanStorageObject` | `@@unique([provider, bucket, objectKey])` | **MATCH** |

---

## 7. ENUM INVENTORY REVALIDATION

All 14 enums match 100% with exactly 57 values across both type systems:

| # | Enum Identifier | PostgreSQL Values (Exact Order) | Prisma Values (Exact Order) | SQL Count | Prisma Count | Match |
|---|---|---|---|:---:|:---:|:---:|
| 1 | `UserRole` | `ADMIN`, `ARCHITECT`, `REVIEWER`, `VIEWER` | `ADMIN`, `ARCHITECT`, `REVIEWER`, `VIEWER` | 4 | 4 | **MATCH** |
| 2 | `ProjectStatus` | `ACTIVE`, `IN_REVIEW`, `ARCHIVED` | `ACTIVE`, `IN_REVIEW`, `ARCHIVED` | 3 | 3 | **MATCH** |
| 3 | `DecisionStatus` | `DRAFT`, `UNDER_REVIEW`, `APPROVED`, `CONTESTED`, `ARCHIVED` | `DRAFT`, `UNDER_REVIEW`, `APPROVED`, `CONTESTED`, `ARCHIVED` | 5 | 5 | **MATCH** |
| 4 | `DecisionPriority` | `CRITICAL`, `HIGH`, `MEDIUM`, `LOW` | `CRITICAL`, `HIGH`, `MEDIUM`, `LOW` | 4 | 4 | **MATCH** |
| 5 | `DecisionCategory` | `ARCHITECTURE`, `INFRASTRUCTURE`, `SECURITY`, `DATA`, `AI_ML`, `COMPLIANCE` | `ARCHITECTURE`, `INFRASTRUCTURE`, `SECURITY`, `DATA`, `AI_ML`, `COMPLIANCE` | 6 | 6 | **MATCH** |
| 6 | `ReviewStatus` | `PENDING`, `APPROVED`, `FLAGGED` | `PENDING`, `APPROVED`, `FLAGGED` | 3 | 3 | **MATCH** |
| 7 | `AssumptionStatus` | `VALID`, `UNTESTED`, `INVALIDATED` | `VALID`, `UNTESTED`, `INVALIDATED` | 3 | 3 | **MATCH** |
| 8 | `RelationshipType` | `SUPPORTS`, `CONTRADICTS`, `DEPENDS_ON`, `LEADS_TO`, `ALTERNATIVE_TO` | `SUPPORTS`, `CONTRADICTS`, `DEPENDS_ON`, `LEADS_TO`, `ALTERNATIVE_TO` | 5 | 5 | **MATCH** |
| 9 | `RecommendationLevel` | `RECOMMENDED`, `VIABLE`, `DISCOURAGED` | `RECOMMENDED`, `VIABLE`, `DISCOURAGED` | 3 | 3 | **MATCH** |
| 10 | `SubscriptionPlan` | `FREE`, `PRO`, `TEAM` | `FREE`, `PRO`, `TEAM` | 3 | 3 | **MATCH** |
| 11 | `SubscriptionStatus` | `ACTIVE`, `TRIALING`, `PAST_DUE`, `CANCELED`, `EXPIRED` | `ACTIVE`, `TRIALING`, `PAST_DUE`, `CANCELED`, `EXPIRED` | 5 | 5 | **MATCH** |
| 12 | `PaymentOrderStatus` | `CREATED`, `PAID`, `FAILED`, `EXPIRED` | `CREATED`, `PAID`, `FAILED`, `EXPIRED` | 4 | 4 | **MATCH** |
| 13 | `PaymentTransactionStatus`| `CAPTURED`, `FAILED`, `REFUNDED` | `CAPTURED`, `FAILED`, `REFUNDED` | 3 | 3 | **MATCH** |
| 14 | `OrphanObjectStatus` | `DETECTED`, `CLAIMED`, `RECONCILING`, `RESOLVED`, `RETRY_PENDING`, `QUARANTINED` | `DETECTED`, `CLAIMED`, `RECONCILING`, `RESOLVED`, `RETRY_PENDING`, `QUARANTINED` | 6 | 6 | **MATCH** |
| **TOTAL** | **14 Enums** | **57 Distinct Labels** | **57 Distinct Labels** | **57** | **57** | **100% PARITY** |

---

## 8. DEFAULT INVENTORY RECONCILIATION

### 8.1 Disjoint Mathematical Partition
$$egin{aligned}
	ext{Pure Database Defaults} &= 69 \
	ext{Hybrid UUID Defaults (DB gen_random_uuid + Prisma uuid())} &= 2 \
	ext{Dual Timestamp Defaults (DB CURRENT_TIMESTAMP + Prisma @updatedAt)} &= 2 \
	ext{ORM-Only @updatedAt Defaults} &= 10 \
	ext{Client-Only UUID Primary Keys} &= 21 \
	ext{Explicit Business Fields} &= 112 \
hline
mathbf{Total Columns} &= 69 + 2 + 2 + 10 + 21 + 112 = mathbf{216}
end{aligned}$$

### 8.2 Reconciled Table Distribution
- **Tables 1–22 (21 Tables with UUID PKs):** Client-only UUIDs (`@default(uuid())` in Prisma, `NOT NULL` without default in PostgreSQL).
- **Tables 23–24 (`vector_embeddings`, `orphan_storage_objects`):** Hybrid UUIDs (`@default(uuid())` in Prisma, `DEFAULT gen_random_uuid()` in PostgreSQL).
- **Table 14 (`decision_tags`):** Composite Primary Key `@@id([decisionId, tagId])`.

---

## 9. SCRIPT SOURCE-PATH VALIDATION & INVESTIGATION

### 9.1 Audit of Historical Scripts
- **`master_audit_proof.js` (Phase 4H):** Directly read `backend/prisma/migrations` and `backend/prisma/schema.prisma`. Zero intermediate JSON files. Passed all AST checks, but used rigid numeric assertions.
- **`run_phase_8b_2c_4i_reproducibility.js` (Phase 4I):** Parsed source migrations directly, but read intermediate `diff_36_columns.json`.
- **`build_phase_8b_2c_4i_report.js` (Phase 4I):** Assembled the markdown report using intermediate JSON data files. Crucially, its output table contained the REAL table names (`project_members`, `decision_evidence_refs`, `decision_relationships`).
- **Explanation of Exit Code 1 in Turn 1:**
  1. The command was invoked as `node scratch/run_phase_8b_2c_4i_reproducibility.js`.
  2. The scratch script was located in the brain scratch directory (`C:\Users\testp\.gemini\antigravity\brain\b67bdc56-4998-4165-bf3f-40879eef2f3a\scratch\`) rather than the workspace root.
  3. Node.js threw `MODULE_NOT_FOUND`.
  4. When executed with its absolute path, it ran cleanly with **exit code 0**.

---

## 10. REPRODUCIBILITY RESULTS

The independent forensic audit script `run_phase_8b_2c_4j_forensic_reconciliation.js` was executed twice consecutively in the active workspace. Both runs yielded identical outputs and exit code 0:

```text
================================================================================
       CAUSECHAIN PHASE 8B.2C.4J SOURCE IDENTITY & FORENSIC AUDIT SCRIPT\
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

--------------------------------------------------------------------------------
TASK 4A: ENUM VALUE RECONCILIATION
--------------------------------------------------------------------------------
Parsed 14 enums with 57 total values.
Status: 100% PARITY

--------------------------------------------------------------------------------
TASK 2: TABLE INVENTORY EXTRACTION
--------------------------------------------------------------------------------
Parsed SQL Tables:    24
Parsed Prisma Models:  24
All 24 SQL tables match all 24 Prisma models exactly.

--------------------------------------------------------------------------------
TASK 3: INDEX EXTRACTION & ASYMMETRY ANALYSIS
--------------------------------------------------------------------------------
SQL Primary Key Constraints:     24
SQL Unique Indexes:              21
SQL Secondary Indexes:           41 (40 B-tree + 1 HNSW)
Prisma Primary Keys:             24
Prisma Unique Declarations:      21 (12 @unique + 9 @@unique)
Prisma @@index Directives:       41
Status: Secondary Index Asymmetry Confirmed & Verified:
  - Shared B-Tree Secondary Indexes: 40
  - SQL-Only HNSW Index:             1 (idx_vector_embeddings_hnsw on vector_embeddings)
  - Prisma-Only Redundant Index:     1 (WebhookEvent @@index([eventId]))
  - Total Distinct Secondary Sets:   42

--------------------------------------------------------------------------------
TASK 4B: COLUMNS, DEFAULTS & NULLABILITY AUDIT
--------------------------------------------------------------------------------
Total SQL Columns:           216
Total Prisma Scalar Fields:  216

Disjoint 216-Column Partition:
  1. Pure Database Defaults:       69
  2. Hybrid UUID Defaults:         2
  3. Dual Timestamp Defaults:      2
  4. ORM-Only @updatedAt:          10
  5. Client-Only UUID Defaults:    21
  6. Explicit Business Fields:     112
  Sum of Disjoint Partition:       216 (Target: 216)

================================================================================
       ALL PHASE 8B.2C.4J FORENSIC AUDIT CHECKS PASSED DETERMINISTICALLY\
================================================================================
```

---

## 11. REPOSITORY SAFETY & INTEGRITY RESULTS

| Audit Check | Before Phase 8B.2C.4J | After Phase 8B.2C.4J | Verification Status |
|---|:---:|:---:|:---:|
| **Git Branch** | `master` | `master` | **UNMODIFIED** |
| **HEAD Commit** | `ab314ed745102158865c38642d83cec9c9e0c4ec` | `ab314ed745102158865c38642d83cec9c9e0c4ec` | **UNMODIFIED** |
| **Tracked Modified Files** | 57 files | 57 files | **100% PRESERVED** |
| **Untracked Files** | 111 entries | 111 entries | **100% PRESERVED** |
| **Staged Git Changes** | 0 files | 0 files | **CLEAN (0 STAGED)** |
| **Database Connections** | 0 | 0 | **ZERO CONNECTIONS** |
| **SQL Executions** | 0 | 0 | **ZERO EXECUTIONS** |
| **schema.prisma Hash** | `5637B70F502BC9094CFF31FBD44A1634C19CE0122470FF10F33098F483728757` | `5637B70F502BC9094CFF31FBD44A1634C19CE0122470FF10F33098F483728757` | **BYTE-FOR-BYTE INTACT** |
| **Migration Hashes (All 6)**| SHA-256 Baselines | SHA-256 Baselines | **BYTE-FOR-BYTE INTACT** |

---

## 12. REMAINING RISKS & CONCLUSION

1. **pgvector Neon Permission:** Documented in Phase 8B.2C.4C, pgvector is trusted in modern Neon versions and installs with `CREATE EXTENSION IF NOT EXISTS vector` via the migration role.
2. **PostgreSQL Simple-Query Protocol Atomicity:** Audited in Phase 8B.2C.3K/3L, Prisma migration engine dispatches single multi-statement buffers with implicit server-side atomicity.
3. **Execution Readiness:** All 24 tables, 216 columns, 21 unique constraints/indexes, 41 secondary indexes, 14 enums, and 57 values are 100% aligned and proven directly from source.

**Final Release Gate Decision:** **STATIC RELEASE GATE ACCEPTED**
