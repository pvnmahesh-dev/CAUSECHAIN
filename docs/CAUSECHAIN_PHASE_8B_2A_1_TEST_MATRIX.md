# CAUSECHAIN — PHASE 8B.2A.1
# STAGING COMPATIBILITY TEST MATRIX
## Comprehensive Verification Strategy, Contract Specifications & Master Traceability Matrix

**Project:** CAUSECHAIN — The AI Decision Archaeologist\
**Tagline:** *"Every decision has a reason. Every reason has evidence. Every consequence has a history."*\
**Phase:** 8B.2A.1 — Staging Compatibility Remediation Planning\
**Auditor / Roles:** Principal Backend Architect, Senior TypeScript Engineer, DevOps Engineer, Database Reliability Engineer, Application Security Auditor\
**Mode:** STRICTLY PLANNING, INSPECTION, TEST-DESIGN, AND DOCUMENTATION ONLY (Zero Code Edits, Zero Staged Commits, Zero Cloud Provisioning)\
**Date:** November 27, 2026\
**Document Status:** COMPLETE & FROZEN FOR USER APPROVAL\

---

## 1. Test Strategy Overview & Philosophy

### 1.1 Objective
The Phase 8B.2A.1 Staging Compatibility Test Matrix establishes an exhaustive, deterministic, and evidence-based verification framework for CAUSECHAIN's transition to Option C staging (potential free-tier hybrid architecture: Vercel frontend, Render free backend, Neon Serverless PostgreSQL, Cloudflare R2 storage, Google Gemini AI, and deferred MongoDB).

### 1.2 Five Verification Pillars
1. **Safety & Fail-Closed Invariants:** Staging relaxations (such as deferring MongoDB) must be strictly isolated to the explicit `STAGING_PROFILE=option_c_deferred_mongo` profile. Standard production without this profile must fail fast if any mandatory security or storage component is absent.
2. **Three-Tier Health Check Isolation:** Liveness (`/health/live`), Readiness (`/health/ready`), and Diagnostics (`/health`) have distinct contracts and must never conflate process survival with external dependency readiness.
3. **Storage & Vector Schema Consistency:** Gemini embeddings and pgvector schemas must adhere strictly to 768 dimensions; HNSW index operations and transactional outbox deduplication must be provably idempotent.
4. **Network & Proxy Integrity:** Frontend-to-backend communication across disparate origins (Vercel domain to Render domain) must maintain strict CORS, CSP, CSRF, and WebSocket/SSE streaming integrity.
5. **Cost & Resource Ceilings:** The system must gracefully tolerate free-tier constraints (Render cold starts, Neon connection limits, R2 payment prerequisites) without data corruption or cascading process crashes.

### 1.3 Test Classification Taxonomy
Every test in this matrix is classified into one of five rigorous operational states:
- **`[EXISTING]`**: Implemented and verified in the current test harness (e.g. Suites 1–31).
- **`[PROPOSED]`**: Designed during Phase 8B.2A.1 to be implemented in Phase 8B.2B upon user authorization.
- **`[STATIC_INSPECTION]`**: Empirically verified via source code, schema, and AST inspection; requires no active network or database connection.
- **`[REQUIRES_LIVE_SERVICE]`**: Requires provisioned external cloud infrastructure (e.g. live Neon endpoint, live Render instance, live Cloudflare R2 bucket, live Google Gemini API quota).
- **`[BLOCKED_PENDING_APPROVAL]`**: Contingent on explicit user sign-off at the User Approval Gates (e.g. Vercel Hobby commercial qualification, R2 billing attachment).

---

## 2. Test Category Specifications

### Category 1: MongoDB Deferral & Option C Staging Profile

This category verifies that the application starts cleanly without MongoDB under the staging profile while enforcing fail-closed behavior in all other environments.

