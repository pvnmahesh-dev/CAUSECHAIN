# CAUSECHAIN — High-Level Design (HLD)

**Document Version:** 1.0  
**Last Verified Against Codebase:** 2026-12-02 (`ui/arcade-redesign` @ `62cb4b4`)  
**Companion Documents:** [LLD.md](./LLD.md) (Low-Level Design) · [PRD.md](./PRD.md) (Product Requirements Document)

---

## 1. Project Overview & Architectural Objectives

**CAUSECHAIN** (*"The AI Decision Archaeologist"*) is an enterprise decision-intelligence and Architectural Decision Record (ADR) platform designed to trace the causal chain connecting engineering decisions, empirical evidence, underlying assumptions, counterfactual scenarios, and downstream organizational outcomes.

### Core Architectural Objectives
1. **Strict Multi-Tenant Workspace Isolation:** Every project workspace acts as a hard authorization and data-scoping boundary enforced both in PostgreSQL project membership queries and via server-derived RBAC context—never via JWT claims or client-supplied identity fields.
2. **Polyglot Persistence with Single Source of Truth:** Relational governance and authoritative ACID state live in PostgreSQL 16 (via Prisma 7 + `@prisma/adapter-pg`), immutable binary evidence/audit/deliberation dossiers reside in MongoDB 8.0, semantic embeddings are co-located in PostgreSQL via `pgvector`, and large binary evidence artifacts are stored in durable local storage or Cloudflare R2.
3. **Fail-Closed Security Posture:** Argon2id password hashing, strict HS256 short-lived access tokens held exclusively in JS memory on the browser, Compare-And-Swap (CAS) rotating `HttpOnly` refresh cookies with family-level reuse revocation, Google OAuth 2.0 PKCE + AES-256-GCM binding cookies, Origin/Referer CSRF validation, strict `TRUST_PROXY` validation, and zero unverified secrets in logs.
4. **Resilient Multi-Agent AI Orchestration:** A 4-agent Gemini AI Council (`Chronos`, `Veritas`, `Sentron`, `Athena`) combining parallel and sequential reasoning stages, prompt-injection sanitization with random nonce delimiters, real-time Server-Sent Events (SSE) + Socket.IO progress streaming, and cryptographic SHA-256 consensus integrity hashing.
5. **Production-Safe Environment Separation:** Strict environment invariants (`NODE_ENV`, `APP_ENV`, `STAGING_PROFILE`) disabling non-production routes (`/api/auth-test`, `/api/rbac-test`), forbidding mock AI providers in production, enforcing SSL/TLS (`sslmode=verify-full`) for direct migrations, and supporting staged infrastructure profiles (`option_c_deferred_mongo`).

---

## 2. System Context & Architecture Overview

CAUSECHAIN operates as a decoupled full-stack web platform backed by polyglot databases, local/cloud object storage, and external SaaS providers (Google Gemini, Google OAuth 2.0, Razorpay).

```mermaid
flowchart TB
    subgraph Client["Client Browser (Next.js 16 + React 19)"]
        UI["Hallmark Arcade Workspace UI\n(14 App Router Routes)"]
        AuthClient["In-Memory JWT + BroadcastChannel\nRefresh Coordinator"]
        WSClient["Socket.IO Client\n(Auth Handshake + Sync)"]
    end

    subgraph Backend["CAUSECHAIN API Server (Express + TypeScript, Port 5000)"]
        HTTP["Security & API Pipeline\n(Helmet, CORS, Auth, RBAC, CSRF, Rate Limit)"]
        Domain["Domain Controllers & Services\n(Projects, ADRs, Graph, Scenarios, Billing, Backup)"]
        AICouncil["AI Council Orchestrator\n(Chronos, Veritas, Sentron, Athena, RAG)"]
        Outbox["Transactional Outbox Relay\n+ Socket.IO Realtime Server (/socket.io)"]
        Jobs["Background Daemons\n(Evidence Reconciliation / Backup Scheduler)"]
    end

    subgraph Data["Polyglot Storage Tier"]
        PG["PostgreSQL 16 + pgvector 0.8.0\n(24 Prisma Models + vector(768) HNSW)"]
        Mongo["MongoDB 8.0\n(6 Mongoose Collections)"]
        ObjStore["Evidence Object Store\n(Local FS + Named Pipe/Unix Locks OR Cloudflare R2)"]
        Cache["Optional Cache Tier\n(Custom RESP Redis / In-Memory Fallback)"]
    end

    subgraph External["External Services"]
        Gemini["Google Gemini API\n(@google/genai)"]
        GoogleOAuth["Google OAuth 2.0\n(OIDC + PKCE S256)"]
        Razorpay["Razorpay API & Webhooks\n(Subscriptions & Checkout)"]
    end

    UI --> AuthClient -->|"HTTPS JSON / Multipart / SSE\nBearer JWT + HttpOnly Cookie"| HTTP
    UI --> WSClient -->|"WSS / Socket.IO (/socket.io)"| Outbox
    HTTP --> Domain
    HTTP --> AICouncil
    Domain --> PG
    Domain --> Mongo
    Domain --> ObjStore
    Domain --> Cache
    AICouncil --> PG
    AICouncil --> Mongo
    AICouncil --> Gemini
    Domain --> GoogleOAuth
    Domain --> Razorpay
    Jobs --> PG
    Jobs --> Mongo
    Jobs --> ObjStore
    Outbox --> PG
```

---

## 3. Technology Stack & Architectural Decisions

