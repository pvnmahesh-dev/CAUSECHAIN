# CAUSECHAIN – PostgreSQL & Prisma Implementation Guide

## 1. Executive Summary

This document details the real relational database implementation for **CAUSECHAIN: The AI Decision Archaeologist**, completed under **Phase 3.2.1**.

The relational architecture leverages **PostgreSQL 16** with **Prisma ORM (v6.4.1)** running in Node.js 22 with TypeScript 5.7. It strictly enforces Third Normal Form (3NF), referential integrity cascades, atomic transactions, indexed lookups, and enterprise-grade session persistence without introducing Redis.

---

## 2. Infrastructure & Environment Configuration

| Setting | Value | Description |
| :--- | :--- | :--- |
| **Database Engine** | PostgreSQL 16.16 (Alpine Linux) | Production-grade ACID relational database |
| **Container Name** | `causechain-postgres` | Isolated Docker development container |
| **Port Binding** | `127.0.0.1:5432` | Bound exclusively to localhost |
| **Database Name** | `causechain_dev` | Isolated development database |
| **Database User** | `causechain` | Non-superuser dedicated service account |
| **Storage Volume** | `causechain-postgres-data` | Persistent Docker volume across restarts |
| **Prisma Version** | `6.4.1` (`@prisma/client` & `prisma`) | Type-safe ORM client and migration engine |
| **Environment Key** | `DATABASE_URL` | Configured privately in `backend/.env` (never committed) |

---

## 3. Database Client Architecture (Singleton Pattern)

To avoid connection pool exhaustion during development hot-reloading, CAUSECHAIN implements a single global `PrismaClient` instance with connection verification and graceful termination hooks:

```typescript
// backend/src/config/database.ts
import { PrismaClient } from '@prisma/client';

declare global {
  var __causechain_prisma__: PrismaClient | undefined;
}

export const prisma: PrismaClient =
  global.__causechain_prisma__ ||
  new PrismaClient({
    log:
      process.env.NODE_ENV === 'development'
        ? [
            { emit: 'stdout', level: 'error' },
            { emit: 'stdout', level: 'warn' },
          ]
        : [{ emit: 'stdout', level: 'error' }],
  });

if (process.env.NODE_ENV !== 'production') {
  global.__causechain_prisma__ = prisma;
}

export async function connectDatabase(): Promise<void> {
  await prisma.$connect();
  await prisma.$queryRaw`SELECT 1`;
}

export async function disconnectDatabase(): Promise<void> {
  await prisma.$disconnect();
}

export default prisma;
```

---

## 4. Implemented Relational Schema Models