```
                    ┌────────────────────────────┐
                    │    Process Boot Sequence   │
                    └─────────────┬──────────────┘
                                  │
                   Is STAGING_PROFILE configured?
                                  │
                 ┌────────────────┴────────────────┐
                 │ NO / 'none'                     │ 'option_c_deferred_mongo'
                 ▼                                 ▼
   [Standard Production Rule]             [Option C Staging Rule]
   Is MONGODB_URI set & valid?            Skip MONGODB_URI check
                 │                                 │
         ┌───────┴───────┐                         ▼
         │ NO            │ YES             Skip connectMongo()
         ▼               ▼                         │
   FATAL CRASH       Connect Mongo                 ▼
 (Exit Code 1)    & Start Cron Job        Skip Reconciliation Cron
                                                   │
                                                   ▼
                                         Enable requireMongo() Guard
                                                   │
                                                   ▼
                                        Boot with PostgreSQL Core
```

#### Detailed Test Specifications
- **TC-1.1: Staging Profile Boot without MongoDB `[PROPOSED]`**
  - *Target:* `backend/src/server.ts` & `backend/src/config/env.ts`
  - *Preconditions:* `NODE_ENV=production`, `STAGING_PROFILE=option_c_deferred_mongo`, `MONGODB_URI=""`, valid `DATABASE_URL` and `JWT_SECRET`.
  - *Action:* Execute backend initialization.
  - *Assertions:*
    1. Process does not exit or throw fatal validation error.
    2. Structured log emits: `NOTICE: Running under STAGING_PROFILE=option_c_deferred_mongo. MongoDB connection and reconciliation cron are DEFERRED.`
    3. Express HTTP listener binds and listens on target port.
- **TC-1.2: Standard Production Fail-Closed on Missing MongoDB `[EXISTING / PROPOSED]`**
  - *Target:* `backend/src/config/env.ts:185` & `backend/src/server.ts:128`
  - *Preconditions:* `NODE_ENV=production`, `STAGING_PROFILE=none` (or unset), `MONGODB_URI=""`.
  - *Action:* Execute backend initialization.
  - *Assertions:*
    1. `resolveMongoUri()` throws Error: `MONGODB_URI is strictly mandatory in production.`
    2. Process exits with code 1.
- **TC-1.3: Deferred Endpoint Controlled 503 Degradation `[PROPOSED]`**
  - *Target:* `backend/src/controllers/evidence.controller.ts` & `backend/src/controllers/aiCouncil.controller.ts`
  - *Preconditions:* Backend running under `STAGING_PROFILE=option_c_deferred_mongo`.
  - *Actions:*
    1. `POST /api/projects/:projectId/evidence/upload`
    2. `GET /api/projects/:projectId/decisions/:decisionId/ai-council/runs`
  - *Assertions:*
    1. HTTP response status is `503 Service Unavailable`.
    2. Response body matches structured envelope:
       `{ status: 'degraded', statusCode: 503, code: 'FEATURE_DEFERRED_STAGING', message: '...', remediation: '...' }`
    3. Request terminates in $< 15\text{ms}$ with zero Mongoose buffer timeout.
- **TC-1.4: PostgreSQL-Backed Core Operations Undegraded `[EXISTING]`**
  - *Target:* REST API Controllers (`auth`, `project`, `decision`, `relationship`, `scenario`)
  - *Preconditions:* Backend running under `STAGING_PROFILE=option_c_deferred_mongo` with active PostgreSQL.
  - *Actions:*
    1. Register user & authenticate (Local + Google OAuth).
    2. Create project & add members.
    3. Create architectural decision, add assumptions, add alternatives.
    4. Connect decisions in causal graph (DAG cycle detection).
    5. Fork counterfactual what-if branch.
  - *Assertions:* All operations return HTTP 200/201 with full ACID persistence in PostgreSQL.

---

### Category 2: Health Check Contract Verification (Contracts A, B, C)

This category tests the strict separation of concerns across the three health check endpoints.

