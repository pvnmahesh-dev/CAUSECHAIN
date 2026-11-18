# CAUSECHAIN – RESTful API Resource Specifications

## 1. Architectural Principles & Standard Conventions

All CAUSECHAIN RESTful API endpoints adhere to the following standards:

1. **Base URL:** `/api`
2. **Data Format:** JSON (`application/json`) for requests and responses. Multipart form-data for evidence uploads.
3. **Response Envelopes:**
   - **Success (2xx):**
     ```json
     {
       "success": true,
       "data": { ... },
       "meta": { "total": 42, "page": 1, "limit": 20 }
     }
     ```
   - **Error (4xx / 5xx):** Handled uniformly by `middleware/errorHandler.ts`:
     ```json
     {
       "success": false,
       "error": {
         "code": "VALIDATION_FAILED",
         "message": "The decision title must not exceed 255 characters.",
         "details": [{ "field": "title", "issue": "String too long" }],
         "timestamp": "2026-11-16T12:00:00.000Z"
       }
     }
     ```
4. **Authentication & Session Tokens:** Bearer JWT access token in `Authorization: Bearer <token>` header (15m expiry). Long-lived refresh tokens (7 days) stored in PostgreSQL table `refresh_tokens` and transmitted via HTTP-only, Secure `SameSite=Strict` cookies. **No Redis dependency required.**

---

## 2. API Resource Map

```
/api
├── /auth
│   ├── POST   /register             # Register a new engineering identity
│   ├── POST   /login                # Authenticate and receive JWT tokens
│   ├── POST   /refresh              # Rotate and exchange refresh token (Postgres backed)
│   ├── POST   /logout               # Invalidate session (revoke in Postgres)
│   └── GET    /me                   # Return active user profile & roles
├── /users
│   ├── GET    /                     # List organization directory
│   ├── GET    /:id                  # Retrieve specific user profile
│   └── PATCH  /:id                  # Update user preferences/avatar
├── /projects
│   ├── GET    /                     # List workspaces with derived counts
│   ├── POST   /                     # Initialize a new workspace
│   ├── GET    /:id                  # Get workspace details & health score
│   ├── PATCH  /:id                  # Update workspace boundaries
│   ├── DELETE /:id                  # Archive workspace
│   └── POST   /:id/members          # Add workspace collaborator
├── /decisions
│   ├── GET    /                     # Search & filter ADRs (status, project)
│   ├── POST   /                     # Record new architectural decision
│   ├── GET    /:id                  # Hydrated decision dossier (PG + Mongo)
│   ├── PATCH  /:id                  # Update decision attributes / status
│   ├── DELETE /:id                  # Soft-delete / archive decision
│   ├── POST   /:id/assumptions      # Add assumption to decision
│   ├── POST   /:id/alternatives     # Add rejected alternative
│   └── POST   /:id/reviewers        # Assign reviewer to decision
├── /evidence
│   ├── GET    /                     # List evidence artifacts (with status filter)
│   ├── POST   /upload               # 7-Step idempotent upload & link
│   ├── GET    /:id                  # Retrieve extracted evidence details
│   ├── POST   /:id/link             # Link evidence artifact to a decision
│   └── DELETE /:id                  # Mark evidence artifact as archived
├── /relationships
│   ├── GET    /graph                # Fetch causal graph nodes & edges for workspace
│   ├── POST   /                     # Create causal relationship edge
│   └── DELETE /:id                  # Sever relationship edge
├── /revisions
│   ├── GET    /decision/:decisionId # List revision timeline for decision
│   ├── GET    /:id                  # Get specific snapshot & reasoning diff
│   └── POST   /decision/:decisionId # Commit new version revision
├── /scenarios
│   ├── GET    /decision/:decisionId # List What-If scenarios for decision
│   ├── POST   /decision/:decisionId # Create counterfactual branch
│   └── GET    /:id                  # Inspect scenario tradeoff matrix
└── /ai (Design Specification - Implementation in Phase 4)
    ├── POST   /deliberation         # Trigger multi-agent council deliberation
    ├── GET    /deliberation/:id     # Poll / fetch council session findings
    └── POST   /contradiction-check  # Cross-check decision against post-mortems
```

---

## 3. Endpoint Specifications

### 3.1 Authentication & User Identity (`/api/auth`)

#### `POST /api/auth/register`
- **Access:** Public
- **Request Body:**
  ```json
  {
    "email": "elena.rostova@causechain.internal",
    "password": "SecurePassword123!",
    "name": "Elena Rostova",
    "role": "ARCHITECT"
  }
  ```
