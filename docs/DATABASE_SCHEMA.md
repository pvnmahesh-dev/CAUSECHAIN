# CAUSECHAIN – Database Schema Specifications

## 1. Overview

This document specifies the complete database schema definitions for CAUSECHAIN:
1. **PostgreSQL Relational Schema:** Authored in production-grade Prisma ORM schema definition language (`schema.prisma`), defining entities, constraints, foreign keys, cascades, enums, indexes, and session token persistence.
2. **MongoDB Document Collection Designs:** Authored with Mongoose schemas, document models, JSON validation rules, indexing patterns, embedding vs. referencing rationales, and query patterns.

> **Scope Note for Phase 3:** High-dimensional vector embeddings and pgvector are kept outside the Phase 3 database scope. Vector search integration will be introduced in Phase 4 alongside Google Gemini.

---

## 2. PostgreSQL Schema (Prisma ORM Definition)

```prisma
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

generator client {
  provider = "prisma-client-js"
}

// =========================================================================
// ENUMS
// =========================================================================

enum UserRole {
  ADMIN
  ARCHITECT
  REVIEWER
  VIEWER
}

enum ProjectStatus {
  ACTIVE
  IN_REVIEW
  ARCHIVED
}

enum DecisionStatus {
  DRAFT
  UNDER_REVIEW
  APPROVED
  CONTESTED
  ARCHIVED
}

enum DecisionPriority {
  CRITICAL
  HIGH
  MEDIUM
  LOW
}

enum DecisionCategory {
  ARCHITECTURE
  INFRASTRUCTURE
  SECURITY
  DATA
  AI_ML
  COMPLIANCE
}

enum ReviewStatus {
  PENDING
  APPROVED
  FLAGGED
}

enum AssumptionStatus {
  VALID
  UNTESTED
  INVALIDATED
}

enum RelationshipType {
  SUPPORTS
  CONTRADICTS
  DEPENDS_ON
  LEADS_TO
  ALTERNATIVE_TO
}

enum RecommendationLevel {
  RECOMMENDED
  VIABLE
  DISCOURAGED
}

// =========================================================================
// IDENTITY, SESSIONS & WORKSPACES
// =========================================================================

model User {
  id           String        @id @default(uuid()) @db.Uuid
  email        String        @unique @db.VarChar(255)
  passwordHash String        @map("password_hash") @db.VarChar(255)
  name         String        @db.VarChar(100)
  avatarUrl    String?       @map("avatar_url") @db.VarChar(512)
  role         UserRole      @default(ARCHITECT)
  isActive     Boolean       @default(true) @map("is_active")
  createdAt    DateTime      @default(now()) @map("created_at") @db.Timestamptz
  updatedAt    DateTime      @updatedAt @map("updated_at") @db.Timestamptz

  // Relationships
  refreshTokens     RefreshToken[]
  ownedProjects     Project[]          @relation("ProjectOwner")
  projectMemberships ProjectMember[]
  authoredDecisions Decision[]         @relation("DecisionAuthor")
  assignedReviews   DecisionReviewer[]
  authoredRevisions DecisionRevision[] @relation("RevisionAuthor")
  createdScenarios  Scenario[]         @relation("ScenarioAuthor")

  @@index([email])
  @@index([role])
  @@map("users")
}

model RefreshToken {
  id         String   @id @default(uuid()) @db.Uuid
  tokenHash  String   @unique @map("token_hash") @db.VarChar(64) // SHA-256 hash of random 256-bit token
  userId     String   @map("user_id") @db.Uuid
  familyId   String   @map("family_id") @db.Uuid // Token family UUID for automatic reuse/replay detection
  revoked    Boolean  @default(false)
  replacedBy String?  @map("replaced_by") @db.Uuid // Pointer to newly rotated child token
  expiresAt  DateTime @map("expires_at") @db.Timestamptz
  createdAt  DateTime @default(now()) @map("created_at") @db.Timestamptz
  updatedAt  DateTime @updatedAt @map("updated_at") @db.Timestamptz // Timestamp of state changes; powers concurrency grace window

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId])
  @@index([familyId])
  @@map("refresh_tokens")
}

model Project {
  id          String        @id @default(uuid()) @db.Uuid
  slug        String        @unique @db.VarChar(100)
  name        String        @db.VarChar(150)
  description String        @db.Text
  category    String        @db.VarChar(100)
  status      ProjectStatus @default(ACTIVE)
  healthScore Int           @default(100) @map("health_score") // 0-100
  ownerId     String        @map("owner_id") @db.Uuid
  createdAt   DateTime      @default(now()) @map("created_at") @db.Timestamptz
  updatedAt   DateTime      @updatedAt @map("updated_at") @db.Timestamptz

  // Relationships
  owner     User            @relation("ProjectOwner", fields: [ownerId], references: [id], onDelete: Restrict)
  members   ProjectMember[]
  decisions Decision[]

  @@index([ownerId])
  @@index([status])
  @@map("projects")
}

model ProjectMember {
  id        String   @id @default(uuid()) @db.Uuid
  projectId String   @map("project_id") @db.Uuid
  userId    String   @map("user_id") @db.Uuid
  roleTitle String   @default("Contributor") @map("role_title") @db.VarChar(100)
  joinedAt  DateTime @default(now()) @map("joined_at") @db.Timestamptz

  project Project @relation(fields: [projectId], references: [id], onDelete: Cascade)
  user    User    @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([projectId, userId])
  @@index([userId])
  @@map("project_members")
}

// =========================================================================
// ARCHITECTURAL DECISIONS (ADRs)
// =========================================================================

model Decision {
  id             String           @id @default(uuid()) @db.Uuid
  code           String           @unique @db.VarChar(20) // e.g. "DEC-104"
  title          String           @db.VarChar(255)
  description    String           @db.Text
  category       DecisionCategory @default(ARCHITECTURE)
  status         DecisionStatus   @default(DRAFT)
  priority       DecisionPriority @default(MEDIUM)
  riskScore      Int              @default(0) @map("risk_score") // 0-100
  reasoning      String           @db.Text
  expectedOutcome String          @map("expected_outcome") @db.Text
  actualOutcome  String?          @map("actual_outcome") @db.Text
  projectId      String           @map("project_id") @db.Uuid
  authorId       String           @map("author_id") @db.Uuid
  createdAt      DateTime         @default(now()) @map("created_at") @db.Timestamptz
  updatedAt      DateTime         @updatedAt @map("updated_at") @db.Timestamptz

  // Relationships
  project      Project                @relation(fields: [projectId], references: [id], onDelete: Cascade)
  author       User                   @relation("DecisionAuthor", fields: [authorId], references: [id], onDelete: Restrict)
  assumptions  Assumption[]
  alternatives Alternative[]
  reviewers    DecisionReviewer[]
  evidenceRefs DecisionEvidenceRef[]
  revisions    DecisionRevision[]
  scenarios    Scenario[]
  tags         DecisionTag[]

  // Causal Graph Relationships (Self-Referencing Adjacency)
  outgoingEdges DecisionRelationship[] @relation("OutgoingEdges")
  incomingEdges DecisionRelationship[] @relation("IncomingEdges")

  @@index([projectId, status])
  @@index([authorId])
  @@index([code])
  @@index([category])
  @@index([priority])
  @@map("decisions")
}

model DecisionReviewer {
  id         String       @id @default(uuid()) @db.Uuid
  decisionId String       @map("decision_id") @db.Uuid
  userId     String       @map("user_id") @db.Uuid
  status     ReviewStatus @default(PENDING)
  feedback   String?      @db.Text
  reviewedAt DateTime?    @map("reviewed_at") @db.Timestamptz

  decision Decision @relation(fields: [decisionId], references: [id], onDelete: Cascade)
  user     User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([decisionId, userId])
  @@index([userId])
  @@map("decision_reviewers")
}

// =========================================================================
// ASSUMPTIONS, ALTERNATIVES & OUTCOMES
// =========================================================================

model Assumption {
  id                 String           @id @default(uuid()) @db.Uuid
  decisionId         String           @map("decision_id") @db.Uuid
  statement          String           @db.Text
  status             AssumptionStatus @default(VALID)
  validationCriteria String?          @map("validation_criteria") @db.Text
  createdAt          DateTime         @default(now()) @map("created_at") @db.Timestamptz
  updatedAt          DateTime         @updatedAt @map("updated_at") @db.Timestamptz

  decision Decision @relation(fields: [decisionId], references: [id], onDelete: Cascade)

  @@index([decisionId])
  @@map("assumptions")
}

model Alternative {
  id              String   @id @default(uuid()) @db.Uuid
  decisionId      String   @map("decision_id") @db.Uuid
  name            String   @db.VarChar(200)
  pros            String[] @default([])
  cons            String[] @default([])
  rejectionReason String   @map("rejection_reason") @db.Text
  createdAt       DateTime @default(now()) @map("created_at") @db.Timestamptz

  decision Decision @relation(fields: [decisionId], references: [id], onDelete: Cascade)

  @@index([decisionId])
  @@map("alternatives")
}

// =========================================================================
// CAUSAL GRAPH (RELATIONSHIPS)
// =========================================================================

model DecisionRelationship {
  id               String           @id @default(uuid()) @db.Uuid
  sourceDecisionId String           @map("source_decision_id") @db.Uuid
  targetDecisionId String           @map("target_decision_id") @db.Uuid
  type             RelationshipType @default(LEADS_TO)
  rationale        String?          @db.Text
  weight           Float            @default(1.0)
  createdAt        DateTime         @default(now()) @map("created_at") @db.Timestamptz

  sourceDecision Decision @relation("OutgoingEdges", fields: [sourceDecisionId], references: [id], onDelete: Cascade)
  targetDecision Decision @relation("IncomingEdges", fields: [targetDecisionId], references: [id], onDelete: Cascade)

  @@unique([sourceDecisionId, targetDecisionId, type])
  @@index([sourceDecisionId])
  @@index([targetDecisionId])
  @@index([type])
  @@map("decision_relationships")
}

// =========================================================================
// MONGODB BRIDGE: EVIDENCE REFERENCES
// =========================================================================

model DecisionEvidenceRef {
  id              String   @id @default(uuid()) @db.Uuid
  decisionId      String   @map("decision_id") @db.Uuid
  mongoEvidenceId String   @map("mongo_evidence_id") @db.VarChar(36) // Hex representation of MongoDB ObjectId
  checksumSha256  String   @map("checksum_sha256") @db.VarChar(64) // SHA-256 digest for authoritative physical file reference counting
  referenceType   String   @default("primary_proof") @map("reference_type") @db.VarChar(50)
  relevanceScore  Int      @default(100) @map("relevance_score") // 0-100
  createdAt       DateTime @default(now()) @map("created_at") @db.Timestamptz

  decision Decision @relation(fields: [decisionId], references: [id], onDelete: Cascade)

  @@unique([decisionId, mongoEvidenceId])
  @@index([decisionId])
  @@index([mongoEvidenceId])
  @@index([checksumSha256]) // B-tree indexed for fast ACID reference counts during file lifecycle audits
  @@map("decision_evidence_refs")
}

// =========================================================================
// TIME MACHINE REVISIONS (IMMUTABLE SNAPSHOTS)
// =========================================================================

model DecisionRevision {
  id            String   @id @default(uuid()) @db.Uuid
  decisionId    String   @map("decision_id") @db.Uuid
  version       String   @db.VarChar(20) // e.g. "v1.0", "v2.1"
  changeSummary String   @map("change_summary") @db.Text
  snapshot      Json     @db.JsonB // Full JSON snapshot of the decision state at this revision
  reasoningDiff Json?    @map("reasoning_diff") @db.JsonB // { added: [], removed: [] }
  authorId      String   @map("author_id") @db.Uuid
  createdAt     DateTime @default(now()) @map("created_at") @db.Timestamptz

  decision Decision @relation(fields: [decisionId], references: [id], onDelete: Cascade)
  author   User     @relation("RevisionAuthor", fields: [authorId], references: [id], onDelete: Restrict)

  @@unique([decisionId, version])
  @@index([decisionId])
  @@map("decision_revisions")
}

// =========================================================================
// WHAT-IF COUNTERFACTUAL SCENARIOS
// =========================================================================

model Scenario {
  id                  String              @id @default(uuid()) @db.Uuid
  decisionId          String              @map("decision_id") @db.Uuid
  name                String              @db.VarChar(200)
  description         String              @db.Text
  divergencePoint     String              @map("divergence_point") @db.VarChar(255)
  impactScore         Int                 @default(50) @map("impact_score") // 0-100
  riskAssessment      String              @map("risk_assessment") @db.Text
  estimatedCostChange String              @map("estimated_cost_change") @db.VarChar(100)
  pros                String[]            @default([])
  cons                String[]            @default([])
  recommendationLevel RecommendationLevel @default(VIABLE) @map("recommendation_level")
  createdById         String              @map("created_by_id") @db.Uuid
  createdAt           DateTime            @default(now()) @map("created_at") @db.Timestamptz

  decision  Decision @relation(fields: [decisionId], references: [id], onDelete: Cascade)
  createdBy User     @relation("ScenarioAuthor", fields: [createdById], references: [id], onDelete: Restrict)

  @@index([decisionId])
  @@map("scenarios")
}

// =========================================================================
// TAXONOMY & TAGGING
// =========================================================================

model Tag {
  id        String        @id @default(uuid()) @db.Uuid
  name      String        @unique @db.VarChar(50)
  createdAt DateTime      @default(now()) @map("created_at") @db.Timestamptz
  decisions DecisionTag[]

  @@map("tags")
}

model DecisionTag {
  decisionId String @map("decision_id") @db.Uuid
  tagId      String @map("tag_id") @db.Uuid

  decision Decision @relation(fields: [decisionId], references: [id], onDelete: Cascade)
  tag      Tag      @relation(fields: [tagId], references: [id], onDelete: Cascade)

  @@id([decisionId, tagId])
  @@index([tagId])
  @@map("decision_tags")
}
```