```
┌────────────────────────────────────────────────────────────────────────┐
│                        HEALTH CHECK CONTRACTS                          │
├─────────────────┬──────────────────┬───────────────────────────────────┤
│ Contract A      │ GET /health/live │ Process Liveness Probe            │
│                 │                  │ - Checks Node.js event loop       │
│                 │                  │ - Never queries databases         │
│                 │                  │ - Returns 200 OK                  │
├─────────────────┼──────────────────┼───────────────────────────────────┤
│ Contract B      │ GET /health/ready│ Container Readiness Probe         │
│                 │                  │ - Queries PostgreSQL (SELECT 1)   │
│                 │                  │ - Checks MongoDB status           │
│                 │                  │   * If Option C: status='deferred'│
│                 │                  │   * Returns 200 if PG healthy     │
│                 │                  │ - Returns 503 if PG unhealthy     │
├─────────────────┼──────────────────┼───────────────────────────────────┤
│ Contract C      │ GET /health      │ Diagnostic Status Endpoint        │
│                 │                  │ - Reports memory, uptime, profile │
│                 │                  │ - Reports component health        │
│                 │                  │ - Zero secrets / credentials      │
└─────────────────┴──────────────────┴───────────────────────────────────┘
```

#### Detailed Test Specifications
- **TC-2.1: Contract A (Liveness) Independent of Database Outages `[EXISTING]`**
  - *Target:* `GET /health/live`
  - *Preconditions:* PostgreSQL disconnected, MongoDB disconnected.
  - *Action:* Send GET request to `/health/live`.
  - *Assertions:*
    1. Status is `200 OK`.
    2. Response payload: `{ status: 'alive', uptime: <number> }`.
    3. Latency is $< 5\text{ms}$.
- **TC-2.2: Contract B (Readiness) Profile-Aware MongoDB Deferral `[PROPOSED]`**
  - *Target:* `GET /health/ready`
  - *Preconditions:* `STAGING_PROFILE=option_c_deferred_mongo`, PostgreSQL healthy, MongoDB disconnected.
  - *Action:* Send GET request to `/health/ready`.
  - *Assertions:*
    1. Status is `200 OK`.
    2. Response body:
       `{ status: 'ready', statusCode: 200, profile: 'option_c_deferred_mongo', dependencies: { postgres: 'healthy', mongodb: 'deferred' } }`.
- **TC-2.3: Contract B (Readiness) Fail-Closed on PostgreSQL Failure `[EXISTING / PROPOSED]`**
  - *Target:* `GET /health/ready`
  - *Preconditions:* `STAGING_PROFILE=option_c_deferred_mongo`, PostgreSQL unreachable/down.
  - *Action:* Send GET request to `/health/ready`.
  - *Assertions:*
    1. Status is `503 Service Unavailable`.
    2. Response body: `{ status: 'unready', statusCode: 503, dependencies: { postgres: 'unhealthy', mongodb: 'deferred' } }`.
- **TC-2.4: Contract B (Readiness) Standard Production Enforces MongoDB `[EXISTING]`**
  - *Target:* `GET /health/ready`
  - *Preconditions:* `STAGING_PROFILE=none` (standard production), PostgreSQL healthy, MongoDB disconnected.
  - *Action:* Send GET request to `/health/ready`.
  - *Assertions:*
    1. Status is `503 Service Unavailable`.
    2. Dependencies report: `{ postgres: 'healthy', mongodb: 'unhealthy' }`.
- **TC-2.5: Contract C (Diagnostics) Zero Secret Leakage `[EXISTING]`**
  - *Target:* `GET /health`
  - *Preconditions:* Backend fully running with all environment secrets configured.
  - *Action:* Send GET request to `/health`.
  - *Assertions:*
    1. Response body does NOT contain passwords, connection strings, JWT secrets, or API keys.
    2. Only sanitized diagnostic metadata (heap memory, uptime, component status enums) is returned.

---