| Layer | Implemented Technology | Version / Configuration | Key Architectural Rationale |
| :--- | :--- | :--- | :--- |
| **Frontend Framework** | Next.js (App Router, Turbopack) + React + TypeScript | Next.js `16.4.6`, React `19.3.0`, `@tailwindcss/turbopack` `4.3.3` | Server/client route separation, build-time environment & CSP generation (`frontend/next.config.ts`). |
| **Frontend Styling & UI** | Tailwind CSS v4 + Custom OKLCH Tokens | `tokens.css`, `base.css`, `globals.css` (`Hallmark arcade: ember/grille`) | Purpose-built editorial/arcade workstation aesthetic (`Bungee` / `Chivo` / `Silkscreen` fonts, zero generic SaaS dark-navy defaults). *(Note: `framer-motion` `^14.14.0` is listed in `frontend/package.json` but has zero imports; animations are pure CSS + lightweight hooks.)* |
| **Charts & Icons** | Recharts + Lucide React | `recharts ^3.10.1`, `lucide-react ^1.73.0` | Declarative SVG visualizations wired to reduced-motion preferences (`usePrefersReducedMotion`). |
| **Backend Runtime** | Node.js + Express + TypeScript | Express `^4.21.2`, TypeScript `5.9.3`, `tsx ^4.19.3` | Predictable middleware pipeline, raw body preservation for webhook signatures, and SSE streaming. |
| **Relational ORM & Driver** | Prisma 7 + `@prisma/adapter-pg` + `pg` | `@prisma/client 7.10.1`, `pg 8.23.1` | Driver-adapter architecture with dual pooled (`DATABASE_URL`) and direct (`DIRECT_URL`) connections for cloud compatibility (e.g., Neon). |
| **Primary Relational + Vector DB** | PostgreSQL 16 + `pgvector` | PG `16.16`, `pgvector 0.8.0` (`vector(768)` + HNSW cosine index) | Keeps ACID domain state, monotonic outbox sequences, RBAC memberships, and vector embeddings transactional without separate vector-DB infrastructure. |
| **Document Store** | MongoDB + Mongoose | MongoDB `8.0`, `mongoose ^8.24.9` | Stores large extracted evidence payloads, immutable forensic/reconciliation audit logs, telemetry snapshots, checksum leases, and AI Council dossiers. |
| **AI SDK** | Google Gen AI SDK | `@google/genai ^3.6.1` (`gemini-3.1-flash-lite`, `gemini-embedding-001`) | Structured JSON schema generation, streaming deltas, and 768-dimensional embeddings. |
| **Realtime Transport** | Socket.IO | `socket.io ^4.8.4` (`backend` & `frontend`) | Authenticated project-scoped WebSocket rooms + PostgreSQL-backed missed-event recovery (`seq`). |
| **Security & Auth** | Argon2 (`argon2`), `jsonwebtoken`, `helmet`, `google-auth-library` | Argon2id (`64 MiB`, `t=3`, `p=4`), HS256 JWT (`15m`), CSPRNG 256-bit refresh tokens | Defense against XSS token theft (memory-only JWT), CSRF (Origin/Referer check), and token replay (atomic CAS family revocation). |
| **File & Object Storage** | `multer` (50 MiB memory buffer) + Local FS / Cloudflare R2 | Custom zero-dependency AWS SigV4 client + OS lock manager | Unified `IFileStorageService` contract supporting local disk (single-node dev/container) and S3/R2 object storage with SHA-256 integrity. |
| **Caching (Optional)** | Zero-dependency RESP Redis adapter + In-Memory TTL Map | `REDIS_ENABLED=false` default | Read-through decision caching that degrades transparently to PostgreSQL with zero Redis hard dependency. |
| **Containerization** | Multi-stage Docker (`node:22-bookworm-slim`) | `backend/Dockerfile`, `frontend/Dockerfile`, Compose prod/staging | Unprivileged non-root users (`node` UID `1000`, `nextjs` UID `1001`) routing via `host.docker.internal` to host databases. |

---

## 4. Frontend Architecture

### 4.1 Route Map & Authentication Posture
The frontend (`frontend/src/app/`) serves **14 App Router routes**:
- **Landing Gateway (`/`):** Server-rendered overview with top navigation, two-player engine summary, 9-card subsystem directory, and live `/api/health` telemetry widget (`BackendConnectionStatus`).
- **Workspace Routes (10 pages wrapped in `AppLayout`):** `/dashboard`, `/projects`, `/decisions`, `/graph`, `/evidence`, `/ai-council`, `/time-machine`, `/what-if`, `/analytics`, `/settings`.
- **Standalone Authentication Routes (3 pages):** `/login`, `/register`, `/auth/callback`.

**Critical Architectural Reality — Open Demo Navigation vs Live Auth:**  
There is **no Next.js route middleware guard** (`middleware.ts` does not exist). Unauthenticated users can visit any workspace route. Upon app mount, `AuthProvider` (`frontend/src/lib/auth/authContext.tsx`) attempts silent session restoration via `POST /api/auth/refresh` followed by `GET /api/auth/me`. Depending on the page, routes either load live PostgreSQL/MongoDB data when authenticated or fall back to static fixtures in `frontend/src/data/mockData.ts` accompanied by `DemoDataBanner`. (Exact per-route live vs mock status is cataloged in [PRD.md](./PRD.md) §9 and [LLD.md](./LLD.md) §2.)

### 4.2 Active Shell (`AppLayout` + `ForensicCommandRibbon`) vs Legacy Shell
- **Active Shell:** `frontend/src/components/layout/AppLayout.tsx` mounts `ForensicCommandRibbon` (a 3-tier top header containing workspace switcher, `Ctrl+K` `GlobalSearchModal` trigger, `/api/health` badge, user menu, 9 workspace navigation links, and breadcrumb/storage telemetry strip) plus a single-column `max-w-[1520px]` viewport.
- **Orphaned Realtime Shell Components:** Legacy `Sidebar.tsx`, `TopNavbar.tsx`, `CollaboratorPresencePile.tsx`, `ConnectionStatusBadge.tsx`, and `LiveActivityFeed.tsx` remain in `frontend/src/components/` but are **not mounted** by `AppLayout.tsx`. Consequently, `SocketProvider` (`frontend/src/lib/realtime/SocketContext.tsx`) connects on login yet no active route calls `useSocket().joinProject()` to subscribe to live room broadcasts.