---

## 3. PostgreSQL Normalization Decisions & Indexing Strategy

### 3.1 Normalization Audit (1NF, 2NF, 3NF)
- **First Normal Form (1NF):** Every table has a distinct primary key (UUID). Repeating groups are eliminated; assumptions, alternatives, reviewers, and sessions occupy dedicated tables rather than delimited strings.
- **Second Normal Form (2NF):** Every non-key column is fully functionally dependent on the complete primary key. In junction entities like `project_members`, `decision_reviewers`, and `decision_evidence_refs`, attributes depend on the composite pair.
- **Third Normal Form (3NF):** No transitive dependencies exist. Decisions store `project_id`, but project attributes (`description`, `owner_id`) are never duplicated into the `decisions` table.
- **Session Decoupling:** Refresh tokens are extracted into `refresh_tokens`, referencing `user_id` with foreign key cascades, preventing user table locks during token rotations.

### 3.2 Indexing Strategy
1. **Unique Constraints:** `users(email)`, `refresh_tokens(token_hash)`, `projects(slug)`, `decisions(code)`, and composite unique pairs on junction tables prevent duplicate entries.
2. **Foreign Key B-Trees:** Every foreign key (`project_id`, `author_id`, `decision_id`, `user_id`, `source_decision_id`, `target_decision_id`) carries a standard B-tree index to accelerate relational joins.
3. **Compound Filters:** A composite index on `decisions(project_id, status)` optimizes dashboard filtering across workspace and approval states.