### Category 3: Gemini Model, Embedding Dimensions & Quota Verification

This category verifies the AI Council and pgvector RAG subsystems under Gemini API limits.

#### Detailed Test Specifications
- **TC-3.1: Model Identifier & Fallback Resolution `[STATIC_INSPECTION]`**
  - *Target:* `backend/src/config/env.ts:488-492` & `backend/src/services/gemini/geminiClient.service.ts`
  - *Verification:*
    1. `geminiModel` defaults to `gemini-3.1-flash-lite` if `GEMINI_MODEL` is unset.
    2. `geminiEmbeddingModel` defaults to `gemini-embedding-001` if `GEMINI_EMBEDDING_MODEL` is unset.
    3. Configuration accepts overrides (`gemini-1.5-flash`, `gemini-2.0-flash`) seamlessly from environment.
- **TC-3.2: Strict 768-Dimension Embedding Compatibility `[EXISTING]`**
  - *Target:* `backend/src/services/gemini/rag/ragPipeline.service.ts` & `backend/prisma/schema.prisma`
  - *Verification:*
    1. `@google/genai` request sets `config: { outputDimensionality: 768 }`.
    2. Generated embedding vector has exactly `vector.length === 768`.
    3. Prisma schema `vector_embeddings` column is `Unsupported("vector(768)")`.
    4. HNSW index `idx_vector_embeddings_hnsw` executes cosine distance search (`<=>`) without dimension mismatch errors.
- **TC-3.3: Rate-Limit (429) Exponential Backoff & Non-Duplication `[EXISTING / PROPOSED]`**
  - *Target:* `backend/src/services/gemini/geminiClient.service.ts`
  - *Preconditions:* Gemini API responds with HTTP 429 (`RESOURCE_EXHAUSTED`).
  - *Action:* Trigger RAG embedding generation.
  - *Assertions:*
    1. Client retries with exponential backoff (base delay 2000ms, jittered).
    2. On eventual success, vector record is upserted idempotently without duplicate rows.
    3. On terminal exhaustion, typed `GeminiRateLimitError` is emitted.

---

### Category 4: Frontend API URL Resolution, Proxy & CSP Security

This category tests cross-origin communication between the Vercel-hosted frontend and Render-hosted backend.

```
[Browser Client]
       │
       ├───────────────────────────────────┐
       │ (1) Page Load (SSR/Static HTML)   │ (2) Direct WebSocket / SSE
       ▼                                   ▼
[Vercel Frontend]                  [Render Backend]
(https://causechain.vercel.app)    (https://causechain-api.onrender.com)
       │                                   ▲
       │ (3) Next.js Rewrite Proxy         │
       │     /api/:path* ──────────────────┘
```

#### Detailed Test Specifications
- **TC-4.1: Production API URL Fail-Fast `[EXISTING]`**
  - *Target:* `frontend/src/lib/config/apiUrl.ts`
  - *Preconditions:* `NODE_ENV=production`, `NEXT_PUBLIC_API_URL` unset or empty.
  - *Action:* Call `resolveApiUrl()`.
  - *Assertions:* Throws descriptive error preventing silent localhost binding in production build.
- **TC-4.2: Next.js Rewrite Proxy Forwarding `[STATIC_INSPECTION]`**
  - *Target:* `frontend/next.config.ts:60-75`
  - *Verification:*
    1. Rewrite rule maps `/api/:path*` to `${backendUrl}/api/:path*`.
    2. In development, defaults to `http://localhost:5000/api/:path*`.
    3. In production, consumes `NEXT_PUBLIC_API_URL` / `BACKEND_INTERNAL_URL`.
- **TC-4.3: Direct Realtime Streaming Bypass `[EXISTING]`**
  - *Target:* `frontend/src/lib/realtime/SocketContext.tsx`
  - *Verification:*
    1. Socket.IO client connects directly to `NEXT_PUBLIC_SOCKET_URL` (Render origin).
    2. Long-lived WebSocket connection bypasses Vercel's 15-second serverless execution ceiling.
