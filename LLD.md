# CAUSECHAIN — Low-Level Design (LLD)

**Document Version:** 1.0  
**Last Verified Against Codebase:** 2026-12-02 (`ui/arcade-redesign` @ `62cb4b4`)  
**Companion Documents:** [HLD.md](./HLD.md) (High-Level Design) · [PRD.md](./PRD.md) (Product Requirements Document)

---

## 1. Repository & Directory Structure

```text
CAUSECHAIN/
├── package.json                       # Concurrently dev/build/typecheck orchestrator
├── docker-compose.yml                 # Prod containers -> host PG:5432 & Mongo:27017
├── docker-compose.staging.yml         # Staging containers (ports 5001 / 3001)
├── README.md                          # Legacy overview (outdated Phase 2 UI/theme specs)
├── HLD.md / LLD.md / PRD.md           # Authoritative core engineering documentation
├── frontend/                          # Next.js 16.4.6 + React 19.3.0 application
│   ├── next.config.ts                 # CSP builder, optional /api rewrite, Turbopack
│   ├── Dockerfile                     # Multi-stage build, non-root nextjs (UID 1001)
│   ├── public/brand/                  # Official SVG marks & favicon
│   └── src/
│       ├── app/                       # 14 page routes + tokens.css / base.css / globals.css / layout.tsx
│       ├── components/                # UI modules: ai, analytics, common, dashboard, decisions, evidence, graph, layout, projects, realtime, timemachine, whatif
│       ├── data/mockData.ts           # Static demo fixtures + stats helpers
│       ├── lib/
│       │   ├── auth/                  # apiClient, authContext, tokenManager, tokenRefreshCoordinator
│       │   ├── config/apiUrl.ts       # Fail-fast NEXT_PUBLIC_API_URL validator
│       │   ├── motion/                # useAnimatedDisclosure, usePrefersReducedMotion
│       │   └── realtime/              # SocketContext, types
│       ├── services/api.ts            # Typed HTTP, FormData & SSE endpoint wrappers
│       ├── types/index.ts             # Shared frontend TypeScript interfaces
│       └── tests/                     # verifyFrontendAuth.ts, verifyApiUrlConfig.ts
├── backend/                           # Express + TypeScript API server (port 5000)
│   ├── Dockerfile                     # Multi-stage build, non-root node (UID 1000)
│   ├── prisma.config.ts               # Prisma 7 CLI router (DIRECT_URL for migrate/db/introspect)
│   ├── prisma/
│   │   ├── schema.prisma              # 14 enums, 24 PostgreSQL models (+ vector(768))
│   │   └── migrations/                # 6 sequential SQL migrations + down.sql rollbacks (#5, #6)
│   └── src/
│       ├── server.ts                  # createApp(), Socket.IO bootstrap, graceful 10s shutdown
│       ├── config/                    # env.ts, database.ts (PrismaPg pool), mongo.ts
│       ├── controllers/               # 11 domain HTTP controllers
│       ├── errors/                    # Typed AppError subclasses (auth, oauth, payment, rbac, validation)
│       ├── jobs/                      # evidenceReconciliation.job.ts (5-minute cron sweep)
│       ├── lib/prisma.ts              # Barrel for generated Prisma client & pool helpers
│       ├── middleware/                # authenticate, authorizeProject, cookieParser, csrfGuard, errorHandler, notFoundHandler, rateLimiter, requireMongo, resolveResourceProject, validateParams
│       ├── models/                    # 6 Mongoose models + models/index.ts
│       ├── realtime/                  # realtime.service.ts, presence.service.ts, socketAuth.middleware.ts, events.controller.ts, events.routes.ts, realtime.types.ts
│       ├── repositories/              # 10 Prisma repositories + 4 Mongo repositories (repositories/mongo/)
│       ├── routes/                    # index.ts (createApiRouter) + 13 router files
│       ├── scripts/                   # validateMigrationEnv.ts (shell-free DIRECT_URL TLS guard)
│       ├── services/                  # auth/, backup/, cache/, gemini/, payment/, storage/, evidence*.service.ts, checksumLease.service.ts
│       ├── tests/                     # runTests.ts (15-layer live harness) + 39 verification scripts + evals/ + fixtures/
│       ├── types/                     # auth.ts, entities.ts, rbac.ts
│       └── utils/                     # clock.ts, jwt.ts, logger.ts, oauthCrypto.util.ts, password.ts, refreshToken.util.ts
└── docs/                              # Architecture, audit, visual-QA screenshots, Neon/Phase 3.3–8B reports
```

---

## 2. Frontend Component & Module Organization

### 2.1 Styling, Fonts, & Motion Primitives
- **Fonts (`frontend/src/app/layout.tsx`):** `Bungee` (`--font-display`), `Chivo` (`--font-body`), and `Silkscreen` (`--font-outlier`) loaded via `next/font/google`, wrapping `{children}` inside `<AuthProvider>` → `<SocketProvider>`.
- **Design Tokens (`frontend/src/app/tokens.css`, `base.css`, `globals.css`):** Hallmark Arcade (`ember/grille` v2.0.0) OKLCH tokens (`--color-paper: oklch(14% 0.04 312)`, `--color-accent: oklch(66% 0.215 40)`, `--color-accent-2: oklch(88% 0.195 115)`), hard acid-yellow shadow (`--shadow-card: 6px 6px 0 var(--color-accent-2)`), GPU-only keyframes, and `@media (prefers-reduced-motion: reduce)` overrides.
- **Motion Hooks (`frontend/src/lib/motion/`):**
  - `usePrefersReducedMotion`: Subscribes to `matchMedia('(prefers-reduced-motion: reduce)')` to toggle `Recharts` animation (`isAnimationActive={!prefersReducedMotion}`) and JS transitions.
  - `useAnimatedDisclosure`: Preserves DOM mounting for `130ms` (`isClosing` → `data-state="closing"`) during exit transitions for `Modal.tsx`, `DecisionDetailDrawer.tsx`, `GlobalSearchModal.tsx`, `ForensicCommandRibbon.tsx`, and `HomeMobileNav.tsx`. *(Note: `framer-motion` in `frontend/package.json` has zero imports across `frontend/src/`.)*

### 2.2 Auth, Coordinator, & HTTP Client (`frontend/src/lib/auth/`)
- **`tokenManager.ts`:** Holds JWT `inMemoryAccessToken` exclusively in a module closure (`setAccessToken` enforces 3-part dot-delimited JWT structure); notifies subscribers (`subscribeToTokenChanges`) without touching `localStorage`/`sessionStorage`/`document.cookie`.
- **`tokenRefreshCoordinator.ts` (`TokenRefreshCoordinator`):**
  1. Deduplicates overlapping `refreshAccessToken()` requests inside the same tab via `inFlightSameTabPromise`.
  2. Coordinates across tabs via `navigator.locks.request('causechain_auth_refresh', ...)` + `BroadcastChannel('causechain_auth')` (`REFRESH_SUCCESS` / `SESSION_TERMINATED`, rejecting messages older than 10 seconds).
  3. When `navigator.locks` is unavailable, runs a bounded `BroadcastChannel` leader/waiter election (`60ms` election window, `25ms` split-brain conflict backoff, `6000ms` timeout).