### 3.3 Refresh Token Security Architecture & Concurrency Safeguards (Zero-Redis Pattern)

To eliminate Redis infrastructure while upholding enterprise-grade authentication security, CAUSECHAIN implements PostgreSQL-backed **Token Family Rotation with Atomic Conditional Updates, Concurrency Grace Windows, and Automatic Reuse Detection**:

1. **Cryptographic Token Hashing & Unique Constraints:**
   - The server generates a cryptographically secure 256-bit random string (`crypto.randomBytes(32).toString('hex')`) transmitted to the client via an `HttpOnly`, `Secure`, `SameSite=Strict` cookie.
   - The PostgreSQL database **never stores the raw token**. Only its SHA-256 digest (`crypto.createHash('sha256').update(rawToken).digest('hex')`) is persisted in `refresh_tokens(token_hash)`.
   - A strict unique constraint (`@unique @db.VarChar(64)`) on `token_hash` prevents duplicate token collision at the database engine level.

2. **Atomic Conditional Update (Compare-And-Swap / CAS):**
   - In modern single-page applications, multiple browser tabs (e.g. Dashboard, Graph, Evidence Vault) may attempt to refresh tokens simultaneously when an access token expires.
   - To guarantee that **only one concurrent request can successfully rotate the same token**, the rotation executes a PostgreSQL atomic conditional update:
     ```sql
     UPDATE refresh_tokens
     SET revoked = true, replaced_by = :newChildTokenId, updated_at = NOW()
     WHERE token_hash = :incomingTokenHash 
       AND revoked = false 
       AND expires_at > NOW()
     RETURNING id, family_id, user_id;
     ```
   - **Database-Level Serializability:** If 5 concurrent requests arrive with the same refresh token, PostgreSQL executes the statement atomically:
     - Exactly **one request** receives `rowCount === 1`. This winning request executes inside an ACID transaction (`prisma.$transaction`) that persists the new replacement child token (with the same `family_id` and fresh 7-day expiry) and returns a new access token and rotated cookie.
     - The other 4 concurrent requests receive `rowCount === 0`.