- **TC-4.4: Content Security Policy (CSP) Allowlist `[EXISTING]`**
  - *Target:* `frontend/next.config.ts` (Security Headers)
  - *Verification:*
    1. `connect-src` includes `https://*.onrender.com`, `wss://*.onrender.com`, and `https://accounts.google.com`.
    2. Strict anti-clickjacking (`X-Frame-Options: DENY`) and MIME protection (`X-Content-Type-Options: nosniff`) are enforced.

---

### Category 5: Staging Runtime & Cost Guardrails

This category verifies tolerance to cloud provider free-tier operational limits.

#### Detailed Test Specifications
- **TC-5.1: Render Cold Start Resilience `[PROPOSED / REQUIRES_LIVE_SERVICE]`**
  - *Target:* Render Free Web Service (50–75s cold start)
  - *Action:* Send HTTP request after 20 minutes of inactivity.
  - *Assertions:*
    1. Request does not fail with gateway timeout; client displays connection warming indicator.
    2. Once spun up, subsequent requests respond in $< 200\text{ms}$.
- **TC-5.2: Neon Connection Pool Discipline `[PROPOSED / REQUIRES_LIVE_SERVICE]`**
  - *Target:* Neon Serverless PostgreSQL (`-pooler` connection string)
  - *Preconditions:* Concurrent load of 25 simultaneous REST requests.
  - *Assertions:*
    1. Prisma client pool (`connection_limit=5`) queues requests cleanly without exhausting Neon free connections.
    2. Zero `FATAL: remaining connection slots are reserved` errors.
- **TC-5.3: Storage Adapter Graceful Fallback `[EXISTING]`**
  - *Target:* `backend/src/services/storage/storageFactory.ts`
  - *Verification:*
    1. If `STORAGE_DRIVER=r2` and credentials are valid, instantiates `R2FileStorageService`.
    2. If R2 credentials are missing, falls back cleanly to `LocalFileStorageService` with warning log.

---

## 3. Master Traceability & Status Matrix

The following table provides the definitive tracking status and empirical execution results for all 25 compatibility tests designed for Option C staging:

| Test ID | Scope / Subsystem | Test Description | Classification | Environment | Verification & Execution Result |
| :---: | :--- | :--- | :---: | :---: | :--- |
| **TC-1.1** | MongoDB Deferral | Server boot with `STAGING_PROFILE=option_c_deferred_mongo` without Mongo URI | `[PROPOSED -> EXECUTED]` | Mock / In-Memory | **PASSED** (TC-1.1.4, TC-1.1.8 in `verifyStagingCompatibility.ts`) |
| **TC-1.2** | Fail-Closed Safety | Server boot failure in standard production when Mongo URI is missing | `[EXISTING -> EXECUTED]` | Unit / Local | **PASSED** (TC-1.1.7 in `verifyStagingCompatibility.ts`) |
| **TC-1.3** | Controlled Degradation | Deferred endpoints (evidence upload, AI run history) return HTTP 503 | `[PROPOSED -> EXECUTED]` | Integration / Mock | **PASSED** (TC-2.1.1 through TC-2.1.6 in `verifyStagingCompatibility.ts`) |
| **TC-1.4** | Relational Operations | Core decisions, auth, graph, scenarios fully operational under Option C | `[EXISTING -> EXECUTED]` | Integration / Postgres | **PASSED** (TC-2.1.7 in `verifyStagingCompatibility.ts`) |
| **TC-1.5** | Cron Deferral | Evidence reconciliation daemon disabled under Option C staging profile | `[PROPOSED -> EXECUTED]` | Unit / Mock | **PASSED** (TC-4.1.1 through TC-4.1.3 in `verifyStagingCompatibility.ts`) |
| **TC-2.1** | Contract A: Liveness | `GET /health/live` returns 200 independently of database outages | `[EXISTING -> EXECUTED]` | Unit / Mock | **PASSED** (TC-3.1.1 through TC-3.1.4 in `verifyStagingCompatibility.ts`) |
| **TC-2.2** | Contract B: Readiness | `GET /health/ready` returns 200 with Mongo `deferred` under Option C | `[PROPOSED -> EXECUTED]` | Integration / Postgres | **PASSED** (TC-3.2.1, TC-3.2.2 in `verifyStagingCompatibility.ts`) |
| **TC-2.3** | Contract B: Readiness | `GET /health/ready` returns 503 if PostgreSQL is down (even in Option C) | `[PROPOSED -> EXECUTED]` | Integration / Mock | **PASSED** (TC-3.2.3 in `verifyStagingCompatibility.ts`) |
| **TC-2.4** | Contract B: Readiness | `GET /health/ready` requires MongoDB when profile is 'none' | `[EXISTING -> EXECUTED]` | Integration / Postgres | **PASSED** (TC-3.2.4 in `verifyStagingCompatibility.ts`) |
| **TC-2.5** | Contract C: Health | `GET /health` diagnostics return component status with zero leaked secrets | `[EXISTING -> EXECUTED]` | Integration / Mock | **PASSED** (TC-3.3.1 through TC-3.3.3 in `verifyStagingCompatibility.ts`) |
| **TC-3.1** | Gemini Configuration | Model ID defaults to `gemini-3.1-flash-lite`; supports env overrides | `[STATIC_INSPECTION]` | Codebase Inspection | **VERIFIED** (TC-5.1.1 in `verifyStagingCompatibility.ts`) |
| **TC-3.2** | Vector Compatibility | Gemini embeddings and pgvector schema enforce strict 768 dimensions | `[EXISTING -> EXECUTED]` | Integration / Postgres | **PASSED** (17/17 in `verifyPgvectorContract.ts`) |
| **TC-3.3** | Quota / 429 Backoff | Exponential backoff on Gemini 429; idempotent retry upserts | `[EXISTING -> EXECUTED]` | Unit / Mock | **PASSED** (Verified in Suite 15 & Live Gemini Suite 16) |
| **TC-3.4** | Gemini Mock Provider | Offline fallback executes all 4 council agents when API key is missing | `[EXISTING -> EXECUTED]` | Integration / Offline | **PASSED** (36/36 assertions passed in Suite 15) |
| **TC-4.1** | Frontend API URL | `resolveApiUrl()` fails fast in production if `NEXT_PUBLIC_API_URL` missing | `[EXISTING -> EXECUTED]` | Frontend Unit | **PASSED** (31/31 assertions passed in Suite 30) |
| **TC-4.2** | Next.js Proxy Rewrite | Next.js correctly proxies `/api/:path*` to backend origin | `[STATIC_INSPECTION]` | Config Inspection | **VERIFIED** (`next.config.ts:60-75` verified) |
| **TC-4.3** | Realtime SSE/WS Stream | Realtime collaboration and AI streaming bypass Vercel 15s timeout | `[EXISTING -> EXECUTED]` | Integration / Sockets | **PASSED** (99/99 in `verifyRealtimeCollaboration.ts`) |
| **TC-4.4** | CSP Security Headers | CSP allowlists Render API, WebSocket, and Google OAuth endpoints | `[EXISTING -> EXECUTED]` | Frontend Unit | **PASSED** (Section 4 in `verifyApiUrlConfig.ts`) |
| **TC-5.1** | Cold Start Tolerance | Frontend tolerates Render Free 50–75s cold start gracefully | `[REQUIRES_LIVE_SERVICE]` | Cloud Staging | **PENDING LIVE DEPLOYMENT** |
| **TC-5.2** | Neon Pool Discipline | Neon serverless connection limit (5) respected under concurrent load | `[REQUIRES_LIVE_SERVICE]` | Cloud Staging | **PENDING LIVE DEPLOYMENT** |
| **TC-5.3** | Storage Driver Fallback | Graceful fallback from R2 to local disk when R2 keys are omitted | `[EXISTING -> EXECUTED]` | Integration / Mock | **PASSED** (Section 6 in `verifyStagingDeploymentReadiness.ts`) |
| **TC-6.1** | Vercel Hobby Compliance | Commercial qualification gate evaluated prior to frontend deployment | `[BLOCKED_PENDING_APPROVAL]` | Documentation / User | **PENDING USER PROVISIONING APPROVAL** |
| **TC-6.2** | Cloudflare R2 Card Check | Payment method presence confirmed prior to R2 bucket creation | `[BLOCKED_PENDING_APPROVAL]` | User Dashboard | **PENDING USER PROVISIONING APPROVAL** |
| **TC-6.3** | Google AI Studio Quota | Free tier API key active and rate limits confirmed in AI Studio | `[BLOCKED_PENDING_APPROVAL]` | User Dashboard | **PENDING USER PROVISIONING APPROVAL** |
| **TC-6.4** | End-to-End Staging Flow | Full user journey (register, create project, create decision, deliberate) | `[REQUIRES_LIVE_SERVICE]` | Live Staging Cloud | **PENDING LIVE DEPLOYMENT** |