### 4.3 Visual Design & Motion Architecture
- Built strictly on the **Hallmark Arcade (`ember/grille` v2.0.0)** design system (`tokens.css`, `base.css`, `globals.css`): aubergine grounds (`oklch(14%–23% 0.04 312)`), Ember Orange (`oklch(66% 0.215 40)`) & Acid Yellow (`oklch(88% 0.195 115)`) accents, hard offset shadows (`6px 6px 0 var(--color-accent-2)`), CRT subpixel grille overlays (`.arcade-crt-grille`), and GPU-only CSS animations controlled by `useAnimatedDisclosure` and `usePrefersReducedMotion`.
- *(Note: The repository `README.md` still describes an older Phase 2 dark-navy/cyan/sidebar UI and should not be treated as authoritative over `tokens.css`/`AppLayout.tsx`.)*

### 4.4 Browser Token & Cross-Tab Session Coordinator
- Access tokens are stored **only in a module-scoped closure** (`frontend/src/lib/auth/tokenManager.ts`), preventing XSS access via `localStorage` or JS cookies.
- `TokenRefreshCoordinator` (`frontend/src/lib/auth/tokenRefreshCoordinator.ts`) deduplicates concurrent `401` refresh calls within a tab and across tabs using the browser Web Locks API (`navigator.locks`) paired with `BroadcastChannel('causechain_auth')`—falling back to a deterministic timed BroadcastChannel leader/waiter election when `navigator.locks` is unavailable.
- `ApiClient` (`frontend/src/lib/auth/apiClient.ts`) automatically refreshes and retries a `401` response once **only for idempotent HTTP methods** (`GET`, `HEAD`, `OPTIONS`, `PUT`), suppressing automatic replay of `POST`/`PATCH`/`DELETE` mutations unless opted in.

---

## 5. Backend Architecture

The backend (`backend/src/`) follows a layered **Express Route → Security Middleware → Controller → Service / Repository → Prisma / Mongoose** architecture initialized by `createApp()` in `backend/src/server.ts`.

### Key Structural Boundaries
1. **Transport & Security Perimeter (`server.ts`, `middleware/`):** Global `trust proxy` policy, `helmet` CSP/HSTS headers, `cors` allowlist, 10 MiB body limit with `req.rawBody` buffer capture (required for Razorpay HMAC webhook verification), `cookieParser`, environment-gated `morgan`, unified `/api` router (`createApiRouter`), root `/health*` probes, `notFoundHandler`, and centralized `errorHandler`.
2. **Production vs Non-Production Router Isolation (`routes/index.ts`):** `createApiRouter({ nodeEnv })` strips diagnostic routers (`/api/auth-test`, `/api/rbac-test`) completely whenever `NODE_ENV === 'production'`.
3. **Domain Controllers & Repositories (`controllers/`, `repositories/`):** Controllers validate parameters cleanly (`validateParams.ts`) and delegate relational queries to typed Prisma repositories (`user`, `project`, `decision`, `assumption`, `alternative`, `decisionRelationship`, `scenario`, `analytics`, `refreshToken`, `vectorEmbedding`) and document queries to Mongoose repositories (`aiAgentRun`, `evidenceDocument`, `forensicEvent`, `telemetrySnapshot`).
4. **Domain Services (`services/`):** Encapsulate cross-database orchestration (`EvidenceIngestionService`, `EvidenceDeletionService`, `EvidenceReconciliationService`), AI Council orchestration (`CouncilOrchestrator`), OAuth federation (`GoogleOAuthService`), payments (`PaymentService`), disaster recovery (`BackupOrchestratorService`, `CrossDbReconciliationService`), object storage (`LocalFileStorageService`, `R2FileStorageService`, `DurableOrphanRecoveryService`), and optional caching (`CacheManager`).

---

## 6. Service & Module Responsibilities

| Module / Subsystem | Primary Files | Core Responsibilities |
| :--- | :--- | :--- |
| **Auth & OAuth Federation** | `auth.controller.ts`, `googleOAuth.service.ts`, `refreshToken.repository.ts`, `password.ts`, `jwt.ts`, `oauthCrypto.util.ts` | Registration/login (Argon2id + timing-safe dummy check), 15m HS256 JWT minting, CAS rotating refresh tokens + family reuse kill-switch, PKCE S256 Google OAuth with encrypted transactions & link binding. |
| **Projects & ADRs** | `project.controller.ts`, `decision.controller.ts`, `project.repository.ts`, `decision.repository.ts` | Workspace creation, `FOR UPDATE` ownership transfer, paginated decision queries (with optional cache), atomic draft creation/revisioning (`DecisionRevision` snapshots), outbox event staging. |
| **Causal Graph & What-If** | `relationship.controller.ts`, `scenario.controller.ts`, `decisionRelationship.repository.ts`, `scenario.repository.ts` | Deadlock-free `FOR UPDATE` edge creation, cycle detection (`DEPENDS_ON`/`LEADS_TO`), PostgreSQL recursive CTE `blast-radius` & `lineage` queries, counterfactual scenario CRUD. |
| **Evidence Vault & Durability** | `evidence.controller.ts`, `evidenceIngestion.service.ts`, `evidenceDeletion.service.ts`, `evidenceReconciliation.service.ts`, `checksumLease.service.ts`, `services/storage/*` | 50 MiB upload validation (MIME + magic bytes), SHA-256 deduplication, MongoDB distributed leases, PostgreSQL `DecisionEvidenceRef` point-of-no-return reference counting, 24h quarantine purge, crash recovery. |
| **AI Decision Council & RAG** | `services/gemini/*`, `vectorEmbedding.repository.ts`, `aiCouncil.controller.ts` | 4-agent deliberation (`Chronos`, `Veritas`, `Sentron`, `Athena`), `PromptSanitizer`, SSE streaming, weighted SHA-256 consensus scoring, `vector(768)` HNSW semantic retrieval, MongoDB dossier storage. |
| **Realtime Outbox** | `realtime/realtime.service.ts`, `socketAuth.middleware.ts`, `presence.service.ts`, `realtime/events.controller.ts` | Authenticated `/socket.io` rooms, per-project advisory-locked sequence numbers (`seq`), background 5s `SKIP LOCKED` relay, gap-aware `events:sync`, in-memory presence tracking. |
| **Billing & Webhooks** | `billing.controller.ts`, `services/payment/*` | Server-derived `FREE`/`PRO`/`TEAM` pricing, Razorpay order creation, HMAC checkout verification, idempotent raw-body webhook capture & out-of-order protection. |
| **Backup & Cross-DB Audit** | `backup.controller.ts`, `services/backup/*` | Coordinated `pg_dump -Fc` + Canonical EJSON v2 Mongo archive + SHA-256 evidence copy, HMAC-SHA256 manifest signing, retention policy, read-only audit vs authorized repair. |