3. **Concurrency Grace Window vs. Malicious Replay Detection:**
   - When a request receives `rowCount === 0`, the server queries the database for the token state:
     ```sql
     SELECT id, family_id, user_id, revoked, replaced_by, updated_at, expires_at 
     FROM refresh_tokens 
     WHERE token_hash = :incomingTokenHash;
     ```
   - **Scenario A (Token Unrecognized or Expired):** Returns `401 Unauthorized`.
   - **Scenario B (Token Found and Revoked):** The server evaluates the revocation timestamp:
     - **Within 10-Second Concurrency Grace Window (`updated_at >= NOW() - INTERVAL '10 seconds'`):**
       - **Classification:** Legitimate concurrent browser tab race condition.
       - **Action:** Do **NOT** penalize the user or revoke the token family.
       - **Resolution:** Query the newly active replacement token (`SELECT token_hash, expires_at FROM refresh_tokens WHERE id = :replacedBy AND revoked = false`) and issue a fresh access token for the requesting tab.
     - **Outside 10-Second Grace Window (`updated_at < NOW() - INTERVAL '10 seconds'`):**
       - **Classification:** Confirmed token theft or replay attack. An old, previously consumed token is being submitted after its rotation grace window expired.
       - **Compromise Action:** The system immediately revokes **ALL tokens associated with that `family_id`**:
         ```sql
         UPDATE refresh_tokens SET revoked = true, updated_at = NOW() WHERE family_id = :familyId;
         ```
       - All active sessions across the entire token family are terminated instantly.
       - Logs an urgent forensic security incident: `SECURITY_ALERT_REFRESH_TOKEN_REUSE_DETECTED`.
       - Returns `401 Unauthorized` and clears client authentication cookies.