- **`apiClient.ts` (`ApiClient`):** Attaches `Authorization: Bearer <token>` and `X-Requested-With: XMLHttpRequest`. On `401`, refreshes once and replays **only if** `method` is idempotent (`GET`, `HEAD`, `OPTIONS`, `PUT`) or `allowMutationRetry === true`; otherwise throws `AuthenticationError(..., 'MUTATION_RETRY_SUPPRESSED')`.

### 2.3 Navigation Shell vs Orphaned Components
- **Active Shell:** `AppLayout.tsx` renders `ForensicCommandRibbon.tsx` (workspace picker, `Ctrl+K` `GlobalSearchModal`, `/api/health` badge, user profile dropdown, 9 nav tabs, breadcrumbs) and `max-w-[1520px]` viewport.
- **Unmounted Legacy Components:** `Sidebar.tsx`, `TopNavbar.tsx`, `CollaboratorPresencePile.tsx`, `ConnectionStatusBadge.tsx`, and `LiveActivityFeed.tsx` remain on disk styled in Arcade tokens, **but no page or layout imports them**, leaving `useSocket().joinProject()` uninvoked in the live UI.
- **Home Navigation Note (`frontend/src/app/page.tsx`, `HomeMobileNav.tsx`):** `PRIMARY_NAV_ITEMS` renders both `Docket` and `Decisions` pointing to `/decisions`.

### 2.4 Live API vs Mock Fallback Per Route
- **100% Live Auth:** `/login`, `/register`, `/auth/callback`.
- **Live Read/Create + Demo Fallback:** `/projects` (`fetchProjects`, `createProject`), `/what-if` (`fetchDecisionScenarios`, `createScenario`), `/ai-council` (`deliberateAICouncilStream` SSE + simulated fallback; `analysisPrompt` not sent; `AgentCard` displays static `DEMO_AGENTS`).
- **Live Read Only / Client-Side Mutations:** `/decisions` (reads live PG, but `CreateDecisionModal`, status changes, and Evidence/Audit drawer tabs run local/mock data), `/graph` (`fetchProjectGraph` + client BFS), `/evidence` (`fetchProjectEvidence` reads live, but `EvidenceUploadZone` simulates uploads with `setInterval` instead of calling `uploadEvidenceArtifact()`), `/time-machine` (`fetchDecisionRevisions` with empty `changes: []`), `/analytics` (top 4 KPIs from `fetchProjectAnalytics`, all 5 Recharts widgets read `DEMO_ANALYTICS`), `/settings` (`identities` & `billing` tabs are 100% live; `team`/`ai`/`notifications` are client-only).
- **100% Mock / Client-Only:** `/dashboard` (zero backend calls; `BackendConnectionStatus` only lives on `/`).

---

## 3. Backend Module Organization

- **Entry & Wiring:** `backend/src/server.ts` exports `createApp(options)` (allowing isolated Supertest/http integration testing without auto-binding port when `NODE_ENV === 'test'`), plus standalone HTTP + Socket.IO boot, startup invariant checks, and SIGINT/SIGTERM drain handler.
- **Config Validation (`backend/src/config/`):**
  - `env.ts`: `resolveAppEnv`, `resolveStagingProfile`, `isStagingMongoDeferred`, `resolveDatabaseUrl`, `resolveDirectDatabaseUrl`, `resolveMongoUri`, `resolveTrustProxy`, `resolveCorsOrigins`, `resolveAllowedFrontendOrigins`, `resolveRedisConfig`, `resolveBackupConfig`, `resolveOAuthConfig`.
  - `database.ts`: `pg.Pool` + `PrismaPg` (`@prisma/adapter-pg`) singleton (`global.__causechain_prisma__`), switches to `TEST_DATABASE_URL` when `NODE_ENV === 'test'` or npm script includes `'test'`.
  - `mongo.ts`: Mongoose singleton, `connectMongo()`, `disconnectMongo()`, `isMongoConnected()`, `disableMongoCommandBuffering()`.

---

## 4. API Endpoint Specifications

**Global Response Envelopes:**
- **Success:** `{ "status": "success", "statusCode": <200|201>, "data": <payload>, "message"?: string, "meta"?: { page, limit, total } }`
- **Error (`errorHandler.ts`):** `{ "status": "error", "statusCode": <4xx|5xx>, "message": string, "code"?: string }`

### 4.1 Health (`/`, `/api`) — `health.routes.ts`
| Method & Path | Auth / Guards | Handler | Behavior & HTTP Status |
| :--- | :--- | :--- | :--- |
| `GET /health`, `/api/health` | Public | `getHealth` | Pings PG `SELECT 1`, checks Mongo (`readyState === 1` or `'deferred'`), checks cache; returns `200` (`ok`/`degraded`) or `503` (`error`). |
| `GET /health/live`, `/api/health/live` | Public | `getLiveness` | Always `200` (`{ status: 'ok', service, timestamp, uptime }`). |
| `GET /health/ready`, `/api/health/ready` | Public | `getReadiness` | `200` (`ready`) when PG healthy & Mongo healthy (or Option C deferred); else `503` (`not_ready`). |

### 4.2 Auth & Federated Identity (`/api/auth`) — `auth.routes.ts`
| Method & Path | Middleware Chain | Handler | Key Behavior & Validation |
| :--- | :--- | :--- | :--- |
| `POST /api/auth/register` | `registerRateLimiter` (10/1h) | `register` | Email regex, non-empty `name`, NFC password `12..128` chars; hashes Argon2id; assigns global `ARCHITECT`; mints 15m JWT + 256-bit refresh cookie (`201`). |
| `POST /api/auth/login` | `loginRateLimiter` (5/15m) | `login` | Constant-time dummy Argon2id check when missing user/`passwordHash`; resets limiter on success; sets `refreshToken` cookie (`200`). |
| `POST /api/auth/refresh` | `refreshRateLimiter` (30/1m) → `csrfGuard` | `refresh` | Reads `req.cookies.refreshToken`; executes `rotateTokenAtomic`; revokes family on reuse (`401 TOKEN_REUSE_DETECTED`). |
| `POST /api/auth/logout` | `csrfGuard` | `logout` | Revokes refresh token family, broadcasts `auth:revoked` to user's Socket.IO sessions, clears cookie (`200`). |
| `POST /api/auth/logout-all` | `authenticate` → `csrfGuard` | `logoutAll` | Revokes all refresh tokens for `req.user.id` and disconnects all user sockets (`200`). |
| `GET /api/auth/me` | `authenticate` | `me` | Loads live PG profile + `projectMemberships`. |
| `GET /api/auth/google` | `oauthRateLimiter` (30/15m) | `initiateGoogleLogin` | Stores 10m `OAuthTransaction` with SHA-256 `stateHash`, `nonce`, AES-256-GCM encrypted PKCE `codeVerifier`; `302` or JSON `{ authUrl }`. |
| `GET /api/auth/google/callback` | `optionalAuthenticate` → `oauthRateLimiter` | `handleGoogleCallback` | Single-use clears `oauthLinkBinding`; CAS-consumes `OAuthTransaction`; verifies Google ID token + `nonce` + `email_verified`; rejects auto-linking. |
| `POST /api/auth/google/link` | `authenticate` → `csrfGuard` → `oauthRateLimiter` | `initiateGoogleLink` | Enforces 300s `auth_time` freshness (`403 REAUTHENTICATION_REQUIRED`); sets `oauthLinkBinding` cookie (`path=/api/auth/google/callback`, `SameSite=Lax`). |
| `GET /api/auth/identities` | `authenticate` | `getIdentities` | Lists linked `FederatedIdentity` rows for `req.user.id`. |
| `DELETE /api/auth/identities/:identityId` | `authenticate` → `csrfGuard` | `unlinkIdentity` | Blocks removal if `!hasPassword && otherIdentitiesCount === 0` (`400 OAUTH_CANNOT_UNLINK_PRIMARY`). |