---

## 7. AI Council & Multi-Agent Orchestration Architecture

`CouncilOrchestrator` (`backend/src/services/gemini/orchestrator.service.ts`) executes a hybrid parallel-then-sequential reasoning workflow scoped strictly to `{ decisionId, projectId }`:

```mermaid
flowchart LR
    In["Request: POST /ai-council/deliberate\n(RBAC: AI_DELIBERATION_TRIGGER)"] --> Ctx["Phase 1: Context Assembly\n- Load PG Decision + Graph Edges\n- Enrich Mongo EvidenceDocument\n- Index & Query pgvector RAG Context\n- Sanitize + Nonce-Wrap Untrusted Text"]
    Ctx --> P2A["Phase 2 (Parallel): Chronos\nDecision Historian\n(Timeline & Precedents)"]
    Ctx --> P2B["Phase 2 (Parallel): Veritas\nEvidence Analyst\n(Facts & Citation Audit)"]
    P2A --> P3["Phase 3 (Sequential): Sentron\nContradiction & Risk Analyst\n(Consumes Chronos + Veritas)"]
    P2B --> P3
    P3 --> P4["Phase 4 (Sequential): Athena\nStrategic Reasoning Agent\n(Alternatives, Tradeoffs, Recommendation)"]
    P4 --> P5["Phase 5: Consensus & Integrity\nWeighted Score (Veritas 30%, Sentron 30%,\nAthena 25%, Chronos 15%) + SHA-256 Hash"]
    P5 --> P6["Phase 6: Persistence & Fanout\nMongoDB ai_agent_runs (Append-Only)\n+ SSE Stream + Socket.IO Project Broadcast"]
```

### Key AI Architectural Highlights
- **Graceful Partial-Failure Resilience:** Stage 2 uses `Promise.allSettled`, and Stages 3–4 wrap execution in per-agent `try/catch` blocks. A single failing agent marks its status `FAILED`, emits `agent_error`, is excluded via dynamic weight renormalization in `synthesizeConsensus()`, records an executive caveat, and persists MongoDB `deliberation_status` as `'flagged'` (or `'failed'` if all 4 fail).
- **Prompt Injection Defense (`PromptSanitizer`):** Strips ASCII control characters, neutralizes delimiter spoofing (`UNTRUSTED_*`, `SYSTEM`, `PROMPT_OVERRIDE`) and command overrides (`ignore all previous instructions:`), truncates inputs at `15,000` chars, and wraps every untrusted context block in random per-invocation 12-hex-char nonce fences (`<<<UNTRUSTED_DATA_DELIMITER_START_<nonce> ...>>>`).
- **Gemini Provider Abstraction (`geminiClient.service.ts`):** `LiveGeminiProvider` invokes `@google/genai` (`gemini-3.1-flash-lite` chat, `gemini-embedding-001` at `768` dims) with per-attempt `Promise.race` timeouts (`30,000 ms`) and exponential backoff + jitter for `429`/timeout/`5xx` in `generateContent` and `embedContent`. Non-production or missing-key environments fall back to deterministic `MockGeminiProvider` (strictly forbidden in production by `MockModeForbiddenError`).
- **Tool Calling Status (Important Distinction):** `CouncilToolRegistry` (7 project-scoped tools) and `FunctionCallingRunner` (bounding iterations up to `10` calls and stripping spoofed `projectId`/`userId`/`userRole` from model arguments) are implemented and unit-tested (`verifyAiCouncil.ts`), **but are not yet invoked by `CouncilOrchestrator`** in the live deliberation path.

---

## 8. Authentication & Authorization Architecture

CAUSECHAIN cleanly separates **identity authentication** from **project authorization**:
1. **Identity Layer (Stateless Short-Lived + Stateful Rotation):**
   - Passwords hashed with Argon2id (`64 MiB` RAM, `3` iterations, `4` threads) enforcing NIST SP 800-63B `12–128` Unicode code-point NFC policy.
   - Access JWTs (`15m`, strictly `HS256`) carry only global user identity (`sub`, `email`, `name`, `globalRole`, `auth_time`) and **explicitly forbid** embedding project permissions (`FORBIDDEN_PROJECT_CLAIMS`).
   - Refresh tokens (`7d` sliding / `30d` family hard ceiling) live in `HttpOnly; SameSite=Strict; Path=/api/auth` cookies backed by SHA-256 digests in PostgreSQL `refresh_tokens`, rotated via an atomic `UPDATE ... RETURNING` CAS query that immediately revokes the entire `familyId` on replay detection.
   - Google OAuth 2.0 implements PKCE (`S256`), single-use CAS `oauth_transactions`, AES-256-GCM encrypted `code_verifier` and `oauthLinkBinding` cookie, explicit 300s `auth_time` reauthentication for linking, and strict prohibition against silent email-based auto-linking.