- **Response (201 Created):**
  ```json
  {
    "success": true,
    "data": {
      "user": {
        "id": "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
        "email": "elena.rostova@causechain.internal",
        "name": "Elena Rostova",
        "role": "ARCHITECT"
      },
      "accessToken": "eyJhbGciOi..."
    }
  }
  ```

#### `POST /api/auth/login`
- **Access:** Public
- **Request Body:**
  ```json
  {
    "email": "elena.rostova@causechain.internal",
    "password": "SecurePassword123!"
  }
  ```
- **Response (200 OK):**
  ```json
  {
    "success": true,
    "data": {
      "user": {
        "id": "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
        "email": "elena.rostova@causechain.internal",
        "name": "Elena Rostova",
        "role": "ARCHITECT"
      },
      "accessToken": "eyJhbGciOi..."
    }
  }
  ```
- **Headers:** Sets `refreshToken` as an `HttpOnly`, `Secure`, `SameSite=Strict` cookie linked to a new row in PostgreSQL table `refresh_tokens`.

#### `POST /api/auth/refresh`
- **Access:** Public (requires valid `refreshToken` cookie)
- **Security & Atomic Rotation Protocol:**
  1. Computes SHA-256 digest of incoming raw cookie token: `tokenHash = sha256(rawCookieToken)`.
  2. **Atomic Conditional Consumption (Compare-And-Swap / CAS):** Executes an atomic conditional update in PostgreSQL:
     ```sql
     UPDATE refresh_tokens
     SET revoked = true, replaced_by = :newChildTokenId, updated_at = NOW()
     WHERE token_hash = :tokenHash AND revoked = false AND expires_at > NOW()
     RETURNING id, family_id, user_id;
     ```
  3. **Winning Request Path (`rowCount === 1`):**
     - Inside an atomic transaction (`prisma.$transaction`), inserts the new replacement child token (`token_hash = :newChildTokenHash`, `family_id = :familyId`, `expires_at = NOW() + 7 days`).
     - Issues a new short-lived JWT access token (15m).
     - Returns `200 OK` with the new access token and rotated `refreshToken` cookie.
  4. **Concurrent or Replay Request Path (`rowCount === 0`):**
     - Queries PostgreSQL: `SELECT id, family_id, user_id, revoked, replaced_by, updated_at, expires_at FROM refresh_tokens WHERE token_hash = :tokenHash;`
     - If record not found or expired (`expires_at <= NOW()`): Returns `401 Unauthorized`.
     - If record exists and `revoked == true`:
       - **Concurrency Grace Window Check (Legitimate Multi-Tab Race):**
         If `updated_at >= NOW() - INTERVAL '10 seconds'`:
         Multiple browser tabs issued refresh requests simultaneously. The token was legitimately rotated moments ago.
         Query the active replacement child token (`WHERE id = :replacedBy AND revoked = false`) and return `200 OK` with a valid access token and updated cookie without revoking the token family.
       - **Confirmed Replay Attack (Outside Grace Window):**
         If `updated_at < NOW() - INTERVAL '10 seconds'`:
         An old, consumed token is being replayed.
         Immediately revoke **ALL tokens in that family**:
         ```sql
         UPDATE refresh_tokens SET revoked = true, updated_at = NOW() WHERE family_id = :familyId;
         ```
         Logs critical security event: `SECURITY_ALERT_REFRESH_TOKEN_REUSE_DETECTED`.
         Returns `401 Unauthorized` and clears client cookie.
- **Response (200 OK):**
  ```json
  {
    "success": true,
    "data": {
      "accessToken": "eyJhbGciOi..."
    }
  }
  ```
- **Headers:** Sets new rotated `refreshToken` cookie.

#### `POST /api/auth/logout`
- **Access:** Authenticated
- **Behavior:** Hashes the incoming cookie token, marks it in PostgreSQL as `revoked = true`, and clears the cookie.
- **Response (200 OK):**
  ```json
  {
    "success": true,
    "data": { "message": "Successfully logged out" }
  }
  ```

---

### 3.2 Architectural Decisions (`/api/decisions`)

#### `GET /api/decisions`
- **Access:** Authenticated (Any Role)
- **Query Parameters:**
  - `projectId` (string, optional): Filter by workspace UUID.
  - `status` (string, optional): Filter by `draft`, `under-review`, `approved`, `contested`.
  - `category` (string, optional): Filter by domain category.
  - `search` (string, optional): Text match on title, code, reasoning.
  - `sortBy` (string, optional): `date`, `risk`, `priority`.
  - `page` (number, default 1), `limit` (number, default 20).