4. **Explicit Revocation & Janitor Expiry:**
   - On explicit logout (`POST /api/auth/logout`), the active token is marked `revoked = true`.
   - On password reset, all user tokens (`WHERE user_id = :userId`) are revoked.
   - Expired tokens (`expires_at <= NOW()`) are purged by a daily maintenance cleanup query.

---

## 4. MongoDB Collection Designs

### 4.1 Collection: `evidence_documents`

#### Purpose
Stores empirical files metadata, extracted text, and verification summaries corroborating or challenging decisions. **Large binary files are stored on the local filesystem (abstracted via `IFileStorageService`)—MongoDB stores only the storage path reference, never binary BLOBs.**

#### Mongoose Schema Definition
```typescript
import { Schema, model, Document } from 'mongoose';

export interface IEvidenceDocument extends Document {
  title: string;
  file_name: string;
  file_size_bytes: number;
  mime_type: string;
  storage_path: string; // Relative path on disk (e.g. storage/evidence/proj-1/...)
  checksum_sha256: string;
  type: 'benchmark' | 'pr_diff' | 'architecture_rfc' | 'security_audit' | 'meeting_transcript' | 'metrics_snapshot';
  verification_status: 'verified' | 'pending_analysis' | 'contradicted' | 'unverified';
  ingestion_status: 'staged' | 'active' | 'archived';
  confidence_score: number;
  summary: string;
  extracted_content: {
    raw_text?: string;
    key_metrics?: Record<string, number | string>;
    cited_clauses?: string[];
  };
  linked_decisions: string[]; // PostgreSQL Decision UUIDs
  project_id: string;        // PostgreSQL Project UUID
  uploaded_by: {
    user_id: string;         // PostgreSQL User UUID
    name: string;
    email: string;
  };
  source_url?: string;
  created_at: Date;
  updated_at: Date;
}

const EvidenceDocumentSchema = new Schema<IEvidenceDocument>(
  {
    title: { type: String, required: true, trim: true, maxlength: 255 },
    file_name: { type: String, required: true },
    file_size_bytes: { type: Number, required: true, min: 0 },
    mime_type: { type: String, required: true },
    storage_path: { type: String, required: true },
    checksum_sha256: { type: String, required: true, match: /^[a-f0-9]{64}$/ },
    type: {
      type: String,
      required: true,
      enum: ['benchmark', 'pr_diff', 'architecture_rfc', 'security_audit', 'meeting_transcript', 'metrics_snapshot'],
    },
    verification_status: {
      type: String,
      required: true,
      enum: ['verified', 'pending_analysis', 'contradicted', 'unverified'],
      default: 'pending_analysis',
    },
    ingestion_status: {
      type: String,
      required: true,
      enum: ['staged', 'active', 'archived'],
      default: 'staged',
    },
    confidence_score: { type: Number, default: 0, min: 0, max: 100 },
    summary: { type: String, required: true },
    extracted_content: {
      raw_text: { type: String },
      key_metrics: { type: Map, of: Schema.Types.Mixed },
      cited_clauses: [{ type: String }],
    },
    linked_decisions: [{ type: String, required: true }],
    project_id: { type: String, required: true, index: true },
    uploaded_by: {
      user_id: { type: String, required: true },
      name: { type: String, required: true },
      email: { type: String, required: true },
    },
    source_url: { type: String },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } }
);

// Indexes
EvidenceDocumentSchema.index({ linked_decisions: 1, verification_status: 1 });
EvidenceDocumentSchema.index({ checksum_sha256: 1 }, { unique: true });
EvidenceDocumentSchema.index({ ingestion_status: 1, created_at: 1 }); // For janitor reconciliation
EvidenceDocumentSchema.index({ 'extracted_content.raw_text': 'text', title: 'text', summary: 'text' });
```