### 4.3 Projects (`/api`) — `project.routes.ts`
| Method & Path | Middleware Chain | Handler | Key Behavior |
| :--- | :--- | :--- | :--- |
| `GET /api/projects` | `authenticate` | `list` | Paginated (`page >= 1`, `limit 1..100`) workspaces owned/joined (all if `ADMIN`). |
| `POST /api/projects` | `authenticate` | `create` | Validates `name >= 3` chars; generates slug; creates project + `'Supervisor'` `ProjectMember` (`201`). *(No `csrfGuard` mounted.)* |
| `POST /api/projects/:projectId/transfer-ownership` | `authenticate` → `requireOwner()` | `transferOwnership` | `FOR UPDATE` ownership swap requiring target to already belong to `project_members`; promotes target to `'Supervisor'`. *(No `csrfGuard` mounted.)* |

### 4.4 Decisions & Time Machine (`/api`) — `decision.routes.ts`
| Method & Path | Middleware Chain | Handler | Key Behavior |
| :--- | :--- | :--- | :--- |
| `GET /api/projects/:projectId/decisions` | `authenticate` → `validateUuidParam('projectId')` → `requireProjectAccess()` → `requireCapability('PROJECT_READ')` | `listByProject` | Filter by `status`, `category`, `priority`, `authorId`, `search`, `sortBy`; 60s `cacheService` read-through. |
| `POST /api/projects/:projectId/decisions` | `authenticate` → `validateUuidParam` → `requireProjectAccess()` → `requireCapability('DECISION_CREATE')` → `csrfGuard` | `create` | Forces `status: 'DRAFT'`; atomic PG tx with initial `DecisionRevision` (`v1.0`) + `RealtimeEvent` outbox; invalidates project cache. |
| `GET /api/projects/:projectId/decisions/:id` | `authenticate` → `validateUuidParam` x2 → `resolveDecisionProject()` → `requireProjectAccess()` → `requireCapability('PROJECT_READ')` | `getById` | Hydrated dossier (assumptions, alternatives, reviewers, evidenceRefs, revisions, graph edges). |
| `PUT` / `PATCH /api/projects/:projectId/decisions/:id` | Same + `requireCapability('DECISION_EDIT_DRAFT')` → `csrfGuard` | `update` | Only `DRAFT` status; caller must be author OR Supervisor/Owner/Admin; `FOR UPDATE` snapshot + `DecisionRevision` + outbox. |
| `GET /api/projects/:projectId/decisions/:id/revisions` | `authenticate` → `validateUuidParam` x2 → `resolveDecisionProject()` → `requireProjectAccess()` → `requireCapability('PROJECT_READ')` | `listRevisions` | Lists `DecisionRevision` entries (`createdAt desc`). |
| `GET .../revisions/compare` | Same | `compareRevisions` | Registered before `:version`; diffs `from` & `to` snapshots (`fieldDeltas` + `reasoningDiff`). |
| `GET .../revisions/:version` | Same | `getRevisionByVersion` | Returns revision by version tag or UUID. |
| `DELETE /api/projects/:projectId/decisions/:id` | `authenticate` → `validateUuidParam` x2 → `resolveDecisionProject()` → `requireProjectAccess()` → `requireSupervisorOrOwner()` → `csrfGuard` | `delete` | `FOR UPDATE` guard blocks deleting `APPROVED` decisions (`409 CANNOT_DELETE_APPROVED_DECISION`); invalidates cache; emits outbox event. |

### 4.5 Causal Graph, Scenarios & Analytics (`/api`) — `relationship.routes.ts`, `scenario.routes.ts`, `analytics.routes.ts`
| Method & Path | Middleware Chain | Handler | Key Behavior |
| :--- | :--- | :--- | :--- |
| `GET /api/projects/:projectId/graph` | `authenticate` → `validateUuidParam('projectId')` → `requireProjectAccess()` → `requireCapability('PROJECT_READ')` | `getProjectGraph` | Circular-coordinate nodes + relationship edges. |
| `POST /api/projects/:projectId/relationships` | Same + `requireCapability('DECISION_EDIT_DRAFT')` → `csrfGuard` | `create` | Ordered dual-row `FOR UPDATE` locks; rejects self-loop, cross-project, duplicate, or cycle on `DEPENDS_ON`/`LEADS_TO`. |
| `GET /api/projects/:projectId/relationships`, `/:id`, `DELETE /:id` | Same read / edit+CSRF guards | `listByProject`, `getById`, `delete` | Both endpoints verified inside `:projectId` (`404` anti-enumeration). |
| `GET .../decisions/:id/blast-radius`, `/lineage` | Same read guards | `getBlastRadius`, `getLineage` | PostgreSQL recursive CTE (`maxDepth` default 10, max 20) with `ARRAY` path cycle guard. |
| `GET/POST /api/projects/:projectId/decisions/:decisionId/scenarios` & `GET/PATCH/DELETE .../scenarios/:id` | Same read / `DECISION_EDIT_DRAFT`+`csrfGuard` | `scenarioController` | `PATCH`/`DELETE` enforce creator OR Supervisor/Owner/Admin. |
| `GET /api/projects/:projectId/analytics`, `/analytics/causal-impact`, `/decisions/group-by`, `/search` | Read guards | `analyticsController` | PG aggregates + Mongo evidence pipeline (graceful `deferred` status; `/search?type=evidence` returns `503` in Option C staging). |

