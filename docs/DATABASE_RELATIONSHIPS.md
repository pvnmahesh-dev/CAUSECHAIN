# CAUSECHAIN – Database Relationships & Entity Mapping

## 1. PostgreSQL Entity-Relationship (ER) Diagram

```mermaid
erDiagram
    users ||--o{ refresh_tokens : "owns_session"
    users ||--o{ projects : "owns"
    users ||--o{ project_members : "participates_in"
    users ||--o{ decisions : "authors"
    users ||--o{ decision_reviewers : "reviews"
    users ||--o{ decision_revisions : "authors_revision"
    users ||--o{ scenarios : "creates_scenario"

    projects ||--o{ project_members : "has"
    projects ||--o{ decisions : "contains"

    decisions ||--o{ assumptions : "relies_on"
    decisions ||--o{ alternatives : "evaluates"
    decisions ||--o{ decision_reviewers : "reviewed_by"
    decisions ||--o{ decision_revisions : "versioned_as"
    decisions ||--o{ scenarios : "branches_to"
    decisions ||--o{ decision_tags : "tagged_with"
    tags ||--o{ decision_tags : "categorizes"

    decisions ||--o{ decision_relationships : "originates_edge"
    decisions ||--o{ decision_relationships : "receives_edge"

    decisions ||--o{ decision_evidence_refs : "references_evidence"

    users {
        uuid id PK
        varchar email UK
        varchar password_hash
        varchar name
        varchar avatar_url
        user_role role
        boolean is_active
        timestamptz created_at
        timestamptz updated_at
    }

    refresh_tokens {
        uuid id PK
        varchar token_hash UK
        uuid user_id FK
        uuid family_id
        boolean revoked
        uuid replaced_by
        timestamptz expires_at
        timestamptz created_at
        timestamptz updated_at
    }

    projects {
        uuid id PK
        varchar slug UK
        varchar name
        text description
        varchar category
        project_status status
        int health_score
        uuid owner_id FK
        timestamptz created_at
        timestamptz updated_at
    }

    project_members {
        uuid id PK
        uuid project_id FK
        uuid user_id FK
        varchar role_title
        timestamptz joined_at
    }

    decisions {
        uuid id PK
        varchar code UK
        varchar title
        text description
        decision_category category
        decision_status status
        decision_priority priority
        int risk_score
        text reasoning
        text expected_outcome
        text actual_outcome
        uuid project_id FK
        uuid author_id FK
        timestamptz created_at
        timestamptz updated_at
    }

    assumptions {
        uuid id PK
        uuid decision_id FK
        text statement
        assumption_status status
        text validation_criteria
        timestamptz created_at
        timestamptz updated_at
    }

    alternatives {
        uuid id PK
        uuid decision_id FK
        varchar name
        text_array pros
        text_array cons
        text rejection_reason
        timestamptz created_at
    }

    decision_reviewers {
        uuid id PK
        uuid decision_id FK
        uuid user_id FK
        review_status status
        text feedback
        timestamptz reviewed_at
    }

    decision_relationships {
        uuid id PK
        uuid source_decision_id FK
        uuid target_decision_id FK
        relationship_type type
        text rationale
        float weight
        timestamptz created_at
    }

    decision_evidence_refs {
        uuid id PK
        uuid decision_id FK
        varchar mongo_evidence_id "MongoDB ObjectId"
        varchar checksum_sha256 "SHA-256 for Authoritative Ref Count"
        varchar reference_type
        int relevance_score
        timestamptz created_at
    }

    decision_revisions {
        uuid id PK
        uuid decision_id FK
        varchar version
        text change_summary
        jsonb snapshot
        jsonb reasoning_diff
        uuid author_id FK
        timestamptz created_at
    }

    scenarios {
        uuid id PK
        uuid decision_id FK
        varchar name
        text description
        varchar divergence_point
        int impact_score
        text risk_assessment
        varchar estimated_cost_change
        text_array pros
        text_array cons
        recommendation_level recommendation_level
        uuid created_by_id FK
        timestamptz created_at
    }

    tags {
        uuid id PK
        varchar name UK
        timestamptz created_at
    }

    decision_tags {
        uuid decision_id PK,FK
        uuid tag_id PK,FK
    }
```