> **Authoritative Reference Counting & Shared File Protection:** When an artifact with a pre-existing `checksum_sha256` is ingested for an additional decision, the system creates an authoritative reference row in PostgreSQL `decision_evidence_refs` (indexing `checksum_sha256`) and appends the new `decision_id` to `linked_decisions`. PostgreSQL `decision_evidence_refs` is the **sole ACID-authoritative source** for committed references (`SELECT COUNT(*) FROM decision_evidence_refs WHERE checksum_sha256 = :checksum`). MongoDB staged documents are strictly excluded from proof of committed references. The physical file at `storage_path` is protected by the **Safe Two-Phase Quarantine Deletion Protocol** and can only be unlinked when zero committed PostgreSQL references exist. If reference count verification encounters any database error or ambiguity, the file is preserved without exception.

#### Example Document
```json
{
  "_id": { "$oid": "6738b5cf6e1d4a0012a4b891" },
  "title": "PostgreSQL 16 HNSW vs Pinecone Benchmark Suite Results",
  "file_name": "benchmark_pgvector_hnsw_v16.pdf",
  "file_size_bytes": 4404019,
  "mime_type": "application/pdf",
  "storage_path": "storage/evidence/proj-1/benchmark_pgvector_hnsw_v16_8f9a2.pdf",
  "checksum_sha256": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  "type": "benchmark",
  "verification_status": "verified",
  "ingestion_status": "active",
  "confidence_score": 98,
  "summary": "Comprehensive load test executing 25,000 concurrent vector kNN queries across 4M 768-dim vectors. Documents 4.2ms p99 response time and zero lock contention.",
  "extracted_content": {
    "key_metrics": {
      "p99_latency_ms": 4.2,
      "concurrent_workers": 25000,
      "index_build_minutes": 18.4,
      "memory_footprint_gb": 14.8
    },
    "cited_clauses": [
      "Section 3.4: Write concurrency locks during HNSW m=16 index traversal remained bounded below 1.2ms."
    ]
  },
  "linked_decisions": ["a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11"],
  "project_id": "b1eebc99-9c0b-4ef8-bb6d-6bb9bd380a22",
  "uploaded_by": {
    "user_id": "c2eebc99-9c0b-4ef8-bb6d-6bb9bd380a33",
    "name": "David Kim",
    "email": "david.kim@causechain.internal"
  },
  "created_at": { "$date": "2026-10-12T14:30:00.000Z" }
}
```