2. **Project Authorization Layer (`authorizeProject.ts`, `rbac.ts`):**
   - Authoritative membership (`project_members`), ownership (`projects.ownerId`), and global admin override (`UserRole.ADMIN`) are resolved **fresh from PostgreSQL on every request**.
   - Four operational project roles (`Supervisor`, `Dispatcher`, `Responder`, `Reporter`) plus `Owner` map to **14 explicit capabilities** (`PROJECT_*`, `DECISION_*`, `EVIDENCE_*`, `AI_DELIBERATION_TRIGGER`, `AUDIT_LOG_READ`), with cross-tenant resource lookups using anti-enumeration `404` responses when configured.

---

## 9. PostgreSQL Architecture

PostgreSQL 16 (`pgvector 0.8.0`) serves as CAUSECHAIN's primary ACID operational datastore managed via **Prisma 7** (`backend/prisma/schema.prisma`, `backend/prisma.config.ts`).

- **Dual Connection Topology:**
  - **Runtime Pool (`DATABASE_URL`):** Instantiated in `backend/src/config/database.ts` using `pg.Pool` (`max=10`, `idleTimeout=30s`, `connectTimeout=5s`) wrapped in `PrismaPg`. Supports pooled serverless endpoints (e.g., Neon `-pooler`) and enforces strict TLS (`rejectUnauthorized: true`) in production/staging.
  - **Direct DDL Channel (`DIRECT_URL`):** Configured in `prisma.config.ts` so `prisma migrate` / `db` / `introspect` bypass PgBouncer poolers and connect directly to primary compute. `backend/src/scripts/validateMigrationEnv.ts` enforces `sslmode=verify-full` and non-superuser credentials cleanly without shell interpolation (`shell: false`).
- **Domain Model Groups (24 Models, 14 Enums):**
  1. *Identity & Sessions:* `User`, `FederatedIdentity`, `OAuthTransaction`, `RefreshToken`.
  2. *Workspaces & Governance:* `Project`, `ProjectMember`.
  3. *ADR Core & Graph:* `Decision`, `DecisionReviewer`, `Assumption`, `Alternative`, `DecisionRelationship`, `Tag`, `DecisionTag`.
  4. *History & Counterfactuals:* `DecisionRevision` (`snapshot` JSONB), `Scenario`.
  5. *Cross-DB & AI Bridges:* `DecisionEvidenceRef` (SHA-256 reference counting), `VectorEmbedding` (`Unsupported("vector(768)")`).
  6. *Billing:* `Subscription`, `PaymentOrder`, `PaymentTransaction`, `WebhookEvent`, `BillingAuditLog`.
  7. *Async & Durability:* `RealtimeEvent` (monotonic per-project outbox), `OrphanStorageObject` (`FOR UPDATE SKIP LOCKED` lease/fencing table).

---

## 10. MongoDB Integration

MongoDB 8.0 (`mongoose ^8.24.9` in `backend/src/config/mongo.ts`) complements PostgreSQL for semi-structured evidence extractions, large deliberation records, and append-only audit logs across **6 collections**:

| Mongoose Model | MongoDB Collection | Key Purpose & Cross-DB Relationship |
| :--- | :--- | :--- |
| `EvidenceDocumentModel` | `evidence_documents` | Metadata, extracted text (with text index), ingestion lifecycle (`staged`→`active`→`quarantined`), unique `checksum_sha256` deduplication; linked by `decision_evidence_refs.mongo_evidence_id` in PG. |
| `AIAgentRunModel` | `ai_agent_runs` | Append-only AI Council deliberation dossiers (`session_id`, structured agent findings, token usage, `estimated_cost_usd`, SHA-256 `integrity_hash`) keyed to PG `decisions.id` & `projects.id`. |
| `ChecksumLeaseModel` | `checksum_leases` | Distributed monotonic fencing-token locks (`fencing_token`) serialized on `checksum_sha256` during concurrent upload, deletion, quarantine, and reconciliation operations. |
| `ForensicEventModel` | `forensic_events` | Immutable (`updatedAt: false`) forensic ingestion/integration event log indexed by `{ project_id, created_at }` and `{ decision_id }`. |
| `TelemetrySnapshotModel` | `telemetry_snapshots` | Performance metrics (`p50/p95/p99_latency_ms`, `throughput_rps`, `error_rate_pct`) linked to `decisions.id`. |
| `ReconciliationAuditLogModel` | `reconciliation_audit_logs` | Immutable admin repair audit records mirroring `.audit/reconciliation_audit.jsonl`. |

**Staged Infrastructure Profile (`option_c_deferred_mongo`):** In Option C staging deployments (`APP_ENV=staging` & `STAGING_PROFILE=option_c_deferred_mongo`), backend startup intentionally skips MongoDB connection, disables Mongoose buffering (`disableMongoCommandBuffering()`), suspends background reconciliation/backup jobs, and returns `503 FEATURE_DEFERRED_STAGING` via `requireMongo` middleware on Mongo-dependent routes while preserving core PostgreSQL workflows.

---

## 11. Evidence Storage & File-Processing Architecture

CAUSECHAIN treats PostgreSQL (`DecisionEvidenceRef`) as the **authoritative commit point** ("Point of No Return") for evidence durability across MongoDB and physical storage:

```mermaid
sequenceDiagram
    participant API as EvidenceController
    participant Lease as ChecksumLeaseService (Mongo)
    participant Store as LocalFS / R2 Storage
    participant Mongo as evidence_documents (Mongo)
    participant PG as decision_evidence_refs (PG)

    API->>Lease: 1. Acquire distributed fencing lease on checksum_sha256
    API->>Store: 2. stageUpload() (50MB max, MIME + magic bytes, SHA-256 stream)
    API->>Mongo: 3. Create or reuse EvidenceDocument (ingestion_status: 'staged')
    API->>PG: 4. UPSERT decision_evidence_refs (POINT OF NO RETURN)
    alt Post-Commit Promotion Succeeds
        API->>Store: 5a. promoteFile() (verify guard -> final key/{checksum}.{ext})
        API->>Mongo: 5b. Set ingestion_status: 'active' (up to 3 retries)
    else Post-Commit Promotion Fails
        API-->>API: Return syncStatus: 'promotion_pending'
        Note over Store,PG: Background EvidenceReconciliationJob heals forward (up to 5 sweeps)
    end
```

- **Storage Backends (`StorageFactory`):**
  - `LocalFileStorageService`: Validates paths against traversal/symlinks (`realpathSync`), verifies magic bytes (`%PDF-`, PNG, JPEG, JSON; rejects `MZ`/`ELF`/`Mach-O` binaries), and coordinates directory promotions/quarantines under OS-kernel atomic locks (`FilesystemLockManager`: Windows Named Pipes / POSIX Unix Domain Sockets).
  - `R2FileStorageService`: Zero-dependency AWS SigV4 HTTP client supporting SHA-256 content verification (`x-amz-checksum-sha256`), presigned URLs, and Cloudflare R2 promotion/quarantine. *(Note: current `stageUpload()` buffers uploads up to 50 MiB in RAM via `Buffer.concat` prior to SigV4 `PUT`.)*
- **Two-Phase Deletion & Quarantine (`EvidenceDeletionService`):** Deletion removes the PostgreSQL reference first, inspects authoritative `countReferencesByChecksum()` (deduplicating across decisions), quarantines physical files only when committed refs reach `0`, and blocks physical purge until a `24h` cooling window elapses.
- **Durable Orphan Recovery Engine:** `PrismaDurableOrphanStore` + `DurableOrphanRecoveryService` implement crash-safe `OrphanStorageObject` leasing (`FOR UPDATE SKIP LOCKED`, fencing tokens, exponential backoff, SHA-256 verification before delete). *(Note: `DurableOrphanRecoveryService` is verified in isolated tests but is not yet triggered automatically from `EvidenceIngestionService` failure paths or `evidenceReconciliation.job.ts`.)*

---

## 12. Vector Database & `pgvector` Integration

Semantic precedent retrieval uses PostgreSQL `pgvector` (`0.8.0`) inside table `vector_embeddings` (`Unsupported("vector(768)")`) indexed by an HNSW cosine operator index (`idx_vector_embeddings_hnsw`, `vector_cosine_ops`):
- **`RagPipelineService` (`backend/src/services/gemini/rag/ragPipeline.service.ts`):** Generates 768-dimension embeddings via Gemini (`gemini-embedding-001`, `outputDimensionality: 768`) for decisions and MongoDB evidence summaries during AI Council deliberation.
- **Strict Tenant Isolation & Input Validation (`VectorEmbeddingRepository`):** Every embedding array is strictly validated for finite numeric elements and exact length `768` before SQL serialization (`validateAndSerializeEmbedding`), and similarity searches (`1.0 - (embedding <=> $2::vector)`) enforce a mandatory `WHERE project_id = $1::uuid` filter so semantic precedents can never leak across project boundaries.

---

## 13. API Communication Architecture

- **Primary Protocol:** RESTful JSON over HTTPS under `/api/*`, plus `multipart/form-data` for evidence uploads and `text/event-stream` (SSE) via `fetch` `ReadableStream` for AI Council deliberation streaming (`POST /api/projects/:projectId/decisions/:decisionId/ai-council/deliberate?stream=true`).
- **Response Envelope:** Success responses return `{ status: 'success', statusCode, data }` (with optional `message` or `meta` pagination); errors return `{ status: 'error', statusCode, message, code? }`.
- **Same-Origin / Split-Origin Flexibility:** `frontend/next.config.ts` supports both direct cross-origin requests (`NEXT_PUBLIC_API_URL`) and optional Next.js `/api/:path*` rewrites (`UPSTREAM_API_URL || RENDER_BACKEND_URL`) synchronized cleanly with `Content-Security-Policy` `connect-src`.
- **Realtime Channel:** Socket.IO mounted on the shared HTTP server at `/socket.io` (`64 KB` max buffer, `60 events/min/socket` rate limit), coupled with `GET /api/projects/:projectId/events?sinceSeq=<n>` for monotonic replay recovery.

---

## 14. Data Flow & Request Lifecycle

Every authenticated mutating API request flows through a deterministic defense-in-depth sequence:
1. **Transport & Parsing:** Express checks `trust proxy`, applies `helmet` + `cors`, parses JSON (`<=10 MiB`, storing `req.rawBody`) and cookies (`cookieParser`), and logs request metadata (`morgan`).
2. **Authentication (`authenticate`):** Extracts strictly `Authorization: Bearer <jwt>`, validates HS256 header & claims (`iss`, `aud`, `exp`), and queries PostgreSQL `users` to confirm `isActive === true`.
3. **Parameter & Resource Boundary Resolution:** `validateUuidParam` / `validateObjectIdParam` reject malformed IDs (`400`) before DB access; for entity routes, `resolveDecisionProject` / `resolveEvidenceProject` verifies the resource actually belongs to `:projectId`.
4. **Project Authorization & RBAC (`authorizeProject.ts`):** `requireProjectAccess()` + `requireCapability()` load live project ownership/membership from PostgreSQL and check the 14-capability matrix (`403` or anti-enumeration `404`).
5. **CSRF & Abuse Control:** Mutating routes run `csrfGuard` (Origin/Referer allowlist) and route-specific `SlidingWindowRateLimiter` checks (`429 Retry-After`).
6. **Domain Transaction & Side Effects:** Controller executes PostgreSQL transaction (including `RealtimeEvent` outbox staging via `pg_advisory_xact_lock` where applicable), triggers cache invalidation / best-effort Socket.IO broadcast, and returns normalized JSON (or forwards thrown errors to `errorHandler.ts`).