---

## 2. Cross-Database Architecture & Data Flow

```mermaid
flowchart TD
    subgraph BrowserClient ["Frontend Client (Next.js 16)"]
        UI["Decision Dashboard / Graph / Vault"]
    end

    subgraph APIGateway ["Express API Gateway (:5000)"]
        Controller["DecisionController.getDecisionDetail()"]
        DecisionService["DecisionHydrationService"]
        PGRepo["PostgresDecisionRepository (Prisma)"]
        MongoRepo["MongoEvidenceRepository (Mongoose)"]
        StorageService["LocalFileStorageService (IFileStorageService)"]
    end

    subgraph RelationalDB ["PostgreSQL 16"]
        PG_Decisions[("Table: decisions")]
        PG_Edges[("Table: decision_relationships")]
        PG_Assumptions[("Table: assumptions")]
        PG_Refs[("Table: decision_evidence_refs")]
        PG_Tokens[("Table: refresh_tokens")]
    end

    subgraph LocalStorage ["Local Filesystem (Dev)"]
        DiskFiles[("storage/evidence/<br/>Binary PDFs, CSVs")]
    end

    subgraph DocumentDB ["MongoDB 8.0"]
        MG_Evidence[("Collection: evidence_documents<br/>Metadata, SHA-256, Extracted Text")]
        MG_Runs[("Collection: ai_agent_runs")]
        MG_Leases[("Collection: checksum_leases<br/>Distributed Leases & Fencing Tokens")]
    end

    UI -->|1. GET /api/decisions/:id| Controller
    Controller --> DecisionService
    DecisionService -->|2. Fetch Relational State| PGRepo
    PGRepo --> PG_Decisions
    PGRepo --> PG_Edges
    PGRepo --> PG_Assumptions
    PGRepo --> PG_Refs
    PG_Refs -.->|Returns mongo_evidence_ids & checksum_sha256| PGRepo
    PGRepo -->> DecisionService: Relational Decision Graph

    DecisionService -->|3. Batch Query Documents by ObjectIds| MongoRepo
    MongoRepo --> MG_Evidence
    MongoRepo --> MG_Runs
    MongoRepo -->> DecisionService: BSON Evidentiary Payloads

    DecisionService -->|4. Hydrate Composite Domain Object| Controller
    Controller -->> UI: 200 OK (Unified Decision Dossier)

    StorageService --> DiskFiles
    PG_Refs <-.->|Cross-DB Checksum Bridge| MG_Leases
```

### 2.1 The Cross-Database Checksum Bridge (`checksum_sha256`)
In addition to the `mongo_evidence_id` foreign key bridge, CAUSECHAIN establishes a second, critical cross-database coordination bridge via the cryptographic **SHA-256 Checksum** (`checksum_sha256`):
- **PostgreSQL**: `decision_evidence_refs.checksum_sha256` indexed via B-Tree (`@@index([checksumSha256])`) provides authoritative, sub-millisecond reference counting.
- **MongoDB**: `checksum_leases.checksum_sha256` (unique index) enforces atomic distributed mutual exclusion and fencing token increments ($F+1$) across concurrent upload, deletion, quarantine, purge, and reconciliation workers.
- **Filesystem**: File naming (`storage/evidence/{projectId}/{checksumSha256}.{ext}`) guarantees content-addressable deduplication.

---

## 3. Causal Directed Graph (Self-Referencing Adjacency Table)

CAUSECHAIN models decision causality through the `decision_relationships` table. This serves as an adjacency list connecting decisions into a Directed Acyclic Graph (DAG) with typed edges:
- `SUPPORTS`: Upstream decision provides architectural foundation.
- `CONTRADICTS`: Two decisions present incompatible assumptions or constraints (e.g. `DEC-112` vs. `EV-4` / `DEC-104`).
- `DEPENDS_ON`: Strict functional or sequence dependency.
- `LEADS_TO`: Direct causal downstream evolution or consequence.
- `ALTERNATIVE_TO`: Evaluated counterfactual path.

### 3.1 Recursive SQL CTE for Downstream Blast Radius Traversal
When an architectural decision is modified or revoked, engineers must determine its full **downstream consequence blast radius**. The self-referencing adjacency structure supports recursive SQL Common Table Expressions (CTEs):