- **Response (200 OK):**
  ```json
  {
    "success": true,
    "data": [
      {
        "id": "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
        "code": "DEC-104",
        "title": "Adopt pgvector over Pinecone for Multi-Tenant Semantic Audit Search",
        "category": "architecture",
        "status": "approved",
        "priority": "critical",
        "riskScore": 28,
        "owner": {
          "id": "c2eebc99-9c0b-4ef8-bb6d-6bb9bd380a33",
          "name": "Elena Rostova",
          "avatar": "https://..."
        },
        "projectId": "b1eebc99-9c0b-4ef8-bb6d-6bb9bd380a22",
        "projectName": "Core Ledger Vector Migration",
        "assumptionsCount": 3,
        "evidenceCount": 2,
        "createdAt": "2026-10-14T14:00:00Z",
        "updatedAt": "2026-11-02T16:42:00Z"
      }
    ],
    "meta": { "total": 8, "page": 1, "limit": 20 }
  }
  ```

#### `POST /api/decisions`
- **Access:** Authenticated (`ADMIN`, `ARCHITECT`)
- **Request Body:**
  ```json
  {
    "code": "DEC-120",
    "title": "HNSW Index Partitioning Strategy for Historical Ledger Shards",
    "description": "Partition monthly transaction ledger tables with dedicated pgvector HNSW indices.",
    "category": "architecture",
    "priority": "medium",
    "projectId": "b1eebc99-9c0b-4ef8-bb6d-6bb9bd380a22",
    "reasoning": "Declarative table partitioning bounds per-table index memory footprint.",
    "expectedOutcome": "Bounded memory footprint under 8GB RAM per shard with zero downtime maintenance.",
    "assumptions": [
      "Monthly transaction volume does not exceed 12 million ledger records."
    ],
    "alternatives": [
      {
        "name": "Single Monolithic Table with Partial Indices",
        "pros": ["Simpler DDL schema management"],
        "cons": ["Autovacuum degrades query throughput across entire table"],
        "rejectionReason": "Autovacuum lock contention violates availability SLA."
      }
    ]
  }
  ```
- **Response (201 Created):** Full newly minted Decision record.

#### `GET /api/decisions/:id`
- **Access:** Authenticated (Any Role)
- **Response (200 OK):**
  Unified hydrated decision record with PostgreSQL relational structure and MongoDB evidence documents.
  ```json
  {
    "success": true,
    "data": {
      "id": "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
      "code": "DEC-104",
      "title": "Adopt pgvector over Pinecone for Multi-Tenant Semantic Audit Search",
      "description": "Decided to leverage PostgreSQL 16 with pgvector extension...",
      "category": "architecture",
      "status": "approved",
      "priority": "critical",
      "riskScore": 28,
      "reasoning": "On-premise zero-egress compliance mandated all forensic vector representations reside inside VPC...",
      "expectedOutcome": "Zero data egress violations, < 10ms semantic retrieval across 10 years of audit history...",
      "actualOutcome": "Validated in staging: p99 latency is 6.1ms, vacuum maintenance automated without read locks.",
      "project": {
        "id": "b1eebc99-9c0b-4ef8-bb6d-6bb9bd380a22",
        "name": "Core Ledger Vector Migration"
      },
      "author": {
        "name": "Elena Rostova",
        "role": "Staff Eng"
      },
      "assumptions": [
        { "id": "uuid-1", "statement": "Postgres write IOPS headroom remains >= 35%.", "status": "valid" }
      ],
      "alternatives": [
        {
          "name": "Managed Pinecone SaaS",
          "pros": ["Zero maintenance"],
          "cons": ["Egress violation"],
          "rejectionReason": "Failed compliance review"
        }
      ],
      "reviewers": [
        { "name": "Sarah Chen", "status": "approved", "reviewedAt": "2026-11-01T10:00:00Z" }
      ],
      "evidence": [
        {
          "id": "6738b5cf6e1d4a0012a4b891",
          "title": "PostgreSQL 16 HNSW vs Pinecone Benchmark Suite Results",
          "fileName": "benchmark_pgvector_hnsw_v16.pdf",
          "status": "verified",
          "confidenceScore": 98,
          "summary": "25,000 concurrent vector kNN queries across 4M vectors...",
          "storagePath": "storage/evidence/proj-1/benchmark_pgvector_hnsw_v16_8f9a2.pdf"
        }
      ],
      "revisionCount": 4
    }
  }
  ```

---

### 3.3 Evidence Vault (`/api/evidence`)