All models conform to the approved [DATABASE_SCHEMA.md](file:///c:/Users/testp/Desktop/PROJECTS/CAUSECHAIN/docs/DATABASE_SCHEMA.md):

### 4.1 Enums
- `UserRole`: `ADMIN`, `ARCHITECT`, `REVIEWER`, `VIEWER`
- `ProjectStatus`: `ACTIVE`, `IN_REVIEW`, `ARCHIVED`
- `DecisionStatus`: `DRAFT`, `UNDER_REVIEW`, `APPROVED`, `CONTESTED`, `ARCHIVED`
- `DecisionPriority`: `CRITICAL`, `HIGH`, `MEDIUM`, `LOW`
- `DecisionCategory`: `ARCHITECTURE`, `INFRASTRUCTURE`, `SECURITY`, `DATA`, `AI_ML`, `COMPLIANCE`
- `ReviewStatus`: `PENDING`, `APPROVED`, `FLAGGED`
- `AssumptionStatus`: `VALID`, `UNTESTED`, `INVALIDATED`
- `RelationshipType`: `SUPPORTS`, `CONTRADICTS`, `DEPENDS_ON`, `LEADS_TO`, `ALTERNATIVE_TO`
- `RecommendationLevel`: `RECOMMENDED`, `VIABLE`, `DISCOURAGED`

### 4.2 Core Relational Tables
1. **`users` (`User`)**: System identity, hashed passwords, avatars, and RBAC roles.
2. **`refresh_tokens` (`RefreshToken`)**: Secure token rotation with SHA-256 digests (`token_hash`), `family_id` replay defense, and `updated_at` for multi-tab concurrency grace windows.
3. **`projects` (`Project`)**: Workspace boundaries, owners, health scores, and unique slugs.
4. **`project_members` (`ProjectMember`)**: Workspace collaborators with role titles and foreign key cascades.
5. **`decisions` (`Decision`)**: Architectural Decision Records (ADRs) with alphanumeric codes (e.g. `DEC-104`), risk scores, reasoning, expected and actual outcomes.
6. **`decision_reviewers` (`DecisionReviewer`)**: Assigned peer reviews with status and textual feedback.
7. **`assumptions` (`Assumption`)**: Explicit assumptions with validation criteria and validation statuses.
8. **`alternatives` (`Alternative`)**: Explored technical alternatives with pros, cons, and rejection reasons.
9. **`decision_relationships` (`DecisionRelationship`)**: Directional causal edges forming the decision dependency DAG.
10. **`decision_evidence_refs` (`DecisionEvidenceRef`)**: Relational bridge to MongoDB evidence documents, including indexed `checksum_sha256` for physical file reference counting.
11. **`decision_revisions` (`DecisionRevision`)**: Immutable version snapshots (`v1.0`, `v1.1`) storing complete decision JSON state and reasoning diffs.
12. **`scenarios` (`Scenario`)**: What-If counterfactual scenarios with divergence points, risk evaluations, and impact scores.
13. **`tags` (`Tag`)** & **`decision_tags` (`DecisionTag`)**: Taxonomy and many-to-many decision tagging.

---

## 5. Repository Layer Architecture

Database logic is fully decoupled from HTTP controllers into typed repository modules located in `backend/src/repositories/`:

| Repository Module | Entity | Key Operations Implemented |
| :--- | :--- | :--- |
| `user.repository.ts` | `User` | `create`, `findById`, `findByEmail`, `findMany` (pagination/filter), `update`, `delete` |
| `project.repository.ts` | `Project`, `ProjectMember` | `create`, `findById`, `findBySlug`, `findMany`, `update`, `delete`, `addMember`, `removeMember` |
| `decision.repository.ts` | `Decision`, `DecisionRevision`, `DecisionEvidenceRef` | `create`, `createWithRelations` (transaction), `findById` (full dossier), `findByCode`, `findMany`, `update`, `updateWithRevision` (transaction), `delete`, `addEvidenceRef`, `countReferencesByChecksum` |
| `assumption.repository.ts` | `Assumption` | `create`, `createMany`, `findById`, `findByDecisionId`, `update`, `delete` |
| `alternative.repository.ts` | `Alternative` | `create`, `createMany`, `findById`, `findByDecisionId`, `update`, `delete` |
| `decisionRelationship.repository.ts` | `DecisionRelationship` | `create`, `findById`, `findOutgoing`, `findIncoming`, `findProjectGraph`, `delete`, `getDownstreamConsequencesCTE` |

---

## 6. Atomic Transaction Patterns

Critical business operations enforce multi-table consistency via Prisma interactive transactions (`prisma.$transaction`):

### 6.1 Atomic Decision Creation with Sub-Entities
Creating a decision simultaneously with its initial hypotheses and alternatives:
```typescript
await prisma.$transaction(async (tx) => {
  const decision = await tx.decision.create({
    data: {
      ...decisionData,
      assumptions: { create: assumptionsList },
      alternatives: { create: alternativesList },
    },
  });
  return decision;
});
```

### 6.2 Atomic Decision Update with Immutable Version Snapshot
When an ADR is updated, the previous state is captured and persisted to `decision_revisions`:
```typescript
await prisma.$transaction(async (tx) => {
  const current = await tx.decision.findUniqueOrThrow({ where: { id } });
  const updated = await tx.decision.update({ where: { id }, data: updateData });
  const revision = await tx.decisionRevision.create({
    data: {
      decisionId: id,
      version: revisionData.version,
      changeSummary: revisionData.changeSummary,
      snapshot: current,
      authorId: revisionData.authorId,
    },
  });
  return { updated, revision };
});
```

---

## 7. Centralized Database Error Handling

Prisma error codes are intercepted by `backend/src/middleware/errorHandler.ts` to produce sanitized, secure HTTP error payloads:

- **`P2002` (Unique Constraint Violation):** Mapped to `HTTP 409 Conflict`. Identifies colliding fields without exposing internal queries.
- **`P2003` (Foreign Key Violation):** Mapped to `HTTP 400 Bad Request`. Informs the caller of missing referenced entities.
- **`P2025` (Record Not Found):** Mapped to `HTTP 404 Not Found`.
- **`P1001` / `P1002` (Connection Outage):** Mapped to `HTTP 503 Service Unavailable`.
- **Zero Leakage:** Passwords, connection URLs, SQL fragments, and stack traces are never transmitted to clients.