---

### 4.2 Collection: `telemetry_snapshots`

#### Purpose
Captures time-series telemetry dumps, cluster performance counters, and empirical error rate distributions referenced in decisions.

#### Mongoose Schema Definition
```typescript
export interface ITelemetrySnapshot extends Document {
  snapshot_id: string;
  service_name: string;
  cluster_region: string;
  environment: 'production' | 'staging' | 'benchmark';
  start_time: Date;
  end_time: Date;
  metrics: {
    p50_latency_ms: number;
    p95_latency_ms: number;
    p99_latency_ms: number;
    throughput_rps: number;
    error_rate_pct: number;
    cpu_utilization_pct: number;
    memory_used_bytes: number;
  };
  sample_points?: { timestamp: Date; latency_ms: number }[];
  linked_decision_id: string; // PostgreSQL Decision UUID
  created_at: Date;
}
```

#### Example Document
```json
{
  "_id": { "$oid": "6738b5cf6e1d4a0012a4b892" },
  "snapshot_id": "SNAP-REDIS-20261025",
  "service_name": "edge-jwt-revocation-gateway",
  "cluster_region": "us-east-1",
  "environment": "production",
  "start_time": { "$date": "2026-10-25T00:00:00Z" },
  "end_time": { "$date": "2026-10-25T06:00:00Z" },
  "metrics": {
    "p50_latency_ms": 0.4,
    "p95_latency_ms": 0.9,
    "p99_latency_ms": 1.8,
    "throughput_rps": 142000,
    "error_rate_pct": 0.002,
    "cpu_utilization_pct": 9.4,
    "memory_used_bytes": 1288490188
  },
  "linked_decision_id": "d3eebc99-9c0b-4ef8-bb6d-6bb9bd380a44",
  "created_at": { "$date": "2026-10-25T06:15:00Z" }
}
```

---

### 4.3 Collection: `ai_agent_runs`

#### Purpose
Tracks multi-agent AI deliberation chamber sessions, including Chronos, Veritas, Sentron, and Athena's outputs, token usage, debate turns, and citations. Application layer enforces append-only writes (no mutations after creation).

#### Mongoose Schema Definition
```typescript
export interface IAIAgentRun extends Document {
  decision_id: string; // PostgreSQL Decision UUID
  project_id: string;  // PostgreSQL Project UUID
  session_id: string;
  prompt_input: string;
  deliberation_status: 'in_progress' | 'completed' | 'flagged' | 'failed';
  total_tokens_consumed: number;
  total_execution_ms: number;
  agents_participated: ('historian' | 'evidence_analyst' | 'risk_analyst' | 'strategist')[];
  findings: {
    agent_role: string;
    agent_name: string;
    headline: string;
    type: 'historical_context' | 'evidence_assessment' | 'risk_warning' | 'alternative_recommendation';
    severity: 'info' | 'warning' | 'critical' | 'success';
    content: string;
    citations: string[];
    confidence_score: number;
  }[];
  synthesis_summary: string;
  integrity_hash: string; // SHA-256 computed on content
  created_at: Date;
}
```

---

### 4.4 Collection: `forensic_events`

#### Purpose
Stores append-only forensic audit trails, Git commit link traces, external webhook payloads, and archaeological event markers. Immutability is enforced at the application/service layer.

#### Mongoose Schema Definition & Example Document
```json
{
  "_id": { "$oid": "6738b5cf6e1d4a0012a4b894" },
  "event_type": "git_commit_blame_excavated",
  "source_system": "github",
  "project_id": "b1eebc99-9c0b-4ef8-bb6d-6bb9bd380a22",
  "decision_id": "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
  "payload": {
    "commit_sha": "7a94b5c",
    "commit_message": "revert: abandon pinecone index due to Schrems II compliance alert",
    "author": "Elena Rostova",
    "timestamp": "2024-06-18T10:14:22Z",
    "diff_summary": "Removed 14 files under services/vector/pinecone_client.go"
  },
  "created_at": { "$date": "2026-11-01T12:00:00Z" }
}
```