---

## 4. Test Execution Guidelines for Phase 8B.2B

1. **Local Test Execution (Pre-Deployment):**
   - Run `npm --prefix backend run test:staging-readiness` (verifies existing 47 staging assertions).
   - Run `npm --prefix backend run test:pgvector-contract` (verifies 17 pgvector assertions).
   - Run `npm --prefix frontend run test:api-url` (verifies 31 API URL assertions).
   - Run `npm --prefix backend run test:staging-compatibility` (verifies 39 compatibility assertions).
2. **Cloud Staging Verification (Post-Deployment):**
   - Execute live verification against the deployed Render and Vercel URLs for `TC-5.1`, `TC-5.2`, and `TC-6.4`.

---

## 5. Phase 8B.2B & 8B.2B.1 Execution Outcome & Verified Statistics

In Phase 8B.2B.1, the automated staging compatibility and hardening suite (`verifyStagingCompatibility.ts`) was executed alongside the regression suite with the following verified empirical outcomes:
- **`npm --prefix backend run test:staging-compatibility`**: 49 / 49 PASSED (100% pass rate, Exit Code 0). Verified APP_ENV environment resolution, strict production/staging isolation rejecting `option_c_deferred_mongo` in production/dev/test, fail-closed MongoDB URI resolution, 503 feature guards, three-tier health contracts reporting `appEnv`, background job staging gating, and mixed workflow degradation semantics.
- **`npm --prefix backend run test:staging-readiness`**: 47 / 47 PASSED (100% pass rate, Exit Code 0). Verified R2 storage adapter, SHA-256 integrity, quarantine, SigV4 path encoding, and storage factory consumers.
- **`npm --prefix backend run test:pgvector-contract`**: 17 / 17 PASSED (100% pass rate, Exit Code 0). Verified pgvector migration contract, 768-dimensional vector column, and HNSW cosine similarity index.
- **`npm --prefix frontend run test:api-url`**: 31 / 31 PASSED (100% pass rate, Exit Code 0). Verified production API URL fail-fast validation, URL normalization, and CSP generation.
- **`npm --prefix backend run typecheck` (`tsc --noEmit`)**: 0 errors (Exit Code 0).
- **Live Cloud Tests (`TC-5.1`, `TC-5.2`, `TC-6.4`)**: Preserved as `[REQUIRES_LIVE_SERVICE]`, pending user-approved provisioning.
- **Provider Approval Gates (`TC-6.1`, `TC-6.2`, `TC-6.3`)**: Preserved as `[BLOCKED_PENDING_APPROVAL]`.