### 4.6 Evidence, AI Council, Events, Admin & Billing
- **Evidence (`/api/projects/:projectId/evidence/*`, `/api/projects/:projectId/decisions/:decisionId/evidence*` + legacy aliases in `evidence.routes.ts`):** Router-level `requireMongo` guard (`503 FEATURE_DEFERRED_STAGING` in Option C) → `authenticate` → UUID/ObjectId validation → `resolveDecisionProject`/`resolveEvidenceProject` (`antiEnumeration: true`) → `requireProjectAccess({ antiEnumeration: true })` → `requireCapability` (`EVIDENCE_UPLOAD`, `EVIDENCE_LINK`, or `PROJECT_READ`) → `csrfGuard` (mutations) → `multer` 50 MiB memory buffer on `/upload`. Note `storage_path` is stripped from metadata JSON responses.
- **AI Council (`aiCouncil.routes.ts`):**
  - `POST /api/projects/:projectId/decisions/:decisionId/ai-council/deliberate`: `authenticate` → UUID x2 → `requireProjectAccess` → `requireCapability('AI_DELIBERATION_TRIGGER')` → `csrfGuard` → `aiCouncilRateLimiter` (10/5m). Streams SSE when `Accept: text/event-stream` or `?stream=true`. Rejects `?mock=true|1` in production (`403`).
  - `GET .../ai-council/runs` and `GET /api/projects/:projectId/ai-council/runs/:sessionId`: Read guards + `requireMongo`.
- **Realtime Events Sync (`events.routes.ts`):** `GET /api/projects/:projectId/events` (`authenticate` → `requireProjectAccess` → `requireCapability('PROJECT_READ')`).
- **Admin Backup & Reconciliation (`backup.routes.ts`):** `/api/admin/backups*` and `/api/admin/reconciliation*` guarded by `authenticate` → `requireGlobalAdmin()` (`globalRole === 'ADMIN'`) → `csrfGuard` (POST) → `requireMongo` (except list/manifest/verify). Validates `backupId` against `^[a-zA-Z0-9_-]+$`.
- **Billing (`billing.routes.ts`):** Public `GET /api/billing/plans`; authenticated `GET /subscription`, `POST /order` (`billingRateLimiter` 20/15m), `POST /verify`, `POST /cancel`; unauthenticated `POST /webhook` (`webhookRateLimiter` 120/1m + `X-Razorpay-Signature` HMAC over `req.rawBody`). *(No `csrfGuard` mounted on billing routes.)*
- **Non-Prod Test Routes (`NODE_ENV !== 'production'` only):** `/api/auth-test/*` and `/api/rbac-test/*` (omitted completely from `createApiRouter` in production).

---

## 5. Controller–Service–Repository Responsibilities

- **Controllers (`backend/src/controllers/`):** Parse/validate HTTP query/body/params (`validateParams.ts`), enforce controller-level ownership/author invariants (e.g., draft author check, query `?mock=true` rejection), call services/repositories, emit cache invalidations, and format uniform `200`/`201` responses (forwarding thrown errors via `next(err)`).
- **Services (`backend/src/services/`):** Own multi-store workflows, external SDK clients, locks, cryptography, and background timers (`EvidenceIngestionService`, `EvidenceDeletionService`, `EvidenceReconciliationService`, `ChecksumLeaseService`, `CouncilOrchestrator`, `RagPipelineService`, `GoogleOAuthService`, `PaymentService`, `BackupOrchestratorService`, `CrossDbReconciliationService`, `DurableOrphanRecoveryService`, `CacheManager`, `RealtimeService`).
- **Repositories (`backend/src/repositories/`):** Encapsulate Prisma and Mongoose queries, explicit row locks (`SELECT ... FOR UPDATE`), atomic CAS updates (`rotateTokenAtomic`), recursive graph CTEs, `pgvector` SQL serialization, and immutability enforcement (`ForensicEventRepository`, `AIAgentRunRepository`).

---

## 6. Database Schemas & Relationships

```mermaid
erDiagram
    users ||--o{ refresh_tokens : owns
    users ||--o{ federated_identities : links
    users ||--o| subscriptions : holds
    users ||--o{ payment_orders : creates
    users ||--o{ billing_audit_logs : generates
    users ||--o{ projects : owns
    users ||--o{ project_members : joins
    projects ||--o{ project_members : has
    projects ||--o{ decisions : contains
    projects ||--o{ vector_embeddings : scopes
    projects ||--o{ realtime_events : streams
    decisions ||--o{ decision_reviewers : assigns
    decisions ||--o{ assumptions : relies_on
    decisions ||--o{ alternatives : rejected
    decisions ||--o{ decision_revisions : snapshots
    decisions ||--o{ scenarios : simulates
    decisions ||--o{ decision_evidence_refs : proves
    decisions ||--o{ decision_tags : tagged
    tags ||--o{ decision_tags : categorizes
    decisions ||--o{ decision_relationships : "source / target edges"
    payment_orders ||--o{ payment_transactions : settles
```

---

## 7. Prisma Models, Dual Connections & Migration Strategy