#### `POST /api/evidence/upload`
- **Access:** Authenticated (`ADMIN`, `ARCHITECT`, `REVIEWER`)
- **Headers:** `Content-Type: multipart/form-data`
- **Form Data:**
  - `file`: Binary file (PDF, CSV, JSON, Markdown; max 50MB).
  - `title`: String.
  - `type`: Enum (`benchmark`, `security_audit`, `metrics_snapshot`, etc.).
  - `projectId`: UUID.
  - `linkedDecisionId`: UUID (optional).
  - `summary`: String.
- **Processing Logic (7-Step Idempotent Ingestion & Failure Boundaries):**
  1. **Validation:** Validates file size (<= 50MB) and MIME magic bytes.
  2. **Checksum & Deduplication:** Computes SHA-256 hash. If an artifact with this checksum already exists, re-uses its `storage_path` without writing a duplicate file.
  3. **Local Storage Write:** Writes binary payload to `storage/evidence/{projectId}/{hash}.pdf` (skipped if shared duplicate exists).
  4. **Staged MongoDB Insert:** Creates `evidence_documents` record tagged with `ingestion_status: 'staged'`.
  -- PRE-COMMIT BOUNDARY: Failures in steps 1-4 trigger compensating rollback (delete newly written file if not shared, delete staged doc). --
  5. **PostgreSQL Commit (Authoritative):** Inserts `decision_evidence_refs` in PostgreSQL (recording `checksum_sha256`). Once committed, the relational reference is permanent. PostgreSQL is the sole authoritative source for committed references (`COUNT(*) FROM decision_evidence_refs WHERE checksum_sha256 = :hash`).
  -- POST-COMMIT BOUNDARY: Point of No Return. Forward Recovery ONLY. NEVER delete physical file or MongoDB record. --
  6. **MongoDB Promotion:** Idempotently updates MongoDB document to `ingestion_status: 'active'`. If this step fails, service retries 3 times, preserves file and doc, and returns `201 Created` with `"sync_status": "promotion_pending"`.
  7. **Reconciliation & Janitor Safety:** Background `EvidenceReconciliationJob` heals pending promotions, alerts on missing documents, and enforces the Safe Two-Phase Quarantine Deletion Protocol for unreferenced files.
- **Response (201 Created):**
  ```json
  {
    "success": true,
    "data": {
      "id": "6738b5cf6e1d4a0012a4b895",
      "title": "Ledger Partition Vacuum Benchmark",
      "fileName": "ledger_partition_hnsw_benchmark.pdf",
      "fileSize": "3.6 MB",
      "checksumSha256": "8a72b...",
      "verificationStatus": "verified",
      "ingestionStatus": "active",
      "syncStatus": "synced",
      "confidenceScore": 97
    }
  }
  ```

---

### 3.4 Causal Graph Relationships (`/api/relationships`)

#### `GET /api/relationships/graph`
- **Access:** Authenticated (Any Role)
- **Query Parameters:** `projectId` (required).
- **Response (200 OK):**
  ```json
  {
    "success": true,
    "data": {
      "nodes": [
        { "id": "dec-104", "type": "decision", "label": "DEC-104: pgvector over Pinecone", "status": "approved" },
        { "id": "ev-1", "type": "evidence", "label": "EV-1: HNSW 4.2ms Benchmark", "status": "verified" }
      ],
      "edges": [
        { "id": "e-1", "source": "ev-1", "target": "dec-104", "type": "supports", "label": "supports" }
      ]
    }
  }
  ```

#### `POST /api/relationships`
- **Access:** Authenticated (`ADMIN`, `ARCHITECT`)
- **Request Body:**
  ```json
  {
    "sourceDecisionId": "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
    "targetDecisionId": "f5eebc99-9c0b-4ef8-bb6d-6bb9bd380a66",
    "type": "CONTRADICTS",
    "rationale": "DEC-112 cursor polling invalidates real-time ledger audit SLAs mandated by DEC-104."
  }
  ```
- **Response (201 Created):** Newly created relationship edge.

---

### 3.5 AI Decision Council (`/api/ai`) – Specification for Phase 4

#### `POST /api/ai/deliberation`
- **Access:** Authenticated (`ADMIN`, `ARCHITECT`)
- **Execution:** Scheduled for Phase 4 with Google Gemini API integration.
- **Request Body:**
  ```json
  {
    "decisionId": "f5eebc99-9c0b-4ef8-bb6d-6bb9bd380a66",
    "prompt": "Evaluate proposal to migrate Mongo cursor sync into batch mode and replace Kafka cluster."
  }
  ```
