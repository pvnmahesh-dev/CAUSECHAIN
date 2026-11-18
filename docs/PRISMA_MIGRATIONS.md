# CAUSECHAIN – Prisma Migration History & Guidelines

## 1. Overview & Policy

CAUSECHAIN enforces a strict, reproducible database evolution policy:
* **Prisma Migrate Only:** All DDL schema changes must be version-controlled through named SQL migrations generated via `prisma migrate dev`.
* **Prohibition of `db push`:** `prisma db push` is strictly prohibited in development and production environments because it circumvents migration history and risks unrecoverable data loss.
* **Non-Destructive Workflows:** `prisma migrate reset` and manual table drops are prohibited on active environments.
* **Deterministic Verification:** Every migration is recorded in the metadata table `_prisma_migrations` with cryptographic checksums.

---

## 2. Initial Schema Migration Record

### 2.1 Migration Summary
* **Migration Name:** `20261116085502_init_causechain_schema`
* **Target Database:** `causechain_dev` (PostgreSQL 16)
* **Status:** Applied Successfully
* **Generated Artifact:** `backend/prisma/migrations/20261116085502_init_causechain_schema/migration.sql`

### 2.2 Tables Created

| Table Name | Entity Model | Primary Key | Key Foreign Keys | Unique Constraints |
| :--- | :--- | :--- | :--- | :--- |
| `users` | `User` | `uuid id` | None | `email` |
| `refresh_tokens` | `RefreshToken` | `uuid id` | `user_id -> users(id) ON DELETE CASCADE` | `token_hash` |
| `projects` | `Project` | `uuid id` | `owner_id -> users(id) ON DELETE RESTRICT` | `slug` |
| `project_members` | `ProjectMember` | `uuid id` | `project_id -> projects(id)`, `user_id -> users(id)` | `(project_id, user_id)` |
| `decisions` | `Decision` | `uuid id` | `project_id -> projects(id)`, `author_id -> users(id)` | `code` |
| `decision_reviewers` | `DecisionReviewer` | `uuid id` | `decision_id -> decisions(id)`, `user_id -> users(id)` | `(decision_id, user_id)` |
| `assumptions` | `Assumption` | `uuid id` | `decision_id -> decisions(id) ON DELETE CASCADE` | None |
| `alternatives` | `Alternative` | `uuid id` | `decision_id -> decisions(id) ON DELETE CASCADE` | None |
| `decision_relationships` | `DecisionRelationship` | `uuid id` | `source_decision_id -> decisions(id)`, `target_decision_id -> decisions(id)` | `(source_decision_id, target_decision_id, type)` |
| `decision_evidence_refs` | `DecisionEvidenceRef` | `uuid id` | `decision_id -> decisions(id) ON DELETE CASCADE` | `(decision_id, mongo_evidence_id)` |
| `decision_revisions` | `DecisionRevision` | `uuid id` | `decision_id -> decisions(id)`, `author_id -> users(id)` | `(decision_id, version)` |
| `scenarios` | `Scenario` | `uuid id` | `decision_id -> decisions(id)`, `created_by_id -> users(id)` | None |
| `tags` | `Tag` | `uuid id` | None | `name` |
| `decision_tags` | `DecisionTag` | `(decision_id, tag_id)` | `decision_id -> decisions(id)`, `tag_id -> tags(id)` | Composite PK |

---

## 3. Database Indexes

The migration created the following B-tree indexes to optimize queries:

1. `users(email)` & `users(role)`
2. `refresh_tokens(user_id)` & `refresh_tokens(family_id)`
3. `projects(owner_id)` & `projects(status)`
4. `project_members(user_id)`
5. `decisions(project_id, status)` (composite index for dashboard filtering)
6. `decisions(authorId)`, `decisions(code)`, `decisions(category)`, `decisions(priority)`
7. `decision_reviewers(user_id)`
8. `assumptions(decision_id)`
9. `alternatives(decision_id)`
10. `decision_relationships(source_decision_id)`, `decision_relationships(target_decision_id)`, `decision_relationships(type)`
11. `decision_evidence_refs(checksum_sha256)` (dedicated B-tree index for authoritative physical file reference counts)
12. `decision_evidence_refs(decision_id)` & `decision_evidence_refs(mongo_evidence_id)`
13. `decision_revisions(decision_id)`
14. `scenarios(decision_id)`
15. `decision_tags(tag_id)`

---

## 4. Verification in PostgreSQL

The migration state was verified directly inside the PostgreSQL container:

```bash
docker exec -i causechain-postgres psql -U causechain -d causechain_dev -c "SELECT id, migration_name, finished_at, rolled_back_at FROM _prisma_migrations;"
```

Output:
```
                  id                  |            migration_name             |          finished_at          | rolled_back_at 
--------------------------------------+---------------------------------------+-------------------------------+----------------
 e9af718a-7847-42e1-9179-1c2e08b04653 | 20261116085502_init_causechain_schema | 2026-11-16 08:55:02.642596+00 | 
(1 row)
```

---

## 5. Standard CLI Migration Workflow

To apply future schema evolutions:
1. Update `backend/prisma/schema.prisma`.
2. Validate: `cd backend && .\node_modules\.bin\prisma.cmd validate`.
3. Create migration: `cd backend && .\node_modules\.bin\prisma.cmd migrate dev --name <descriptive_change_name>`.
4. Generate client: `cd backend && .\node_modules\.bin\prisma.cmd generate`.
5. Run verification suite: `cd backend && npm run test:db`.