---

### 4.5 Collection: `checksum_leases`

#### Purpose
Stores distributed coordination leases and monotonically increasing fencing tokens across all 7 evidence lifecycle operations (upload/deduplication, ref creation, ref deletion, quarantine, restoration, purge, reconciliation). Eliminates check-and-act TOCTOU race conditions between concurrent worker processes without requiring external lock managers like Redis or ZooKeeper.

#### Mongoose Schema Definition
```typescript
import { Schema, model, Document, Model } from 'mongoose';

export type ChecksumOperationType =
  | 'upload'
  | 'deletion'
  | 'quarantine'
  | 'purge'
  | 'reconciliation';

export interface IChecksumLease extends Document {
  checksum_sha256: string;
  owner_id: string;
  expires_at: Date;
  fencing_token: number;
  operation_type: ChecksumOperationType;
  acquired_at: Date;
  released_at?: Date;
  created_at: Date;
  updated_at: Date;
}

const ChecksumLeaseSchema = new Schema<IChecksumLease>(
  {
    checksum_sha256: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    owner_id: {
      type: String,
      required: true,
      trim: true,
    },
    expires_at: {
      type: Date,
      required: true,
      index: true,
    },
    fencing_token: {
      type: Number,
      default: 1,
      min: 1,
    },
    operation_type: {
      type: String,
      required: true,
      enum: ['upload', 'deletion', 'quarantine', 'purge', 'reconciliation'],
      default: 'reconciliation',
    },
    acquired_at: {
      type: Date,
      default: Date.now,
    },
    released_at: {
      type: Date,
    },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
    collection: 'checksum_leases',
  }
);

// Secondary index for query and cleanup
ChecksumLeaseSchema.index({ owner_id: 1, expires_at: 1 });

export const ChecksumLeaseModel: Model<IChecksumLease> =
  model<IChecksumLease>('ChecksumLease', ChecksumLeaseSchema);
```

#### Indexing Strategy & Concurrency Guarantees
1. **Unique Primary Lock Index**: `checksum_sha256` is strictly unique (`unique: true`), guaranteeing mutual exclusion across concurrent workers attempting acquisition.
2. **Monotonic Fencing Tokens**: Every takeover or renewal atomically increments `fencing_token` (`$inc: { fencing_token: 1 }`), ensuring stale workers cannot execute delayed writes or release active leases.
3. **Compound Expiry Index**: `{ owner_id: 1, expires_at: 1 }` accelerates lease ownership validation queries.

---

## 5. MongoDB Aggregation Pipeline Examples

### 5.1 Pipeline 1: Evidence Verification Ratio by Category
```javascript
db.evidence_documents.aggregate([
  { $match: { ingestion_status: "active" } },
  {
    $group: {
      _id: "$type",
      total_count: { $sum: 1 },
      verified_count: {
        $sum: { $cond: [{ $eq: ["$verification_status", "verified"] }, 1, 0] }
      },
      avg_confidence: { $avg: "$confidence_score" }
    }
  },
  {
    $project: {
      category: "$_id",
      total_count: 1,
      verified_count: 1,
      verification_percentage: {
        $round: [{ $multiply: [{ $divide: ["$verified_count", "$total_count"] }, 100] }, 1]
      },
      avg_confidence: { $round: ["$avg_confidence", 1] }
    }
  },
  { $sort: { total_count: -1 } }
]);
```

### 5.2 Pipeline 2: Critical Contradiction Rollup for AI Council
```javascript
db.ai_agent_runs.aggregate([
  { $unwind: "$findings" },
  { $match: { "findings.severity": "critical" } },
  {
    $group: {
      _id: "$decision_id",
      total_critical_flags: { $sum: 1 },
      reporting_agents: { $addToSet: "$findings.agent_name" },
      headlines: { $push: "$findings.headline" },
      latest_finding_date: { $max: "$created_at" }
    }
  },
  { $sort: { total_critical_flags: -1 } }
]);
```