```sql
-- Excavate all downstream decisions impacted by DEC-104 (UUID: a0eebc99-...)
WITH RECURSIVE DownstreamBlastRadius AS (
    -- Anchor member: immediate outgoing edges from origin decision
    SELECT 
        dr.id AS edge_id,
        dr.source_decision_id,
        dr.target_decision_id,
        dr.type AS relationship_type,
        1 AS depth,
        ARRAY[dr.source_decision_id] AS path
    FROM decision_relationships dr
    WHERE dr.source_decision_id = 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11'

    UNION ALL

    -- Recursive member: follow outgoing edges from downstream targets
    SELECT 
        next_dr.id AS edge_id,
        next_dr.source_decision_id,
        next_dr.target_decision_id,
        next_dr.type AS relationship_type,
        dbr.depth + 1,
        dbr.path || next_dr.source_decision_id
    FROM decision_relationships next_dr
    INNER JOIN DownstreamBlastRadius dbr 
        ON next_dr.source_decision_id = dbr.target_decision_id
    -- Prevent cyclic infinite recursion
    WHERE NOT next_dr.target_decision_id = ANY(dbr.path)
      AND dbr.depth < 10
)
SELECT 
    dbr.depth,
    dbr.relationship_type,
    target.code AS target_code,
    target.title AS target_title,
    target.status AS target_status,
    target.risk_score AS target_risk
FROM DownstreamBlastRadius dbr
JOIN decisions target ON target.id = dbr.target_decision_id
ORDER BY dbr.depth ASC;
```

---

## 4. SQL Multi-Table Join Patterns

### 4.1 Decision Dossier Query (Prisma / SQL)
Fetching a complete architectural decision record with its project boundary, author profile, assumptions, alternatives, reviewers, and version count in a single round-trip:

```sql
SELECT 
    d.id AS decision_id,
    d.code,
    d.title,
    d.category,
    d.status,
    d.priority,
    d.risk_score,
    p.name AS project_name,
    p.slug AS project_slug,
    author.name AS author_name,
    author.email AS author_email,
    COALESCE(json_agg(DISTINCT a.*) FILTER (WHERE a.id IS NOT NULL), '[]') AS assumptions,
    COALESCE(json_agg(DISTINCT alt.*) FILTER (WHERE alt.id IS NOT NULL), '[]') AS alternatives,
    COALESCE(json_agg(DISTINCT r.*) FILTER (WHERE r.id IS NOT NULL), '[]') AS reviewers,
    COUNT(DISTINCT rev.id) AS total_revisions
FROM decisions d
JOIN projects p ON p.id = d.project_id
JOIN users author ON author.id = d.author_id
LEFT JOIN assumptions a ON a.decision_id = d.id
LEFT JOIN alternatives alt ON alt.decision_id = d.id
LEFT JOIN decision_reviewers r ON r.decision_id = d.id
LEFT JOIN decision_revisions rev ON rev.decision_id = d.id
WHERE d.id = 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11'
GROUP BY d.id, p.id, author.id;
```

---

## 5. Idempotent Ingestion & Hydration Protocol

### 5.1 7-Step Evidence Ingestion Flow & Explicit Failure Boundaries

```
[Client Upload] 
      │
      ▼
(Step 1) Validate MIME magic bytes & 50MB ceiling
(Step 2) Compute SHA-256 (Deduplication check)
(Step 3) Write physical file (Skip if shared duplicate exists)
(Step 4) Insert MongoDB doc (ingestion_status = 'staged')
══════════════════════════════════════════════════════════════════════════
  PRE-COMMIT BOUNDARY: Failures here trigger compensating rollback.
  Newly created disk files deleted; staged MongoDB record deleted.
  Shared deduplicated files are strictly preserved.
══════════════════════════════════════════════════════════════════════════
(Step 5) COMMIT PostgreSQL decision_evidence_refs (Authoritative Reference)
══════════════════════════════════════════════════════════════════════════
  POST-COMMIT BOUNDARY: Point of No Return. Forward Recovery ONLY.
  NEVER delete physical file; NEVER delete MongoDB record.
══════════════════════════════════════════════════════════════════════════
(Step 6) Idempotently promote MongoDB doc (ingestion_status = 'active')
(Step 7) EvidenceReconciliationJob (Self-heals pending promotions & flags)
```