- **Response (202 Accepted):**
  ```json
  {
    "success": true,
    "data": {
      "sessionId": "COUNCIL-SESS-2026-11-04",
      "status": "in_progress",
      "estimatedDurationMs": 4000
    }
  }
  ```

---

## 4. Security & Data Integrity Architecture

### 4.1 Password Hashing Strategy
- Passwords hashed using **Argon2id** (memory cost: 65,536 KB, iteration count: 3, parallelism: 4).
- Salts are cryptographically random (16 bytes per user) generated via `crypto.randomBytes`.

### 4.2 PostgreSQL-Backed JWT Session Architecture & Concurrency Safeguards (Zero-Redis Pattern)
- **Access Token:** Short-lived (15 minutes). Signed with `HS256` or `RS256` using `JWT_SECRET`. Contains `sub: userId`, `role`, and `exp`.
- **Token Hashing Rather Than Plaintext:** Refresh tokens are 256-bit cryptographically secure random values (`crypto.randomBytes(32).toString('hex')`). Only the SHA-256 digest is stored in PostgreSQL table `refresh_tokens(token_hash)` with a strict `@unique` database constraint.
- **Atomic Conditional Rotation (Compare-And-Swap / CAS):** Rotation executes an atomic conditional update (`UPDATE refresh_tokens SET revoked = true, replaced_by = :newId, updated_at = NOW() WHERE token_hash = :hash AND revoked = false AND expires_at > NOW() RETURNING id, family_id, user_id`). Exactly one concurrent request succeeds (`rowCount === 1`). The winner transactionally creates the replacement child token.
- **Concurrency Grace Window (Multi-Tab Protection):** When concurrent browser tabs trigger simultaneous refreshes (`rowCount === 0`), the server inspects `updated_at`. If rotated within a 10-second grace window, the request is recognized as a legitimate concurrent tab race and served with the active replacement token without penalizing the user.
- **Automatic Token Reuse Detection (Replay Attack Defense):** If a revoked token is presented outside the 10-second grace window, a replay attack is confirmed. The system immediately revokes **ALL active tokens in that `family_id`**, terminates all user sessions, and logs `SECURITY_ALERT_REFRESH_TOKEN_REUSE_DETECTED`.
- **Explicit Revocation & Janitor Expiry:** Revoked on logout or password change. Tokens carry explicit `expires_at` (7 days) and expired records are purged periodically by a stateless janitor query.
- **Zero Redis Dependency:** Full enterprise session protection achieved purely through PostgreSQL relational transactions.

### 4.3 Role-Based Access Control (RBAC) Matrix

| Action / Resource | VIEWER | REVIEWER | ARCHITECT | ADMIN |
| :--- | :---: | :---: | :---: | :---: |
| View Decisions & Graph | ✓ | ✓ | ✓ | ✓ |
| View Evidence & Telemetry | ✓ | ✓ | ✓ | ✓ |
| Record New Decision | ✗ | ✗ | ✓ | ✓ |
| Edit Authored Decision | ✗ | ✗ | ✓ | ✓ |
| Submit Formal Review | ✗ | ✓ | ✓ | ✓ |
| Upload Evidence Artifact | ✗ | ✓ | ✓ | ✓ |
| Create Causal Edges | ✗ | ✗ | ✓ | ✓ |
| Run AI Deliberation | ✗ | ✗ | ✓ | ✓ |
| Manage Workspace Collaborators | ✗ | ✗ | ✗ | ✓ |
| Delete/Archive Resources | ✗ | ✗ | ✗ | ✓ |

### 4.4 Input Validation Pipeline
- Built using **Zod** schema validation middleware before controller invocation.
- Rejects unexpected fields (`strip()`), validates UUID formats, sanitizes HTML/script tags from markdown text, and bounds text inputs to prevent memory exhaustion.

### 4.5 File Upload Hardening
- **MIME Validation:** Validated via binary magic number inspection, not file extension.
- **Storage Isolation:** Uploads write to `storage/evidence/{projectId}/` with random UUID file suffixes to prevent path traversal attacks.
- **Cryptographic Checksums:** `SHA-256` hash computed during stream ingestion to prevent duplicate artifact poisoning and ensure tamper evidence.
- **Size Limitation:** Hard ceiling enforced at 50MB per upload via Multer stream limits.

### 4.6 Rate Limiting Strategy
- Standard API endpoints: 100 requests per minute per IP via `express-rate-limit`.
- Authentication endpoints (`/api/auth/login`): 5 attempts per 15 minutes per IP.
- AI Council deliberation (`/api/ai/deliberation`): 10 runs per hour per project to prevent token budget exhaustion.