---

## 15. Security Architecture

| Security Domain | Enforced Mechanism |
| :--- | :--- |
| **Credential Storage** | Argon2id (`64 MiB`, `t=3`, `p=4`), NFC-normalized 12–128 char password policy, constant-time dummy verification against user enumeration. |
| **Token Theft Mitigation** | Browser holds 15m HS256 JWT exclusively in closure memory; refresh cookie is `HttpOnly; SameSite=Strict; Path=/api/auth`; forbidden-claim check rejects project roles inside JWTs. |
| **Session Replay Defense** | SHA-256 hashed 256-bit refresh tokens rotated atomically (`UPDATE ... RETURNING`); replay of a revoked token revokes the entire `familyId`. |
| **Federated Identity Safety** | Google OAuth 2.0 PKCE `S256`, single-use `OAuthTransaction`, AES-256-GCM encrypted verifiers & link-binding cookie, 300s `auth_time` freshness for linking, zero silent email auto-linking. |
| **Cross-Origin & CSRF** | Strict production CORS allowlist (`*` prohibited) paired with `csrfGuard` Origin/Referer verification. *(Note: `project.routes.ts` and `billing.routes.ts` omit `csrfGuard`; billing webhooks validate `X-Razorpay-Signature` HMAC over raw bytes.)* |
| **AI & Upload Hardening** | `PromptSanitizer` nonce-fencing & control-char redaction, `50 MiB` upload limit, MIME + magic-byte signature validation, canonical path-containment (`realpathSync`), non-root containers (`node`/`nextjs`). |
| **Transport & TLS** | Helmet HSTS (`1 year`, `preload`) & strict CSP; Prisma/pg production SSL (`rejectUnauthorized: true`); migration script strictly mandates `sslmode=verify-full`. |

---

## 16. Error Handling & Observability

- **Unified Error Hierarchy:** Domain errors under `backend/src/errors/*` (`auth`, `oauth`, `payment`, `rbac`, `validation`) and `geminiErrors.ts` attach `statusCode`, machine-readable `code`, and optional response `headers` (e.g., `WWW-Authenticate` per RFC 6750).
- **Centralized Express Mapper (`errorHandler.ts`):** Maps Prisma `P2002` (`409`), `P2003` (`400`), `P2025` (`404`), `P1001/P1002` (`503`), `PrismaClientValidationError` (`400`), and `PrismaClientInitializationError` (`503`). Suppresses internal 5xx error details in production (`"An internal server error occurred."`).
- **Redacted Structured Logging (`utils/logger.ts`):** `StructuredLogger` (`debug`/`info`/`warn`/`error`/`fatal`) recursively redacts sensitive keys (`password`, `token`, `secret`, `authorization`, `cookie`, `apikey`, `signature`, `codeverifier`, etc.) and masks `user:password@` credentials inside connection URIs. *(Note: `errorHandler.ts` currently logs terse status/code via `console.error`, omitting request parameters/credentials.)*
- **Health & Probes (`health.controller.ts`):** Exposes `/health/live` (process liveness), `/health/ready` (PostgreSQL `SELECT 1` + MongoDB state or `deferred` + Redis state), and `/health` without exposing hostnames, IPs, or credentials.

---

## 17. Deployment & Infrastructure Architecture

```mermaid
flowchart TB
    subgraph Users["External Traffic"]
        Browser["Users (HTTPS / WSS)"]
        Webhooks["Razorpay / Google OAuth"]
    end

    subgraph Compose["Docker Compose Stack (causechain / causechain-staging)"]
        FE["Next.js 16 Container (nextjs UID 1001)\nPort 3000 (Prod) / 3001 (Staging)"]
        BE["Express + Socket.IO Container (node UID 1000)\nPort 5000 (Prod) / 5001 (Staging)"]
        VolEv["Docker Volume: evidence-data\n(/app/storage/evidence)"]
        VolBk["Docker Volume: backup-data\n(/app/backups)"]
    end

    subgraph HostOrManaged["Host / Managed Data Services (via host.docker.internal or Cloud TLS)"]
        PG["PostgreSQL 16 + pgvector 0.8.0\n(Local container causechain-postgres:5432\nor Neon Pooler + Direct TLS verify-full)"]
        Mongo["MongoDB 8.0\n(Host service:27017 or Atlas;\nOptional/Deferred in Option C Staging)"]
        R2["Optional Cloudflare R2\n(STORAGE_PROVIDER=r2)"]
        Redis["Optional Redis Cache\n(REDIS_ENABLED=false by default)"]
    end

    Browser --> FE
    Browser -->|"API + SSE + Socket.IO"| BE
    Webhooks --> BE
    FE -->|"Build-time NEXT_PUBLIC_API_URL\nRuntime /api/* optional rewrite"| BE
    BE --> VolEv
    BE --> VolBk
    BE --> PG
    BE --> Mongo
    BE --> R2
    BE --> Redis
```