- **14 Enums (`backend/prisma/schema.prisma`):** `UserRole`, `ProjectStatus`, `DecisionStatus`, `DecisionPriority`, `DecisionCategory`, `ReviewStatus`, `AssumptionStatus`, `RelationshipType`, `SubscriptionPlan`, `SubscriptionStatus`, `PaymentOrderStatus`, `PaymentTransactionStatus`, `RecommendationLevel`, `OrphanObjectStatus`.
- **24 Models (`backend/prisma/schema.prisma`):** `User` (`users`), `FederatedIdentity` (`federated_identities`), `OAuthTransaction` (`oauth_transactions`), `RefreshToken` (`refresh_tokens`), `Project` (`projects`), `ProjectMember` (`project_members`), `Decision` (`decisions`), `DecisionReviewer` (`decision_reviewers`), `Assumption` (`assumptions`), `Alternative` (`alternatives`), `DecisionRelationship` (`decision_relationships`), `DecisionEvidenceRef` (`decision_evidence_refs`), `DecisionRevision` (`decision_revisions`), `Scenario` (`scenarios`), `Tag` (`tags`), `DecisionTag` (`decision_tags`), `VectorEmbedding` (`vector_embeddings`, `Unsupported("vector(768)")`), `Subscription` (`subscriptions`), `PaymentOrder` (`payment_orders`), `PaymentTransaction` (`payment_transactions`), `WebhookEvent` (`webhook_events`), `BillingAuditLog` (`billing_audit_logs`), `RealtimeEvent` (`realtime_events`), `OrphanStorageObject` (`orphan_storage_objects`).
- **Dual-URL Routing (`backend/prisma.config.ts` & `backend/src/config/database.ts`):** Runtime app queries use pooled `DATABASE_URL` (`pg.Pool` max `10`, idle `30s`, connect `5s` + `PrismaPg`); Prisma CLI `migrate*`/`db`/`introspect` commands route exclusively to `DIRECT_URL` wrapped by `backend/src/scripts/validateMigrationEnv.ts` (`sslmode=verify-full`, non-superuser, `shell: false`).
- **SQL Migrations (`backend/prisma/migrations/`):**
  1. `20261116085502_init_causechain_schema` (core workspace, ADR, graph, revision, scenario, evidence ref, tag, refresh token tables)
  2. `20261123100000_add_google_oauth_federated_identity` (`password_hash` nullable, `federated_identities`, `oauth_transactions`)
  3. `20261123210000_add_payment_billing_subscription` (`subscriptions`, `payment_orders`, `payment_transactions`, `webhook_events`, `billing_audit_logs`)
  4. `20261124110000_add_realtime_events` (`realtime_events` transactional outbox; idempotent `IF NOT EXISTS`)
  5. `20261124120000_add_vector_embeddings` (`CREATE EXTENSION IF NOT EXISTS vector`, `vector_embeddings`, `idx_vector_embeddings_hnsw` cosine index, `down.sql`)
  6. `20261124150000_add_durable_orphan_storage_objects` (`OrphanObjectStatus` enum, `orphan_storage_objects` table + 4 indexes, `down.sql`)
  *(On 2026-12-02 Phase A recovery, `causechain_test` was reconciled cleanly to all 6 applied migrations; `causechain_dev` intentionally remains pending Phase B authorization on migrations #4–#6.)*

---

## 8. MongoDB Collections & Integration

| Model File (`backend/src/models/`) | Collection | Key Fields & Validation | Primary Indexes |
| :--- | :--- | :--- | :--- |
| `evidenceDocument.model.ts` | `evidence_documents` | `checksum_sha256` (`/^[a-f0-9]{64}$/`), `ingestion_status` (`staged\|active\|archived\|failed_recovery\|quarantined`), `reconciliation_retries`, lock fields, `extracted_content` | `{ checksum_sha256: 1 }` unique, `{ project_id: 1 }`, `{ linked_decisions: 1, verification_status: 1 }`, `{ ingestion_status: 1, created_at: 1 }`, text index |
| `aiAgentRun.model.ts` | `ai_agent_runs` | `session_id`, `decision_id`, `project_id`, `deliberation_status` (`in_progress\|completed\|flagged\|failed`), `findings[]`, `integrity_hash`, `estimated_cost_usd` | `{ decision_id: 1, created_at: -1 }`, `{ session_id: 1 }` unique |
| `checksumLease.model.ts` | `checksum_leases` | `checksum_sha256`, `owner_id`, `expires_at`, `fencing_token` (>= 1), `operation_type` | `{ checksum_sha256: 1 }` unique, `{ expires_at: 1 }`, `{ owner_id: 1, expires_at: 1 }` |
| `forensicEvent.model.ts` | `forensic_events` | Immutable (`updatedAt: false`), `event_type`, `source_system`, `project_id`, `decision_id?`, `payload` | `{ project_id: 1, created_at: -1 }`, `{ decision_id: 1 }`, `{ event_type: 1 }` |
| `telemetrySnapshot.model.ts` | `telemetry_snapshots` | `snapshot_id`, `service_name`, `environment` (`production\|staging\|benchmark`), `metrics` (`p50/p95/p99`, `rps`, `error_rate_pct`), `sample_points[]` | `{ linked_decision_id: 1, created_at: -1 }`, `{ service_name: 1, environment: 1 }` |
| `reconciliationAuditLog.model.ts` | `reconciliation_audit_logs` | All fields `immutable: true`, `audit_id`, `actor_identity`, `operation`, `result` (`SUCCESS\|FAILED`), `sync_status` | `{ audit_id: 1 }` unique, `{ created_at: -1 }`, `{ project_id: 1, created_at: -1 }`, `{ actor_identity: 1, created_at: -1 }` |

---

## 9. Authentication Lifecycle

1. **Password Registration & Login (`password.ts`, `auth.controller.ts`):**
   - Passwords normalized via `.normalize('NFC')`, validated `12..128` Unicode code points (NIST SP 800-63B).
   - Hashed via Argon2id (`memoryCost: 65536`, `timeCost: 3`, `parallelism: 4`, `hashLength: 32`).
   - Login executes dummy `verifyPassword` against a synthetic Argon2id hash when email is unknown or `passwordHash` is null (constant-time anti-enumeration).
2. **Google OAuth 2.0 PKCE + Link Binding (`googleOAuth.service.ts`, `oauthCrypto.util.ts`):**

```mermaid
sequenceDiagram
    participant U as User Browser
    participant API as AuthController + GoogleOAuthService
    participant PG as PostgreSQL (oauth_transactions / federated_identities)
    participant G as Google OAuth 2.0

    alt Account Linking Flow (Authenticated)
        U->>API: POST /api/auth/google/link (Bearer JWT, csrfGuard)
        API->>API: Verify authTime age <= 300s (else 403 REAUTHENTICATION_REQUIRED)
        API->>PG: Insert OAuthTransaction (stateHash, nonce, AES-256-GCM verifier, targetUserId)
        API-->>U: Set HttpOnly oauthLinkBinding cookie (AES-256-GCM) + return authUrl
    else Login Flow (Anonymous)
        U->>API: GET /api/auth/google
        API->>PG: Insert OAuthTransaction (stateHash, nonce, AES-256-GCM verifier)
        API-->>U: 302 Redirect to Google Accounts
    end
    U->>G: Consent & Authorization
    G-->>API: GET /api/auth/google/callback?code=...&state=...
    API-->>U: Immediately clear oauthLinkBinding cookie (single-use)
    API->>PG: UPDATE oauth_transactions SET consumed=true WHERE state_hash=$1 AND consumed=false
    API->>G: Exchange code + decrypted PKCE code_verifier -> verify ID token, nonce, email_verified
    alt Login Mode
        API->>PG: Lookup federated_identities(GOOGLE, sub); reject if email exists without link (401)
    else Link Mode
        API->>API: Timing-safe verify oauthLinkBinding (uid, txStateHash, expiry, reauth window)
        API->>PG: Insert FederatedIdentity linked to targetUserId
    end
    API-->>U: Issue 15m JWT + 256-bit refresh cookie / Redirect to /auth/callback
```

---

## 10. JWT & Refresh-Token Handling

- **Access JWT (`backend/src/utils/jwt.ts`):** Signed strictly `HS256`; `verifyAccessToken` pre-parses JOSE header to block `alg !== 'HS256'`. Claims: `{ sub, email, name, globalRole, type: 'access', iss, aud, iat, exp, auth_time }`. Both signing and verification throw `ForbiddenJwtClaimError` if `FORBIDDEN_PROJECT_CLAIMS` (`projectRole`, `projectRoles`, `permissions`, `roles`, `projectId`, `workspaceRole`) are present.
- **Refresh Cookie (`refreshToken.util.ts`):** `refreshToken`, `HttpOnly`, `SameSite=Strict`, `Path=/api/auth`, `Secure` when `NODE_ENV === 'production'`, `maxAge: 7 days`.
- **Atomic CAS Rotation (`refreshToken.repository.ts`):**

```mermaid
sequenceDiagram
    participant C as Client
    participant Ctrl as AuthController.refresh
    participant DB as PostgreSQL (refresh_tokens tx)

    C->>Ctrl: POST /api/auth/refresh (Cookie: refreshToken)
    Ctrl->>DB: UPDATE refresh_tokens SET revoked=true, replaced_by=newId WHERE token_hash=$1 AND revoked=false AND expires_at > NOW() RETURNING ...
    alt 1 Row Updated (CAS Won)
        Ctrl->>DB: Check min(created_at) in family_id against 30d absolute ceiling
        alt Ceiling Exceeded
            Ctrl->>DB: UPDATE refresh_tokens SET revoked=true WHERE family_id=$1
            Ctrl-->>C: 401 SESSION_MAX_CEILING_REACHED + clearCookie
        else Valid Session
            Ctrl->>DB: INSERT child refresh_token (new 256-bit SHA-256 hash, +7d expiry)
            Ctrl-->>C: 200 New accessToken + new refreshToken cookie
        end
    else 0 Rows Updated (CAS Lost)
        Ctrl->>DB: SELECT revoked, family_id FROM refresh_tokens WHERE token_hash=$1
        alt existing.revoked === true (REUSE / REPLAY DETECTED)
            Ctrl->>DB: UPDATE refresh_tokens SET revoked=true WHERE family_id=$1
            Ctrl-->>C: 401 TOKEN_REUSE_DETECTED + clearCookie
        else Expired or Not Found
            Ctrl-->>C: 401 EXPIRED / NOT_FOUND + clearCookie
        end
    end
```

---

## 11. RBAC & Permission Enforcement

Defined in `backend/src/types/rbac.ts` and enforced dynamically per request by `backend/src/middleware/authorizeProject.ts`:

| Capability (`ProjectCapability`) | Owner (`ownerId === userId`) / `ADMIN` | `Supervisor` | `Dispatcher` | `Responder` | `Reporter` | Unknown Title |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `PROJECT_TRANSFER` | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| `PROJECT_ARCHIVE` | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| `PROJECT_MANAGE_SETTINGS` | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| `PROJECT_MANAGE_MEMBERS` | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| `DECISION_CREATE` | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| `DECISION_EDIT_DRAFT` | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| `DECISION_ASSIGN_REVIEWER` | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| `DECISION_SUBMIT_REVIEW` | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ |
| `DECISION_APPROVE` | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| `EVIDENCE_UPLOAD` | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ |
| `EVIDENCE_LINK` | ✅ | ✅ | ✅ | ✅ | ❌ | ❌ |
| `AI_DELIBERATION_TRIGGER` | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| `AUDIT_LOG_READ` | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ |
| `PROJECT_READ` | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ |

- **Anti-Enumeration & Resource Resolution (`resolveResourceProject.ts`):** `resolveDecisionProject` and `resolveEvidenceProject` confirm the target decision/evidence actually belongs to `:projectId` prior to capability checks, returning `404` when `{ antiEnumeration: true }` (e.g., all Evidence routes).

---

## 12. Middleware Execution Order

Global Express sequence (`backend/src/server.ts` → `createApp()`):
1. `app.set('trust proxy', effectiveTrustProxy)` (`false` default)
2. `helmet(...)` (CSP `defaultSrc 'self'`, `frameAncestors 'none'`, 1y HSTS)
3. `cors({ origin: allowedOrigins, credentials: true, allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Idempotency-Key'] })`
4. `express.json({ limit: '10mb', verify: captureRawBody })`
5. `express.urlencoded({ extended: true, limit: '10mb' })`
6. `cookieParser` (`req.cookies`)
7. `morgan` (omitted when `NODE_ENV === 'test'`)
8. `/api` → `createApiRouter({ nodeEnv })` (per-route order: optional router `requireMongo` → `authenticate` → `validateUuidParam` / `validateObjectIdParam` → `resolve*Project` → `requireProjectAccess` → `requireCapability` / `requireOwner` / `requireGlobalAdmin` → `csrfGuard` → `rateLimiter` → `multer` → controller)
9. `/` → `healthRoutes`
10. `notFoundHandler` (`404`)
11. `errorHandler` (JSON error envelope)

---

## 13. CSRF Protection

`backend/src/middleware/csrfGuard.ts`:
- **Strategy:** Validates `Origin` (or `Referer` origin fallback) against `getAllowedOrigins(nodeEnv, corsOrigin)` on non-safe methods (`POST`, `PUT`, `PATCH`, `DELETE`). Does **not** use double-submit cookies.
- In non-production only, requests carrying `X-Requested-With: XMLHttpRequest` are permitted when `Origin`/`Referer` are omitted (supporting programmatic test harnesses). Fails closed with `403 CSRF_ORIGIN_MISMATCH`.
- **Coverage Gap:** Applied to `auth` state routes, `decision`, `relationship`, `scenario`, `evidence`, `aiCouncil`, and `backup`; currently omitted on `project.routes.ts` and `billing.routes.ts` (`/order`, `/verify`, `/cancel`).

---

## 14. Rate Limiting & IP Trust Policy

- **Trust Proxy (`env.ts`, `server.ts`):** `TRUST_PROXY=false` default forces Express `req.ip` to socket remote address, ignoring spoofed `X-Forwarded-For`. Setting `TRUST_PROXY=true` in production throws a fatal startup error, requiring explicit hop counts, `'loopback'`, or trusted CIDRs.
- **Sliding Window Limiter (`backend/src/middleware/rateLimiter.ts`):** Process-local `Map<string, { timestamps: number[] }>` cleaned every 5m (`unref()`):
  - `loginRateLimiter`: `5` req / `15m` (reset on success)
  - `registerRateLimiter`: `10` req / `1h`
  - `refreshRateLimiter`: `30` req / `1m`
  - `aiCouncilRateLimiter`: `10` req / `5m`
  - `oauthRateLimiter`: `30` req / `15m`
  - `billingRateLimiter`: `20` req / `15m`
  - `webhookRateLimiter`: `120` req / `1m`
  Exceeding emits `Retry-After` + `429 RATE_LIMIT_EXCEEDED`.

---

## 15. AI Council Orchestration & Agent Execution

Implemented in `backend/src/services/gemini/orchestrator.service.ts` and `agents/*.ts` (`temperature: 0.2`, `responseMimeType: 'application/json'`, strict `responseSchema`):
1. **Agents & Roles:** `ChronosAgent` (`Decision Historian`), `VeritasAgent` (`Evidence Analyst`), `SentronAgent` (`Contradiction & Risk Analyst`), `AthenaAgent` (`Strategic Reasoning Agent`).
2. **Execution Pipeline:**
   - Phase 1 loads PG decision + relationships + Mongo `EvidenceDocument` metadata + `RagPipelineService` retrieval, sanitized & nonce-delimited via `PromptSanitizer`.
   - Phase 2 executes `Chronos` & `Veritas` concurrently (`Promise.allSettled`).
   - Phases 3 & 4 execute `Sentron` (consuming Chronos+Veritas) and `Athena` (consuming Chronos+Veritas+Sentron) sequentially in `try/catch` guards.
3. **Weighted Consensus Formula (`synthesizeConsensus`):** Normalized sum over non-failed agents:
   $$\text{Score} = \text{round}\!\left(\frac{0.30 \cdot V_{\text{quality}} + 0.30 \cdot (100 - S_{\text{risk}}) + 0.25 \cdot A_{\text{align}} + 0.15 \cdot C_{\text{conf}}}{\sum w_{\text{active}}}\right)$$
   Defaults to `50` if all 4 fail. Computes `integrityHash = SHA-256(JSON.stringify({ sessionId, decisionId, executiveSummary, consensusScore, agentFindings }))` and `estimatedCostUsd = inputTokens * 1.5e-7 + outputTokens * 6.0e-7`.
4. **SSE Event Sequence (`geminiTypes.ts`, `aiCouncil.controller.ts`):** `council_init` → `agent_start` → `agent_chunk`* → (`agent_complete` | `agent_error`) → `synthesis_start` → `synthesis_complete` → `council_complete` (or `error`). Events simultaneously trigger `realtimeService.publishAiCouncilEvent()`, and socket close emits `AI_CANCELLED`.
5. **`FunctionCallingRunner` & `CouncilToolRegistry` (`tools/`):** 7 project-scoped tools capped at `1..10` iterations, deleting model-supplied `projectId`/`userId`/`userRole` before execution. **Note:** Currently unit-tested only (`verifyAiCouncil.ts`); not wired into `CouncilOrchestrator`.

---

## 16. Gemini Integration & Error Handling

- **`LiveGeminiProvider` (`backend/src/services/gemini/geminiClient.service.ts`):** Uses `@google/genai` (`gemini-3.1-flash-lite` default chat, `gemini-embedding-001` default embedding at `768` dims).
- **Resilience (`executeWithRetry`):** Enforces per-call `Promise.race` `30,000 ms` timeout on `generateContent` and `embedContent`, retrying up to `3` times on `429`/`RESOURCE_EXHAUSTED`, timeout, or `5xx` with jittered exponential backoff (`base * 2^(attempt-1) + rand(0..200)ms`, `base = 2000ms` for rate limit else `500ms`). *(Note: `generateContentStream` does not wrap chunks in `executeWithRetry`.)*
- **Error Classes (`geminiErrors.ts`):** `GeminiError`, `GeminiApiError`, `GeminiRateLimitError`, `GeminiTimeoutError`, `GeminiAuthenticationError`, `GeminiContentFilterError` (defined, unthrown by provider), `MockModeForbiddenError` (`403` in production).
- **Mock Fallback:** `getGeminiProvider(forceMock)` returns deterministic `MockGeminiProvider` in test/missing-key/non-prod mock mode (blocked in production).

---

## 17. Evidence Ingestion, Processing & Storage

- **Storage Factory (`services/storage/storageFactory.ts`):** Selects `LocalFileStorageService` (`STORAGE_PROVIDER=local` default) or `R2FileStorageService` (`r2`, falling back to `local` in non-production if R2 keys missing; fatal in production).
- **Validation & Security (`localFileStorage.service.ts`):** `50 MiB` max file size, extension/MIME allowlist, magic-byte check (`%PDF-`, PNG, JPEG, JSON; blocks `MZ`/`ELF`/`Mach-O` binaries), `realpathSync` symlink containment guard (`assertSafePath`).
- **Locking (`filesystemLock.manager.ts`):** Acquires OS-kernel atomic IPC locks (Windows Named Pipes `\\.\pipe\...` / POSIX Unix Domain Sockets `.sock`) backed by `.reclaim` mutex + PID liveness validation + monotonic `IFencingGuard` tokens.
- **R2 Client (`r2FileStorage.service.ts`):** Zero-dependency AWS SigV4 client using `x-amz-checksum-sha256` and presigned download URLs. *(Note: `stageUpload()` buffers uploads up to 50 MiB in RAM via `Buffer.concat`.)*
- **Two-Phase Commit & Deletion (`evidenceIngestion.service.ts`, `evidenceDeletion.service.ts`):** Acquires Mongo `checksum_leases` lock → stages file & `staged` Mongo doc → PG `decision_evidence_refs` UPSERT ("Point of No Return") → promotes file & Mongo doc (`active`). Deletion deletes PG ref first, unlinks Mongo, checks `countReferencesByChecksum()`, moves unreferenced blobs to `.quarantine/`, and waits `24h` before physical purge.

---

## 18. Vector Embedding Generation & Retrieval

- **`VectorEmbeddingRepository` (`backend/src/repositories/vectorEmbedding.repository.ts`):** `validateAndSerializeEmbedding()` strictly enforces `Array.isArray`, length `768`, and finite JS numbers before formatting `"[x1,...,x768]"`. Upserts via `ON CONFLICT (project_id, entity_type, entity_id) DO UPDATE`, and searches via cosine distance (`1.0 - (embedding <=> $2::vector) AS similarity`) strictly filtered by `WHERE project_id = $1::uuid`.
- **`RagPipelineService`:** Indexes PostgreSQL decision text and MongoDB evidence summaries (`entityType = 'DECISION' | 'EVIDENCE'`) and queries precedents scoped to the target project, excluding the active `decisionId`.

---

## 19. Realtime Event Handling

- **Socket.IO Server (`backend/src/realtime/realtime.service.ts`, `socketAuth.middleware.ts`):** Mounted at `/socket.io`, `64 KB` max buffer, `60 events/min/socket` cap. Handshake verifies JWT + live `users.isActive` in PostgreSQL. `project:join` checks membership before joining `project:${projectId}` and returns `{ currentSeq, collaborators }`.
- **Transactional Outbox Algorithm:**
  1. `stageOutboxEvent(tx, projectId, eventType, payload)` executes `pg_advisory_xact_lock(hashtext(projectId))`, allocates `MAX(seq) + 1`, redacts secrets (`redactSensitiveData`), and writes `realtime_events` (`status = 'PENDING'`) atomically alongside domain mutations.
  2. Best-effort `publishStagedEvent` emits `'event'` to room `project:${projectId}` and updates `status = 'PUBLISHED'`.
  3. 5-second relay interval polls `SELECT ... FROM realtime_events WHERE status = 'PENDING' ORDER BY seq ASC LIMIT 50 FOR UPDATE SKIP LOCKED`, capping retries at `5` before marking `'FAILED_RELAY'`.
  4. `syncEvents` detects pruned/missing sequence gaps (`> 500` or non-contiguous) and instructs clients via `requiresFullSync: true`.
- **Scaling Note:** `PresenceService` (`30s` sweep, `60s` TTL) and Socket.IO broadcasts are single-process in-memory (no `@socket.io/redis-adapter`).

---

## 20. Background Processing & Failure Recovery

- **Staged Evidence Reconciliation (`jobs/evidenceReconciliation.job.ts`, `services/evidenceReconciliation.service.ts`):** Runs every `5 minutes` when MongoDB is active; claims `staged` docs past grace period: promotes forward to `active` if PG `decision_evidence_refs` exists (max 5 attempts → `failed_recovery`), else quarantines file & cleans up Mongo doc under `checksum_leases`.
- **Durable R2 Orphan Store (`durableOrphanRecovery.service.ts`, `prismaDurableOrphanStore.ts`):**

```mermaid
stateDiagram-v2
    [*] --> DETECTED : recordOrphan()
    DETECTED --> CLAIMED : claimOrphans() SKIP LOCKED (+fencing_token)
    RETRY_PENDING --> CLAIMED : claimOrphans() after next_attempt_at
    CLAIMED --> RECONCILING : advanceState(fencing_token match)
    RECONCILING --> RESOLVED : Verified deleted or active PG ref exists
    RECONCILING --> QUARANTINED : SHA-256 mismatch (CHECKSUM_MISMATCH)
    RECONCILING --> RETRY_PENDING : Transient error (min(3600, 5*2^attempts)s)
```

*(Note: `DurableOrphanRecoveryService` and `R2FileStorageService.recordOrphanObject` are tested in `verifyEvidenceConcurrencyAndRecovery.ts`, but not yet wired into `EvidenceIngestionService` or `evidenceReconciliation.job.ts`.)*
- **Backup & Cross-DB Audit (`services/backup/*`):** `BackupOrchestratorService` creates `pg_dump -Fc` + Canonical EJSON v2 Mongo gzip + SHA-256 evidence mirror signed with `HMAC-SHA256(BACKUP_HMAC_SECRET)` (`BackupSchedulerService` disabled by default via `BACKUP_ENABLED=false`). `CrossDbReconciliationService` records append-only dual audits to `.audit/reconciliation_audit.jsonl` + `reconciliation_audit_logs`.

---

## 21. Validation & Error-Response Contracts

- **Input Validators (`backend/src/middleware/validateParams.ts`):** Strict RFC 4122 UUID regex (`validateUuid`, `validateUuidParam`), 24-hex Mongo ObjectId regex (`validateObjectId`, `validateObjectIdParam`), string bounds (`validateRequiredString`, `validateOptionalString`), plus body/query enum and pagination validation inside controllers.
- **Prisma & App Error Translation (`backend/src/middleware/errorHandler.ts`):** `P2002` → `409`, `P2003` → `400`, `P2025` → `404`, `P1001/P1002` → `503`, `PrismaClientValidationError` → `400`, `PrismaClientInitializationError` → `503`. Production mode masks `>=500` error messages to `"An internal server error occurred."`.
- **Cache Safety Guard (`services/cache/cacheKeyBuilder.ts`, `CacheManager`):** Rejects sensitive cache keys (`password|token|secret|auth...|session|permission|credential|evidence_binary|bearer`) and falls back transparently to `MemoryCacheAdapter` / PostgreSQL when Redis is disabled (`REDIS_ENABLED=false`) or unavailable.

---

## 22. Testing Architecture & Test Isolation

- **Database & Environment Isolation:** `backend/src/config/database.ts` and `backend/src/tests/runTests.ts` automatically divert PostgreSQL to `TEST_DATABASE_URL` (`causechain_test`) and MongoDB to `TEST_MONGODB_URI` (`causechain_test`) when `NODE_ENV === 'test'` or running npm `*test*` scripts—keeping `causechain_dev` isolated.
- **Integrated Test Harness (`npm run test:db` → `backend/src/tests/runTests.ts`):** Executes 15 sequential verification suites covering PostgreSQL (`verifyRelationalLayer`), MongoDB (`verifyMongoLayer`), Cross-DB Hybrid Recovery (`verifyHybridLayer`), Crypto/JWT (`verifyCryptoLayer`), Refresh CAS (`verifyRefreshToken`), Auth Middleware (`verifyAuthMiddleware`), RBAC (`verifyRbacLayer`), Prod Route Boundary (`verifyRouteBoundary`), Auth Lifecycle (`verifyAuthLifecycle`), Context Resolution (`verifyContextResolution`), Decision API (`verifyDecisionApi`), Concurrency (`verifyDecisionConcurrency`), Evidence Security (`verifyEvidenceSecurity`), Advanced Analytics/Search (`verifyAdvancedFeatures`), and AI Council (`verifyAiCouncil`).
- **Specialized Backend Scripts (`backend/package.json`):** `test:pgvector-contract`, `test:vector-validation`, `test:evidence-concurrency`, `test:csrf`, `test:rate-limiter`, `test:oauth`, `test:billing`, `test:realtime`, `test:dr`, `test:security`, `test:staging-readiness`, `test:eval` (20 deterministic mock scenarios), `test:eval:live` (3 live Gemini scenarios), plus process-worker fixtures (`lockProcessWorker.ts`, `shutdownServerHarness.ts`).
- **Frontend Verification (`frontend/package.json`):** `npm run lint`, `npx tsc --noEmit`, `npm run test:auth` (`verifyFrontendAuth.ts`), `npm run test:api-url` (`verifyApiUrlConfig.ts`).

---

## 23. Important Algorithms & Implementation Workflows

1. **Deadlock-Free Causal Graph Cycle Prevention (`decisionRelationship.repository.ts`):** Acquires row-level `FOR UPDATE` locks on both source and target decisions ordered deterministically by UUID (`ORDER BY id ASC`) before running reachability DFS/traversal to prevent cycles on `DEPENDS_ON` and `LEADS_TO` edges, and uses cycle-safe recursive PostgreSQL CTEs (`WHERE NOT (id = ANY(visited_path))`) for blast-radius & lineage queries (`maxDepth <= 20`).
2. **Staged Promotion vs Quarantine Recovery (`evidenceIngestion.service.ts` / `evidenceDeletion.service.ts`):** Uses MongoDB monotonic `fencing_token` leases + PostgreSQL ACID `DecisionEvidenceRef` counts by `checksum_sha256` to ensure shared physical artifacts across multiple decisions are never deleted until committed PostgreSQL references drop to `0` and the `24h` cooling window expires.
3. **Manifest Cryptographic Integrity (`backupOrchestrator.service.ts`):** Computes canonical JSON SHA-256 digests per component manifest (`postgres`, `mongo`, `evidence`) and seals the root `backup_manifest.json` with `HMAC-SHA256(BACKUP_HMAC_SECRET)` checked via `crypto.timingSafeEqual`.