#### Pre-Commit Failure Handling (Steps 1–4)
- If local file write fails (Step 3): Abort, return `500 File Storage Error`.
- If MongoDB staged insert fails (Step 4): Unlink newly written file (only if not shared via deduplication), return `500 Database Error`.
- If PostgreSQL transaction fails (Step 5): PostgreSQL automatically rolls back. Compensating action deletes staged MongoDB record and unlinks newly created physical file (if not shared). Return `500 Transaction Error`.

#### Post-Commit Failure Handling (Step 6)
- **The PostgreSQL commit is authoritative.** The relational record officially points to `mongo_evidence_id`.
- **Golden Rule:** **NEVER delete the physical file and NEVER delete the MongoDB document.** Deleting either produces an invalid dangling reference and silent evidence data loss.
- If MongoDB promotion times out or fails:
  - Immediate in-memory retry executes up to 3 times with jittered backoff.
  - The document remains safely stored in MongoDB as `ingestion_status: 'staged'`.
  - The client response succeeds (`201 Created`) with `"sync_status": "promotion_pending"`.
  - The background reconciliation job guarantees forward promotion to `active`.

#### 3-Condition Background Reconciliation (`EvidenceReconciliationJob`)
1. **Staged MongoDB Document WITH Committed PostgreSQL Reference:** Automatically and idempotently promoted to `ingestion_status: 'active'`.
2. **Staged MongoDB Document WITHOUT Committed PostgreSQL Reference (> 15m old):** 
   - Queries PostgreSQL table `decision_evidence_refs` for `checksum_sha256 = :checksum`. **PostgreSQL is the sole ACID-authoritative source for committed references.** MongoDB staged documents are strictly excluded.
   - If PostgreSQL committed reference count > 0: **Preserves the physical file** (shared deduplicated file). Deletes only the orphaned staged MongoDB record.
   - If PostgreSQL committed reference count == 0: Enters the **Safe Two-Phase Quarantine Deletion Protocol** (atomic move to `.quarantine/`, 24-hour cooling window, final PostgreSQL re-verification check). Unlinking occurs ONLY if committed references remain zero after the cooling period.
   - Deletes the orphaned staged MongoDB record.
3. **Committed PostgreSQL Reference Points to Missing MongoDB Document:**
   - **Zero Silent Loss:** The PostgreSQL record is **never silently deleted**.
   - Triggers `CRITICAL_DATA_INTEGRITY_ALERT` and flags reference as `dangling_unresolved` for administrative recovery.

#### Reconciliation Job Safeguards & Failure Alerting
- **Stateless Sweeps Across Restarts:** The reconciliation daemon derives all tasks dynamically from PostgreSQL and MongoDB queries. A backend restart or crash does not cause state loss.
- **Stalled Reconciliation Alarm:** If auto-promotion fails across 5 consecutive sweeps (25 minutes), emits `WARN_EVIDENCE_RECONCILIATION_STALLED` and flags document `ingestion_status: 'failed_recovery'`. Raw file is preserved indefinitely.
- **Non-Destructive Preservation:** If any query encounters database timeouts or errors, all files and records are preserved without deletion. Operations defer safely to the next scheduled interval.

### 5.2 Hydration Step-by-Step Flow
1. **Relational Request:** Client invokes `GET /api/decisions/:id`.
2. **PostgreSQL Fetch:** Prisma executes the dossier query above, returning the decision along with its `decision_evidence_refs` records containing `mongo_evidence_id` strings.
3. **MongoDB Batch Read:** Backend service queries MongoDB in a single round-trip:
   ```typescript
   const objectIds = decision.evidenceRefs.map(ref => new Types.ObjectId(ref.mongoEvidenceId));
   const evidenceDocs = await EvidenceModel.find({ _id: { $in: objectIds }, ingestion_status: 'active' })
     .select('title file_name type verification_status confidence_score summary storage_path')
     .lean();
   ```
4. **Composite Merging:** Backend constructs the final client payload by merging the relational decision structure with the MongoDB evidence summaries.
5. **Client Delivery:** Frontend receives the uniform, strongly typed response matching the Next.js `Decision` interface.