- **Local Development Topology:** Unified `npm run dev` concurrently launches Next.js (`:3000`) and Express `tsx watch` (`:5000`), backed by `causechain-postgres` (`postgres:16-alpine` on `:5432` with `causechain_dev` and `causechain_test`) and native host MongoDB (`:27017`).
- **Compose Production & Staging (`docker-compose.yml`, `docker-compose.staging.yml`):** Orchestrate non-root `backend` (`:5000` / `:5001`) and `frontend` (`:3000` / `:3001`) containers connected via `host.docker.internal` to external/host PostgreSQL and MongoDB services so database lifecycles remain decoupled from app deploys.
- **Neon Staging Readiness:** Verified dual-URL (`DATABASE_URL` pooled `-pooler` vs `DIRECT_URL` direct) compatibility under `prisma.config.ts` and `validateMigrationEnv.ts` with mandatory `sslmode=verify-full`.

---

## 18. Scalability, Reliability & Performance Considerations

- **Horizontal Scaling Characteristics:**
  - *PostgreSQL-Coordinated:* Refresh token CAS (`refresh_tokens`), decision updates/revisions (`decisions`), relationship cycle checks, `realtime_events` outbox (`FOR UPDATE SKIP LOCKED`), and `orphan_storage_objects` leasing are safe across multiple backend replicas.
  - *Single-Process Stateful Constraints (Known Bottlenecks):* `SlidingWindowRateLimiter` uses an in-memory `Map`, `Socket.IO` has no `@socket.io/redis-adapter` (broadcasts and `PresenceService` stay local to the emitting worker; other workers rely on the 5s PostgreSQL outbox relay only if wired to fan out locally, though `processPendingOutbox` broadcasts only on the instance that claims the row), and `LocalFileStorageService` requires shared volumes unless `STORAGE_PROVIDER=r2` is used.
- **Database Performance:** B-tree composite indexes across `(project_id, status)`, `(project_id, created_at)`, `(decision_id, version)`, `(checksum_sha256)`, recursive CTE traversal with `maxDepth <= 20` caps for causal blast-radius, HNSW cosine index (`vector_cosine_ops`) on `vector(768)`, and optional Redis read-through caching (`60s` TTL) on decision listings.
- **Memory & I/O Bounds:** Express JSON body limited to `10 MiB`; `multer` enforces `50 MiB` upload cap in memory (`memoryStorage()`); `R2FileStorageService.stageUpload()` buffers uploads up to `50 MiB` before `PUT`; graceful HTTP/Socket.IO shutdown enforces a `10s` drain timeout.

---

## 19. External Integrations

| External System | Integration Purpose | Transport / SDK | Failure Mode & Safeguard |
| :--- | :--- | :--- | :--- |
| **Google Gemini API** | 4-agent JSON deliberation, streaming, & 768-dim embeddings | `@google/genai ^3.6.1` (`gemini-3.1-flash-lite`, `gemini-embedding-001`) | `30s` `Promise.race` timeout, 3x exponential backoff + jitter on `429`/`5xx`/timeout; partial agent isolation; mock fallback forbidden in prod. |
| **Google OAuth 2.0 (OIDC)** | Federated sign-in & authenticated account linking | `google-auth-library ^11.3.4` (`OAuth2Client`) | PKCE `S256`, AES-256-GCM state/verifier/cookie binding, `nonce` + `email_verified` enforcement, no auto-linking. |
| **Razorpay** | `FREE` / `PRO` / `TEAM` subscriptions & webhooks | Native `fetch` to `api.razorpay.com/v1/orders` + HMAC-SHA256 | Server-authoritative amounts, `FOR UPDATE` order lock, `WebhookEvent` `P2002` idempotency, raw-body `timingSafeEqual` verification. |
| **Cloudflare R2** | Optional S3-compatible remote evidence object store | Custom zero-dependency AWS SigV4 `R2HttpClient` | SHA-256 content hashes (`x-amz-checksum-sha256`), staging-to-production promotion, orphan ledger schema. |
| **Redis (Optional)** | Distributed read-through cache | Zero-dependency TCP/TLS RESP `RedisCacheAdapter` | `REDIS_ENABLED=false` default; circuit-degraded fallback to `MemoryCacheAdapter` & PostgreSQL. |

---

## 20. Architectural Limitations & Future Improvements

Audited directly against current repository implementation:
1. **Unwired Frontend Modules:** `/dashboard` is 100% mock data; `/decisions` and `/evidence` mutations/uploads run simulated local state instead of invoking `createDecision()` / `uploadEvidenceArtifact()` in `frontend/src/services/api.ts`; all 5 `/analytics` charts read `DEMO_ANALYTICS`; `TopNavbar`/realtime presence widgets are unmounted by `ForensicCommandRibbon`. (See [PRD.md](./PRD.md) §9 for exact status.)
2. **Unwired Backend Capabilities:** `FunctionCallingRunner` + `CouncilToolRegistry` (7 RAG/graph tools) are implemented and unit-tested but not yet connected into `CouncilOrchestrator`; `DurableOrphanRecoveryService` + `R2FileStorageService.recordOrphanObject` are not yet wired into `EvidenceIngestionService` or `evidenceReconciliation.job.ts`; Decision review/approval endpoints and project member/settings routes exist only in repositories / non-production `rbacTest.routes.ts`.
3. **Horizontal Realtime & Rate-Limit Scaling:** Add `@socket.io/redis-adapter` and Redis-backed rate limiting before multi-instance production autoscaling so WebSocket rooms, presence, and sliding-window quotas remain cluster-wide consistent.
4. **Streaming R2 Staging & CSRF Consistency:** Replace `Buffer.concat` in `R2FileStorageService.stageUpload()` / `multer.memoryStorage()` with streaming multipart/disk-backed staging for large uploads under memory pressure, and add `csrfGuard` consistently to `project.routes.ts` and authenticated `billing.routes.ts` mutations (`/order`, `/verify`, `/cancel`).
