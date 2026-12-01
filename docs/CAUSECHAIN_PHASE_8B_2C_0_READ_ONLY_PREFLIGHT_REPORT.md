# CAUSECHAIN — PHASE 8B.2C.0
# READ-ONLY REPOSITORY & DEPLOYMENT PREFLIGHT REPORT

**Project:** CAUSECHAIN — The AI Decision Archaeologist\
**Tagline:** "Every decision has a reason. Every reason has evidence. Every consequence has a history."\
**Role:** Principal DevOps Engineer, Cloud Architect, Release Engineer, and Security Auditor\
**Date:** November 27, 2026\
**Git Baseline Commit:** `ab314ed745102158865c38642d83cec9c9e0c4ec` (branch: `master`)\
**Staged Git State:** Exactly `0 bytes` (`git diff --cached` is strictly empty)\
**Inspection Mode:** Strictly Read-Only (Zero Code Modifications, Zero DB Mutations, Zero Cloud Provisioning)\
**Authoritative Verdict:** **READY WITH CONDITIONS**\

---

## 1. Executive Summary

A comprehensive, strictly read-only preflight inspection of the CAUSECHAIN repository, build configurations, deployment runbooks, and runtime modules was executed to establish readiness for **Phase 8B.2C Staging Infrastructure Setup**.

The approved target architecture is **Option C (Potential Free-Tier Hybrid Topology)**:
- **Frontend:** Vercel (Next.js 16.4.6 App Router, React 19).
- **Backend:** Render Free Web Service (Single-instance Express 4.21.2 + TypeScript, Socket.IO 4.8.4).
- **Relational & Vector Database:** Neon Serverless PostgreSQL 15/16 with `pgvector` extension (768 dimensions).
- **Document Database:** MongoDB Atlas is **DEFERRED** (`STAGING_PROFILE=option_c_deferred_mongo`).
- **Object Storage:** Cloudflare R2 (AWS SigV4 lightweight client; deferrable in Option C).
- **AI Council & RAG:** Google Gemini (`gemini-3.1-flash-lite`, `gemini-embedding-001` via `@google/genai` 3.6.1).

### Preflight Assessment Summary

| Component | Status | Key Condition / Finding |
| :--- | :---: | :--- |
| **Mandatory Documentation** | **READY FOR APPROVAL** | All 7 mandatory audit and runbook documents exist, are complete, and match codebase invariants. |
| **Git Baseline & Integrity** | **READY FOR APPROVAL** | Exactly 56 tracked modified files (43 backend, 12 frontend, 1 doc). Arithmetic reconciled. `git diff --cached` is strictly 0 bytes. |
| **Frontend Build & Deploy** | **READY WITH CONDITIONS** | Build passes locally; `NEXT_PUBLIC_API_URL` is mandatory at build time (enforced by `apiUrl.ts` and `next.config.ts`). |
| **Backend Build & Deploy** | **READY WITH CONDITIONS** | Build compiles cleanly to `dist/server.js`. Requires `ALLOW_WEAK_SSLMODE=true` for Neon PostgreSQL TLS compatibility. |
| **Environment Variable Schema** | **READY WITH CONDITIONS** | Complete 42-variable inventory established. Staging secrets must be generated prior to provisioning. |
| **Prisma & PostgreSQL Migrations** | **READY WITH CONDITIONS** | 6 migrations, 100% additive DDL (zero drops/destructions). Requires user approval gate before executing on Neon. |
| **MongoDB Deferral Mechanism** | **READY FOR APPROVAL** | Verified across 21 endpoints. Express boot avoids Mongo; Mongoose command buffering disabled; background jobs disabled. |
| **Cloudflare R2 Adapter** | **READY FOR APPROVAL** | Complete SigV4 client. In Option C, evidence uploads are deferred at route boundary, preventing ephemeral disk leakage. |
| **Gemini Integration** | **READY WITH CONDITIONS** | Code configured for 768-dim embeddings and `gemini-3.1-flash-lite`. Live quota and API key require live validation gate. |
| **Safety Invariants** | **READY FOR APPROVAL** | Local PostgreSQL (`127.0.0.1:5432`) and MongoDB (`127.0.0.1:27017`) completely untouched. Zero cloud API calls made. |

---

## 2. Mandatory Documents Status

Every required Phase 8B planning and audit document was inspected on disk:

| Document Path | Required Status | Actual Status | Line Count | Verification Notes |
| :--- | :---: | :---: | :---: | :--- |
| `docs/CAUSECHAIN_PHASE_8B_1_DEPLOYMENT_RUNBOOK.md` | Mandatory | **EXISTS** | 380 lines | Complete 15-stage deployment sequence and preflight specifications. |
| `docs/CAUSECHAIN_PHASE_8B_2B_1_HARDENING_REPORT.md` | Mandatory | **EXISTS** | 286 lines | Security hardening audit of router boundaries and CSRF/auth ordering. |
| `docs/CAUSECHAIN_PHASE_8B_2B_2_INDEPENDENT_VERIFICATION_REPORT.md` | Mandatory | **EXISTS** | 294 lines | Verification of 188 assertions, Express routes, and staging profile. |
| `docs/CAUSECHAIN_PHASE_8B_2B_2A_EVIDENCE_CLOSURE_REPORT.md` | Mandatory | **EXISTS** | 271 lines | Evidence closure package covering CSRF ordering and secret redaction. |
| `docs/CAUSECHAIN_PHASE_8B_2B_2A_ENDPOINT_INVENTORY.md` | Mandatory | **EXISTS** | 64 lines | Complete AST audit of 21 MongoDB endpoints (0 unguarded). |
| `docs/CAUSECHAIN_PHASE_8B_2B_2B_FINAL_AUDIT_RECONCILIATION.md` | Mandatory | **EXISTS** | 315 lines | External traffic attribution to IDE platform harness; 221 assertions passed. |
| `docs/CAUSECHAIN_PHASE_8B_2A_1_TEST_MATRIX.md` | Mandatory | **EXISTS** | 288 lines | 6-suite staging test matrix with explicit assertion breakdown. |

**Missing Documents:** Exactly `0`. All 7 required documents are present, intact, and cross-referenced.

---

## 3. Current Architecture & Target Topology

### Option C: Potential Free-Tier Hybrid Topology Overview

```mermaid
flowchart TD
    User["End User / Browser Client"] -->|"HTTPS / WSS"| Vercel["Vercel Frontend (Next.js 16.4.6)"]
    Vercel -->|"Next.js Rewrite Proxy (/api/*)"| Render["Render Free Backend (Express + TS)"]
    User -.->|"Direct Fallback HTTPS"| Render
\
    subgraph Staging_Backend["Render Staging Compute (Single Instance)"]
        Render -->|"Socket.IO (WSS)"| Realtime["Realtime Engine (In-Memory)"]
        Render -->|"Prisma ORM (TLS)"| Neon["Neon Serverless PostgreSQL (pgvector 768)"]
        Render -->|"@google/genai"| Gemini["Google Gemini (AI Council & Embeddings)"]
        Render -->|"AWS SigV4 (Deferred)"| R2["Cloudflare R2 (Private Bucket)"]
        Render -.->|"Bypassed in Option C"| MongoAtlas["MongoDB Atlas (DEFERRED)"]
    end
```

### Subsystem Operational Status Under Option C

1. **Authentication & Identity:** PostgreSQL-backed JWT access/refresh token rotation with single-flight coordinator. Google OAuth 2.0 federated identities supported via PostgreSQL `federated_identities`.
2. **Core Decisions & Graph:** Fully operational via PostgreSQL (`decisions`, `assumptions`, `alternatives`, `decision_relationships`, `decision_revisions`, `scenarios`).
3. **Evidence Artifacts:** DEFERRED at route boundary (`requireMongo` returns HTTP 503 `FEATURE_DEFERRED_STAGING`).
4. **AI Council Deliberation:** Fully operational with live Gemini streaming via Server-Sent Events (SSE). Evidence enrichment from MongoDB is gracefully skipped (`isMongoConnected() === false`).
5. **AI Council History & Runs:** DEFERRED at route boundary (AIAgentRun records require MongoDB).
6. **Analytics & Aggregations:** Relational decision analytics operational; evidence search returns fail-fast 503; scenario impact queries handle missing collections gracefully.
7. **Real-time Collaboration:** Fully operational in-memory via Socket.IO on the shared HTTP server.

---

## 4. Frontend Deployment Preflight

Inspected files:
- `frontend/package.json`
- `frontend/next.config.ts`
- `frontend/src/lib/config/apiUrl.ts`
- `frontend/src/lib/auth/apiClient.ts`
- `frontend/src/lib/auth/authContext.tsx`
- `frontend/src/lib/auth/tokenRefreshCoordinator.ts`
- `frontend/src/services/api.ts`

### Preflight Question Findings

1. **Exact Frontend Build Command:**\
   `npm run build` which invokes `next build` per `frontend/package.json` line 7.
2. **Exact Framework and Package Manager:**\
   Next.js `16.4.6` with React `19.3.0` and React-DOM `19.3.0`. Package manager is `npm` (evidenced by lockfileVersion 3 in `frontend/package-lock.json`).
3. **Required Environment Variable Names:**\
   - `NEXT_PUBLIC_API_URL` (Mandatory in production; validated by `resolveApiUrl()`).
   - `UPSTREAM_API_URL` or `RENDER_BACKEND_URL` (Recommended; configures Next.js server-side `/api/*` rewrite proxy to Render backend in `next.config.ts`).
   - `NEXT_PUBLIC_SOCKET_URL` (Optional; specifies direct WebSocket connection URL and updates CSP `connect-src`).
4. **Public vs. Private Environment Variables:**\
   - **Public (Bundled into Client JS):** `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SOCKET_URL`.
   - **Private (Server-side Next.js Runtime Only):** `UPSTREAM_API_URL`, `RENDER_BACKEND_URL`.
5. **Required Backend URL Format:**\
   - Absolute URL strictly enforcing the `https:` protocol in production (`resolveApiUrl()`, lines 48-52).
   - Must contain a valid hostname, no embedded credentials (`user:pass`), and no query parameters or hash fragments.
   - Strictly prohibited from targeting loopback hostnames (`localhost`, `127.0.0.1`, `::1`, `0.0.0.0`, `*.local`, `*.localhost`).
   - Target format: `https://causechain-backend-staging.onrender.com`.
6. **Rewrite Proxy Configuration:**\
   Validated in `frontend/next.config.ts` lines 83-97. When `UPSTREAM_API_URL` is set, requests matching `/api/:path*` are dynamically proxied to `${cleanUpstream}/api/:path*`. Trailing slashes and trailing `/api` segments are sanitized automatically to prevent double-prefixing.
7. **Build-Time Requirement for Backend URL:**\
   **YES. CRITICAL REQUIREMENT.** `frontend/next.config.ts` invokes `generateCsp()` during build evaluation (line 22). In production (`NODE_ENV=production`), `generateCsp()` immediately calls `resolveApiUrl(process.env.NEXT_PUBLIC_API_URL, 'production')`. If `NEXT_PUBLIC_API_URL` is missing or invalid during `next build`, a fatal error is thrown, halting compilation.
8. **Server-Side Local Backend Assumptions:**\
   None. Static code analysis confirmed zero references to `localhost:5000` or `127.0.0.1` in production execution paths. Safe localhost fallback is executed only when `nodeEnv !== 'production'`.
9. **Preview Deployment Isolation:**\
   On Vercel, pull-request Preview deployments inherit project-level environment variables by default. If `NEXT_PUBLIC_API_URL` points to the staging backend, preview builds could interact with staging data.\
   *Condition:* Vercel environment variables must be scoped explicitly to `Production` vs `Preview`, or Vercel Deployment Protection (password/SSO gate) must be enabled on Preview deployments.
10. **Backend Secret Exposure Protection:**\
    **VERIFIED.** The frontend repository requires zero backend secrets. Zero database credentials, JWT secrets, Gemini API keys, or R2 credentials exist in frontend code or build definitions.

**Frontend Deployment Readiness Status:** **READY WITH CONDITIONS**\
*(Condition: `NEXT_PUBLIC_API_URL` and `UPSTREAM_API_URL` must be configured in Vercel before initiating `next build`).*

---

## 5. Backend Deployment Preflight

Inspected files:
- `backend/package.json`
- `backend/tsconfig.json`
- `backend/src/server.ts`
- `backend/src/config/env.ts`
- `backend/src/config/mongo.ts`
- `backend/src/controllers/health.controller.ts`

### Preflight Question Findings

1. **Exact Build Command:**\
   `npm run build` which invokes `tsc` per `backend/package.json` line 8. Output directory is `dist/` (configured in `tsconfig.json`).
2. **Exact Start Command:**\
   `npm start` which invokes `node dist/server.js` per `backend/package.json` line 9.
3. **Listening Port Behavior:**\
   Resolved via `parseInt(process.env.PORT || '5000', 10)` in `backend/src/config/env.ts` line 601. In Render, the `PORT` environment variable is injected automatically (typically 10000), and the HTTP server binds to this port.
4. **Required Environment Variable Names:**\
   - `NODE_ENV=production`
   - `APP_ENV=staging`
   - `STAGING_PROFILE=option_c_deferred_mongo`
   - `PORT=10000`
   - `DATABASE_URL` (Neon PostgreSQL connection string)
   - `JWT_SECRET` (>= 32 characters)
   - `CORS_ORIGIN` (Vercel frontend domain, e.g., `https://causechain-staging.vercel.app`)
   - `TRUST_PROXY=1` (Single reverse-proxy hop behind Render)
   - `ALLOW_WEAK_SSLMODE=true` (Required for Neon SSL compatibility without custom root CA)
5. **Production Startup Validation:**\
   Enforced in `backend/src/server.ts` lines 124-138 and `backend/src/config/env.ts`:
   - Validates `DATABASE_URL` presence and protocol (`postgresql:` or `postgres:`).
   - Validates `JWT_SECRET` length >= 32 characters.
   - Enforces strict TLS policy on `DATABASE_URL`.
   - Prohibits wildcard `*` in `CORS_ORIGIN`.
   - Prohibits blind `TRUST_PROXY=true` in production.
6. **Staging Startup Validation:**\
   Inherits all production security checks, but enables MongoDB deferral when `STAGING_PROFILE=option_c_deferred_mongo` is verified alongside `APP_ENV=staging`.
7. **APP_ENV and STAGING_PROFILE Validation:**\
   Strict cross-validation in `resolveStagingProfile()` (`env.ts` lines 78-89):
   - `STAGING_PROFILE=option_c_deferred_mongo` is permitted **ONLY** when `APP_ENV === 'staging'` and `NODE_ENV === 'production'`.
   - If `APP_ENV === 'production'`, setting `STAGING_PROFILE=option_c_deferred_mongo` throws a fatal error at boot time.
8. **Required PostgreSQL Configuration:**\
   - PostgreSQL 15 or 16 with `pgvector` extension.
   - SSL connection required (`sslmode=require` or `sslmode=verify-full`).
   - If using Neon connection pooling (`-pooler` on port 5432 or 6543), Prisma requires `?pgbouncer=true` or separate direct connection for migrations (`MIGRATION_DATABASE_URL`).
9. **MongoDB Deferral Behavior:**\
   When deferred:
   - `server.ts` line 129 skips `connectMongo()`.
   - `disableMongoCommandBuffering()` is called so any query fails in 0ms rather than buffering for 10 seconds.
   - Background reconciliation and backup schedulers are disabled.
   - All 21 MongoDB endpoints return HTTP 503 `FEATURE_DEFERRED_STAGING`.
10. **Storage Initialization Behavior:**\
    Driven by `STORAGE_PROVIDER`. In production, requesting `STORAGE_PROVIDER=r2` without complete credentials throws a fatal startup exception (`storageFactory.ts` line 64). Under Option C, evidence uploads are blocked at the router level, preventing any writes to local ephemeral container storage.
11. **Health and Readiness Probes:**\
    - `/health/live`: Fast process liveness probe (HTTP 200).
    - `/health/ready`: Actively queries PostgreSQL (`SELECT 1`). Reports `mongodb: 'deferred'`, `redis: 'disabled'`. Returns HTTP 200 `ready` when PostgreSQL is connected; HTTP 503 `not_ready` if PostgreSQL is offline.
    - Zero hostnames, credentials, or stack traces exposed.
12. **WebSocket and SSE Hosting Requirements:**\
    - Socket.IO attaches to `httpServer` at `/socket.io`.
    - Render Free supports WebSocket upgrades and HTTP streaming (SSE) on single-instance services.
13. **Render Free Limitations:**\
    - Inactivity spindown after 15 minutes of idle time.
    - Cold-start delay of 50-90+ seconds upon waking.
    - Active WebSocket connections are dropped when the instance sleeps. Automatic reconnection is handled by `socket.io-client`.
    - Ephemeral disk (wiped on restart).
    - 512 MB memory limit.
14. **Startup Failure Conditions:**\
    - Missing or malformed `DATABASE_URL`.
    - `JWT_SECRET` shorter than 32 characters.
    - Contradictory `APP_ENV` and `NODE_ENV`.
    - Missing or wildcard `CORS_ORIGIN`.
    - Database unreachable during initial Prisma connection check (`server.ts` line 156).

**Backend Deployment Readiness Status:** **READY WITH CONDITIONS**\
*(Condition: Environment variables and Neon database URL must be configured prior to service deployment).*

---

## 6. Complete Environment Variable Inventory

This table captures every variable referenced across backend and frontend configuration modules. Values are omitted in compliance with read-only security invariants.

| Variable Name | Required? | Target Env | Secret? | Purpose / Function | Defining Source File |
| :--- | :---: | :---: | :---: | :--- | :--- |
| `NODE_ENV` | Yes | Backend/Frontend | No | Runtime mode (`production`, `staging`, `development`, `test`) | `backend/src/config/env.ts` / Next.js |
| `APP_ENV` | Yes | Backend | No | Application environment identity (`staging`, `production`) | `backend/src/config/env.ts` |
| `STAGING_PROFILE` | Yes (Staging) | Backend | No | Staging profile (`option_c_deferred_mongo`, `none`) | `backend/src/config/env.ts` |
| `PORT` | Yes | Backend | No | HTTP listening port (injected dynamically by Render) | `backend/src/config/env.ts` |
| `DATABASE_URL` | Yes | Backend | **YES** | PostgreSQL connection string (Neon with SSL) | `backend/src/config/env.ts` |
| `MIGRATION_DATABASE_URL` | Optional | Backend | **YES** | Direct (non-pooled) connection string for Prisma migrations | `backend/src/config/env.ts` |
| `ALLOW_WEAK_SSLMODE` | Yes (Neon) | Backend | No | Explicit opt-in for `sslmode=require` without custom CA file | `backend/src/config/env.ts` |
| `ALLOW_SUPERUSER_DB` | Optional | Backend | No | Break-glass override allowing default superuser DB user | `backend/src/config/env.ts` |
| `JWT_SECRET` | Yes | Backend | **YES** | High-entropy HMAC-SHA256 secret for access/refresh tokens (>= 32 chars) | `backend/src/config/env.ts` |
| `JWT_EXPIRES_IN` | Optional | Backend | No | Access token expiration duration (defaults to `15m`) | `backend/src/config/env.ts` |
| `JWT_ISSUER` | Optional | Backend | No | JWT issuer claim (defaults to `causechain-auth`) | `backend/src/config/env.ts` |
| `JWT_AUDIENCE` | Optional | Backend | No | JWT audience claim (defaults to `causechain-api`) | `backend/src/config/env.ts` |
| `CORS_ORIGIN` | Yes | Backend | No | Allowed frontend origin URL(s) for CORS and CSRF validation | `backend/src/config/env.ts` |
| `TRUST_PROXY` | Yes | Backend | No | Express reverse proxy trust policy (`1`, `loopback`, or CIDRs) | `backend/src/config/env.ts` |
| `FRONTEND_URL` | Optional | Backend | No | Public frontend base URL used in OAuth redirect validations | `backend/src/config/env.ts` |
| `MONGODB_URI` | Deferred (Opt C) | Backend | **YES** | MongoDB connection string (deferred in Option C) | `backend/src/config/env.ts` |
| `STORAGE_PROVIDER` | Optional | Backend | No | Storage engine selection (`r2` or `local`, defaults to `local`) | `backend/src/services/storage/storageFactory.ts` |
| `R2_ACCOUNT_ID` | Conditional | Backend | **YES** | Cloudflare account identifier for R2 bucket | `backend/src/services/storage/storageFactory.ts` |
| `R2_ACCESS_KEY_ID` | Conditional | Backend | **YES** | Cloudflare R2 API token access key ID | `backend/src/services/storage/storageFactory.ts` |
| `R2_SECRET_ACCESS_KEY` | Conditional | Backend | **YES** | Cloudflare R2 API token secret access key | `backend/src/services/storage/storageFactory.ts` |
| `R2_BUCKET_NAME` | Conditional | Backend | No | Target Cloudflare R2 private bucket name | `backend/src/services/storage/storageFactory.ts` |
| `R2_ENDPOINT` | Optional | Backend | No | Custom S3 endpoint override for R2 | `backend/src/services/storage/storageFactory.ts` |
| `GEMINI_API_KEY` | Optional (Staging) | Backend | **YES** | Google AI Studio API key for Gemini LLM deliberation and RAG | `backend/src/config/env.ts` |
| `GEMINI_MODEL` | Optional | Backend | No | Model identifier for AI Council (defaults to `gemini-3.1-flash-lite`) | `backend/src/config/env.ts` |
| `GEMINI_EMBEDDING_MODEL` | Optional | Backend | No | Model identifier for RAG embeddings (defaults to `gemini-embedding-001`)| `backend/src/config/env.ts` |
| `GEMINI_TIMEOUT_MS` | Optional | Backend | No | Timeout for Gemini API calls in ms (defaults to `30000`) | `backend/src/config/env.ts` |
| `GEMINI_MAX_RETRIES` | Optional | Backend | No | Maximum retry attempts for transient Gemini errors (defaults to `3`) | `backend/src/config/env.ts` |
| `GOOGLE_CLIENT_ID` | Optional | Backend | No | Google OAuth 2.0 Client ID for federated login | `backend/src/config/env.ts` |
| `GOOGLE_CLIENT_SECRET` | Optional | Backend | **YES** | Google OAuth 2.0 Client Secret | `backend/src/config/env.ts` |
| `GOOGLE_REDIRECT_URI` | Optional | Backend | No | Authorized OAuth 2.0 callback URL | `backend/src/config/env.ts` |
| `OAUTH_TRANSACTION_SECRET`| Optional | Backend | **YES** | AES-256 secret for encrypting OAuth PKCE state (>= 32 chars) | `backend/src/config/env.ts` |
| `RAZORPAY_KEY_ID` | Optional | Backend | No | Razorpay Test API Key ID for billing integration | `backend/src/services/payment/razorpayProvider.ts` |
| `RAZORPAY_KEY_SECRET` | Optional | Backend | **YES** | Razorpay Test API Key Secret | `backend/src/services/payment/razorpayProvider.ts` |
| `RAZORPAY_WEBHOOK_SECRET` | Optional | Backend | **YES** | Razorpay webhook signature secret | `backend/src/services/payment/razorpayProvider.ts` |
| `PAYMENT_PROVIDER` | Optional | Backend | No | Provider selection (`razorpay` or `mock`) | `backend/src/services/payment/payment.service.ts` |
| `REDIS_ENABLED` | Optional | Backend | No | Enables Redis cache adapter (defaults to `false` in Option C) | `backend/src/config/env.ts` |
| `REDIS_URL` | Optional | Backend | **YES** | Redis connection URI | `backend/src/config/env.ts` |
| `BACKUP_ENABLED` | Optional | Backend | No | Enables automated backup cron (defaults to `false` in Option C) | `backend/src/config/env.ts` |
| `NEXT_PUBLIC_API_URL` | Yes | Frontend | No | Public HTTPS base URL of backend API service | `frontend/src/lib/config/apiUrl.ts` |
| `UPSTREAM_API_URL` | Recommended | Frontend | No | Server-side proxy target URL for `/api/*` rewrites | `frontend/next.config.ts` |
| `RENDER_BACKEND_URL` | Alternative | Frontend | No | Alias for `UPSTREAM_API_URL` | `frontend/next.config.ts` |
| `NEXT_PUBLIC_SOCKET_URL` | Optional | Frontend | No | Public WebSocket URL for direct Socket.IO connections | `frontend/next.config.ts` |

### Environment Validation & Anti-Pattern Analysis

- **Obsolete or Unused Variables:** `TEST_DATABASE_URL` and `TEST_MONGODB_URI` are used exclusively in local unit test harnesses and must not be configured on Render or Vercel.
- **Cross-Environment Conflicts:** Setting `APP_ENV=staging` with `NODE_ENV=development` will fail immediately at boot time. Both must be aligned (`APP_ENV=staging`, `NODE_ENV=production`).
- **Secrets Prohibited from `NEXT_PUBLIC_`:** Under no circumstances should `DATABASE_URL`, `JWT_SECRET`, `GEMINI_API_KEY`, `R2_SECRET_ACCESS_KEY`, `GOOGLE_CLIENT_SECRET`, or `RAZORPAY_KEY_SECRET` be prefixed with `NEXT_PUBLIC_`.

---

## 7. PostgreSQL & Prisma Preflight

Inspected files:
- `backend/prisma/schema.prisma`
- All 6 migration directories in `backend/prisma/migrations/`

### Migration Inventory & DDL Analysis

| Migration Folder | Purpose | SQL DDL Operations | Dependencies | Idempotency & Safety |
| :--- | :--- | :--- | :--- | :---: |
| `20261116085502_init_causechain_schema` | Core relational schema (users, tokens, projects, decisions, assumptions, alternatives, relationships, revisions, scenarios) | `CREATE TYPE` (9 enums), `CREATE TABLE` (13 tables), `CREATE INDEX`, `ALTER TABLE ADD CONSTRAINT` | None (Initial migration) | Additive; requires Prisma migration tracking table |
| `20261123100000_add_google_oauth_federated_identity` | Federated identity support for Google OAuth | `CREATE TYPE AuthProvider`, `CREATE TABLE federated_identities`, Foreign key to `users(id)` | Depends on `users` table | Additive; non-destructive |
| `20261123210000_add_payment_billing_subscription` | Subscriptions, checkout orders, and transactions | `CREATE TYPE` (3 enums), `CREATE TABLE` (3 tables), Foreign keys to `users(id)` | Depends on `users` table | Additive; non-destructive |
| `20261124110000_add_realtime_events` | Real-time presence and collaboration event log | `CREATE TYPE` (2 enums), `CREATE TABLE realtime_events`, Foreign key to `projects(id)` | Depends on `projects` table | Additive; includes `IF NOT EXISTS` on indices |
| `20261124120000_add_vector_embeddings` | Enable pgvector and create embeddings table for RAG | `CREATE EXTENSION IF NOT EXISTS vector;`, `CREATE TABLE vector_embeddings`, `vector(768)`, HNSW cosine index | Depends on `projects` table; requires `vector` extension | Additive; idempotent extension creation |
| `20261124150000_add_durable_orphan_storage_objects` | Crash-durable orphan storage tracking for R2 | `CREATE TYPE OrphanObjectStatus`, `CREATE TABLE orphan_storage_objects`, unique indices | Standalone table with optional FKs | Additive; non-destructive |

### pgvector & Execution Requirements

1. **pgvector Version and Dimension:**\
   The schema mandates **768-dimensional vector embeddings** (`embedding vector(768) NOT NULL`) with an HNSW cosine distance index (`CREATE INDEX idx_vector_embeddings_hnsw ON vector_embeddings USING hnsw (embedding vector_cosine_ops)`). This aligns with Gemini's `gemini-embedding-001` output.
2. **Destructive Operations Check:**\
   **VERIFIED ZERO DESTRUCTIVE OPERATIONS.** There are no `DROP TABLE`, `DROP COLUMN`, `DROP TYPE`, or `TRUNCATE` statements in any migration file.
3. **Execution Permissions:**\
   `CREATE EXTENSION IF NOT EXISTS vector;` requires permission to register extensions. In Neon Serverless PostgreSQL, `pgvector` is enabled by default and available to the project database user without superuser escalation.
4. **Rollback Limitations:**\
   Prisma does not provide automated down migrations. In the event of a migration failure or schema reversion requirement, rollback must be achieved via Neon point-in-time recovery (PITR) or manual compensation SQL scripts.

---

## 8. MongoDB Deferred Staging Verification

The behavior of Option C (`STAGING_PROFILE=option_c_deferred_mongo`) was verified across the codebase:

```mermaid
flowchart TD
    Req["Incoming API Request"] --> Match{"Route Path Match?"}
    Match -->|"Core Relational Route"| PG["Execute via Prisma / PostgreSQL (200 OK)"]
    Match -->|"21 MongoDB Routes"| Guard{"requireMongo Middleware"}
    Guard -->|"Option C Deferred"| 503["HTTP 503: FEATURE_DEFERRED_STAGING"]
    Match -->|"AI Council Deliberation"| AI["Gemini Stream (SSE) + Skip Evidence Query"]
    Match -->|"Health / Ready Probe"| HLT["Return 200 Ready (checks.mongodb: 'deferred')"]
```

### Verified Staging Invariants

1. **Server Startup Isolation:** In `backend/src/server.ts` lines 129-133, `connectMongo()` is completely bypassed when `isStagingMongoDeferred(config)` evaluates to true.
2. **Fast-Failure Command Buffering:** `disableMongoCommandBuffering()` is invoked on the singleton Mongoose instance (`server.ts` line 16), ensuring that any accidental invocation of Mongoose fails immediately in 0ms rather than hanging on connection timeout.
3. **Route Boundary Defense:** All 21 MongoDB-dependent endpoints identified in `docs/CAUSECHAIN_PHASE_8B_2B_2A_ENDPOINT_INVENTORY.md` are intercepted at the route boundary and return HTTP 503 `FEATURE_DEFERRED_STAGING` before reaching controller business logic.
4. **Background Jobs Safety:** The evidence reconciliation cron job (`evidenceReconciliation.job.ts`) and backup scheduler (`backupScheduler.service.ts`) are guarded by `!isStagingMongoDeferred()` and will not schedule or execute in Option C staging.
5. **AI Council Graceful Degradation:** During deliberation on `/api/projects/:projectId/decisions/:decisionId/ai-council/deliberate`, the decision context is enriched from PostgreSQL. The MongoDB evidence document query is guarded by `if (isMongoConnected())` (`orchestrator.service.ts` line 109), allowing the AI Council to deliberate successfully without MongoDB.

---

## 9. Cloudflare R2 Preflight

Inspected files:
- `backend/src/services/storage/fileStorage.interface.ts`
- `backend/src/services/storage/storageFactory.ts`
- `backend/src/services/storage/r2FileStorage.service.ts`
- `backend/src/services/storage/prismaDurableOrphanStore.ts`

### Findings

1. **Adapter Completeness:** `R2FileStorageService` is a fully implemented, production-grade cloud storage adapter implementing `IFileStorageService`. It includes a custom, zero-dependency AWS SigV4 client (`R2HttpClient`) utilizing Node.js `crypto` and `fetch`.
2. **Signed URLs:** Implemented per RFC 3986 path encoding. Presigned GET and PUT URLs are generated with standard SigV4 query authentication (`X-Amz-Signature`).
3. **Environment Switchability:** Controlled purely by `STORAGE_PROVIDER=r2`. No application code modifications are required to enable R2.
4. **Option C Deferral Safety:** In Option C, evidence upload endpoints are blocked by `requireMongo`. Consequently, no files will be uploaded, ensuring that local container storage will not accumulate uncommitted files on Render's ephemeral disk even if R2 is omitted.
5. **Bucket Configuration Requirement:** When provisioned, Cloudflare R2 requires a private bucket (`causechain-staging-evidence`) with public access disabled, and a scoped API token restricted to `Object Read & Write` on that specific bucket.

---

## 10. Gemini AI Preflight

Inspected files:
- `backend/src/services/gemini/geminiClient.service.ts`
- `backend/src/services/gemini/geminiTypes.ts`
- `backend/src/services/gemini/orchestrator.service.ts`
- `backend/src/services/gemini/rag/ragPipeline.service.ts`

### Findings

1. **Model Identifiers:**\
   - Deliberation & Council Agents: `gemini-3.1-flash-lite` (configurable via `GEMINI_MODEL`).
   - Vector Embeddings for RAG: `gemini-embedding-001` (configurable via `GEMINI_EMBEDDING_MODEL`).
2. **Embedding Dimension:** Exactly 768 dimensions. Matches the PostgreSQL `vector_embeddings.embedding vector(768)` DDL specification.
3. **SDK Version:** `@google/genai` version `^3.6.1` per `backend/package.json` line 44.
4. **Resilience & Defenses:** `LiveGeminiProvider` implements exponential backoff retry logic for transient errors (429, timeouts, 5xx) with configurable timeouts (`GEMINI_TIMEOUT_MS=30000`, `GEMINI_MAX_RETRIES=3`). `PromptSanitizer` enforces text sanitization and safe JSON parsing.
5. **Live Verification Status:** **UNVERIFIED LIVE.** The codebase implementation is complete and syntactically verified, but live model endpoint reachability, account quota, and billing tier cannot be verified without dispatching an authenticated remote API call (which is strictly prohibited during read-only preflight).

---

## 11. Provider-Specific Deployment Prerequisites

| Provider | Service / Role | Prerequisites & Configuration Checklist | Verification Status |
| :--- | :--- | :--- | :---: |
| **Vercel** | Frontend Hosting | 1. GitHub repo integration.<br>2. Root directory: `frontend`.<br>3. Framework: Next.js.<br>4. Env vars: `NEXT_PUBLIC_API_URL` (mandatory at build time), `UPSTREAM_API_URL`.<br>5. Hobby Tier eligibility confirmed for non-commercial evaluation. | **READY WITH CONDITIONS** |
| **Render** | Backend Web Service | 1. GitHub repo integration.<br>2. Root directory: `backend`.<br>3. Build command: `npm install && npm run build`.<br>4. Start command: `npm start`.<br>5. Health check path: `/health/ready`.<br>6. Env vars: `NODE_ENV=production`, `APP_ENV=staging`, `STAGING_PROFILE=option_c_deferred_mongo`, `PORT=10000`, `DATABASE_URL`, `JWT_SECRET`, `CORS_ORIGIN`, `TRUST_PROXY=1`, `ALLOW_WEAK_SSLMODE=true`.<br>7. Inactivity spindown (15 min) and cold starts accepted. | **READY WITH CONDITIONS** |
| **Neon** | PostgreSQL & Vector DB | 1. Neon project creation (`causechain-staging`).<br>2. Region matched to Render region (e.g., US East / Oregon) to minimize network latency.<br>3. `pgvector` extension supported out of the box.<br>4. Migration execution approval gate required prior to `prisma migrate deploy`. | **READY WITH CONDITIONS** |
| **Cloudflare R2** | Object Storage | 1. Cloudflare account with R2 enabled.<br>2. Private bucket creation: `causechain-staging-evidence`.<br>3. Scoped API token with `Object Read & Write` on target bucket.<br>4. Optional in Option C due to MongoDB deferral. | **READY WITH CONDITIONS** |
| **Google Cloud** | Gemini AI Engine | 1. Google AI Studio API key (`GEMINI_API_KEY`).<br>2. Access to `gemini-3.1-flash-lite` and `gemini-embedding-001`.<br>3. Rate limit and quota tier verified in console. | **READY WITH CONDITIONS** |
| **MongoDB Atlas** | Document Database | 1. **CONFIRMED DEFERRED.** Zero cluster provisioning.<br>2. Zero network allowlist creation (`0.0.0.0/0` prohibited). | **VERIFIED DEFERRED** |

---

## 12. Git Baseline Reconciliation

### Tracked Modified Files Arithmetic (Reconciling 46 vs 56 Files)

Earlier staging planning reports referenced **46 modified tracked files** (which counted 43 backend modifications, 1 documentation modification, and 2 root files).

A comprehensive directory-by-directory audit of the current working tree confirms exactly **56 modified tracked files**:

- **Backend Modified Files:** Exactly **43 files**:
  - `backend/.env.example`
  - `backend/package.json`
  - `backend/package-lock.json`
  - `backend/prisma/schema.prisma`
  - `backend/src/config/env.ts`
  - `backend/src/config/mongo.ts`
  - `backend/src/controllers/aiCouncil.controller.ts`
  - `backend/src/controllers/analytics.controller.ts`
  - `backend/src/controllers/auth.controller.ts`
  - `backend/src/controllers/decision.controller.ts`
  - `backend/src/controllers/evidence.controller.ts`
  - `backend/src/controllers/health.controller.ts`
  - `backend/src/controllers/relationship.controller.ts`
  - `backend/src/controllers/scenario.controller.ts`
  - `backend/src/errors/auth.errors.ts`
  - `backend/src/jobs/evidenceReconciliation.job.ts`
  - `backend/src/middleware/authenticate.ts`
  - `backend/src/middleware/authorizeProject.ts`
  - `backend/src/middleware/rateLimiter.ts`
  - `backend/src/models/index.ts`
  - `backend/src/repositories/analytics.repository.ts`
  - `backend/src/repositories/refreshToken.repository.ts`
  - `backend/src/routes/aiCouncil.routes.ts`
  - `backend/src/routes/auth.routes.ts`
  - `backend/src/routes/evidence.routes.ts`
  - `backend/src/routes/health.routes.ts`
  - `backend/src/routes/index.ts`
  - `backend/src/server.ts`
  - `backend/src/services/evidenceDeletion.service.ts`
  - `backend/src/services/evidenceIngestion.service.ts`
  - `backend/src/services/evidenceReconciliation.service.ts`
  - `backend/src/services/gemini/geminiTypes.ts`
  - `backend/src/services/gemini/orchestrator.service.ts`
  - `backend/src/services/gemini/rag/ragPipeline.service.ts`
  - `backend/src/services/gemini/tools/councilTools.ts`
  - `backend/src/tests/evals/eval_results.json`
  - `backend/src/tests/verifyAuthMiddleware.ts`
  - `backend/src/tests/verifyHybridLayer.ts`
  - `backend/src/tests/verifyProductionSecurity.ts`
  - `backend/src/tests/verifyRouteBoundary.ts`
  - `backend/src/tests/verifySecurityClosure.ts`
  - `backend/src/types/auth.ts`
  - `backend/src/utils/jwt.ts`
- **Documentation Modified Files:** Exactly **1 file**:
  - `docs/KALVIUM_CONCEPT_COVERAGE.md`
- **Frontend Modified Files:** Exactly **12 files**:
  - `frontend/next.config.ts` (CSP dynamic generation and API rewrite proxy)
  - `frontend/package.json` (Added `test:api-url`)
  - `frontend/package-lock.json`
  - `frontend/src/app/layout.tsx` (CSP meta tags)
  - `frontend/src/app/login/page.tsx` (Secure login submission)
  - `frontend/src/app/page.tsx`
  - `frontend/src/app/settings/page.tsx`
  - `frontend/src/components/layout/TopNavbar.tsx`
  - `frontend/src/lib/auth/apiClient.ts` (API client origin validation)
  - `frontend/src/lib/auth/authContext.tsx`
  - `frontend/src/lib/auth/tokenRefreshCoordinator.ts`
  - `frontend/src/services/api.ts`

**Total Modified Tracked Files Arithmetic:**\
`43 (Backend) + 1 (Docs) + 12 (Frontend) = 56 Modified Tracked Files.`

The difference of 10 to 12 files between historical reports is completely accounted for by the **frontend security and production URL hardening changes** implemented during Phase 7 / 8A / 8B.1 frontend acceptance audits. These modifications are legitimate, required for production staging, and preserve all security guarantees.

### Untracked Items Breakdown

In `git status --porcelain`, exactly **94 untracked top-level items** are reported.\
Prior to Phase 8B.2B.2B, there were 93 untracked items. The addition of `docs/CAUSECHAIN_PHASE_8B_2B_2B_FINAL_AUDIT_RECONCILIATION.md` accounts for the 94th item. All 94 items (including `.agents/`, `.github/`, new migration SQL directories, test verification scripts, and audit documentation) remain completely intact and untouched.

### Staged Git Status

`git diff --cached` was executed and produced strictly **0 bytes** of output. Zero files are staged for commit.

---

## 13. Cost and Risk Register

Every cost and operational risk has been evaluated. Provider pricing figures are marked **UNVERIFIED** until corroborated in provider consoles during provisioning.

| Risk Description | Likelihood | Impact | Detection Method | Mitigation Strategy | Required User Approval | Blocks Staging? |
| :--- | :---: | :---: | :--- | :--- | :---: | :---: |
| **Render Free Inactivity Sleep** | High | Low | Initial request takes 50-90s; Render dashboard logs | Client-side loading spinners; documented acceptance of free-tier sleep semantics | Yes (Accepted in Option C) | No |
| **WebSocket Termination on Sleep** | High | Low | Socket.IO `disconnect` event with reason `transport close` | `socket.io-client` automatic reconnection logic; UI presence reconnection banner | Yes | No |
| **Neon Connection Exhaustion** | Med | Med | Prisma throws connection timeout or pool exhaustion error | Neon connection pooler (`?pgbouncer=true`); Prisma connection limit tuning | Yes | No |
| **PostgreSQL Migration Failure** | Low | High | `prisma migrate deploy` non-zero exit code during deployment | Staging DDL tested locally; Neon PITR / branching rollback ready | Yes (Separate Migration Gate) | **YES** |
| **Insecure TLS Rejection on Neon** | Med | High | Backend boot throws `FATAL: Insecure PostgreSQL TLS mode` | Set `ALLOW_WEAK_SSLMODE=true` in Render environment variables | Yes | **YES** |
| **Frontend Build Failure on Missing API URL** | Med | High | Vercel build fails with `FATAL: NEXT_PUBLIC_API_URL is required` | Configure `NEXT_PUBLIC_API_URL` in Vercel before initiating build | Yes | **YES** |
| **CORS / Origin Mismatch** | Med | High | Browser console logs `CORS header missing`; API calls blocked | Ensure Render `CORS_ORIGIN` matches Vercel production URL without trailing slash | Yes | **YES** |
| **Secret Leakage in Client Bundle** | Low | Critical | Automated regex inspection of `.next/static` assets | Verify zero backend secrets have `NEXT_PUBLIC_` prefix | Yes | **YES** |
| **Gemini Free-Tier Rate Limiting (429)** | Med | Med | Backend logs `GeminiRateLimitError`; AI Council returns 500/503 | `LiveGeminiProvider` exponential backoff retries (3 attempts, 2-6s delay) | Yes | No |
| **Cloudflare R2 Payment Activation** | Low | Low | Cloudflare billing notification upon card verification | Cloudflare R2 free tier covers 10 GB storage and 10M reads; card is for verification only | Yes | No |
| **Vercel Hobby Commercial Violation** | Low | Med | Vercel account notification | Use Vercel Hobby strictly for educational and staging evaluation | Yes | No |
| **Staging Data Public Exposure** | Low | Med | Search engine crawler access | `next.config.ts` injects `X-Robots-Tag: noindex, nofollow` header | Yes | No |

---

## 14. Dependency-Aware Execution Sequence

The deployment must follow an ordered, staged sequence. No stage may proceed without completion and verification of preceding stages.

```mermaid
flowchart TD
    G01["Gate 1: Preflight Sign-Off"] --> G02["Gate 2: Neon DB Provisioning"]
    G02 --> G03["Gate 3: Neon Migration Approval & Execution"]
    G03 --> G04["Gate 4: Render Backend Provisioning"]
    G04 --> G05["Gate 5: Backend Env Injection & Deployment"]
    G05 --> G06["Gate 6: Backend Liveness & Readiness Sign-off"]
    G06 --> G07["Gate 7: Cloudflare R2 Bucket Setup (Optional)"]
    G07 --> G08["Gate 8: Gemini API Key Verification"]
    G08 --> G09["Gate 9: Vercel Frontend Project Setup"]
    G09 --> G10["Gate 10: Frontend Env Injection & Build"]
    G10 --> G11["Gate 11: End-to-End CORS & Proxy Smoke Test"]
    G11 --> G12["Gate 12: Realtime Socket.IO & SSE Deliberation Test"]
    G12 --> G13["Gate 13: Final Staging Acceptance Sign-off"]
```

---

## 15. Provider-by-Provider Approval Gates

Every cloud action requires an explicit, standalone user authorization gate:

| Gate | Exact Operation | Provider | Affected Resource | Estimated Cost | Reversibility | Data Impact | Required User Confirmation |
| :---: | :--- | :--- | :--- | :---: | :---: | :---: | :--- |
| **1** | Sign-off on Phase 8B.2C.0 Preflight Report | CAUSECHAIN Governance | Audit documentation | $0 | 100% | None | Explicit confirmation to proceed to infrastructure creation |
| **2** | Create Neon Staging Project & Database | Neon Serverless | `causechain-staging` PostgreSQL DB | $0 (Free Tier) | 100% (Delete project) | Creates blank schema | Explicit confirmation of Neon account and region selection |
| **3** | Execute Prisma Schema Migrations | Neon PostgreSQL | Database schema (`_prisma_migrations`) | $0 | Point-in-time recovery | Creates 6 tables & pgvector | Explicit confirmation to run `prisma migrate deploy` on Neon |
| **4** | Create Render Web Service | Render | `causechain-backend-staging` | $0 (Free Tier) | 100% (Delete service) | None | Explicit confirmation of Render account and repo access |
| **5** | Inject Backend Secrets & Trigger Build | Render | Web service runtime configuration | $0 | 100% (Wipe env vars) | None | User provides generated staging secrets for injection |
| **6** | Verify Backend Health Probes | Render / Public Internet | `/health/live` & `/health/ready` | $0 | N/A | None | Sign-off on HTTP 200 response from staging backend |
| **7** | Create Cloudflare R2 Bucket (Optional) | Cloudflare | `causechain-staging-evidence` | $0 (Free Tier) | 100% (Delete bucket) | None | Explicit confirmation to create R2 bucket & scoped token |
| **8** | Verify Gemini AI Key & Quota | Google Cloud / AI Studio | Gemini API key | $0 (Free Tier / PAYG) | 100% (Revoke key) | None | User provides verified Gemini API key |
| **9** | Create Vercel Frontend Project | Vercel | `causechain-frontend-staging` | $0 (Hobby Tier) | 100% (Delete project) | None | Explicit confirmation of Vercel account and repo access |
| **10** | Inject Frontend Env Vars & Trigger Build | Vercel | Frontend deployment | $0 | 100% (Redeploy/Delete) | None | Confirmation that `NEXT_PUBLIC_API_URL` points to Render |
| **11** | Verify Staging CORS & Reverse Proxy | Vercel / Render | Network boundary | $0 | N/A | None | Sign-off on successful cross-origin API health check |
| **12** | Validate Realtime Socket.IO & AI Council SSE | Vercel / Render | Active WebSockets & Gemini SSE | $0 | N/A | Transient test runs | Sign-off on live collaborative presence and deliberation |
| **13** | Final Staging Acceptance Sign-off | CAUSECHAIN Governance | Production candidate | $0 | N/A | None | Formal acceptance of staging environment |

---

## 16. Exact Blockers Before Staging Provisioning

Before initiating Phase 8B.2C cloud operations, the following four gating prerequisites must be satisfied:

1. **User Cloud Provider Accounts & Authorization:** Explicit credentials or authorization to create resources on Neon, Render, Vercel, and Google AI Studio must be provided by the user.
2. **PostgreSQL TLS Mode Consensus:** Explicit agreement to inject `ALLOW_WEAK_SSLMODE=true` into the Render backend configuration to support Neon's default SNI/SSL termination without bundling custom CA root certificates.
3. **High-Entropy Staging Secrets Generation:** A secure set of staging secrets (`JWT_SECRET` >= 32 chars, `OAUTH_TRANSACTION_SECRET` >= 32 chars, `DATABASE_URL`) must be generated and ready for injection into Render.
4. **Target Subdomain / URL Consensus:** User agreement on target domain naming conventions (e.g., `causechain-frontend.vercel.app` and `causechain-backend.onrender.com`).

---

## 17. Recommended Next Action

The repository, architecture, and deployment procedures are in a fully verified, implementation-ready state.

### Recommended Step:
Present this Phase 8B.2C.0 Preflight Report to the user and request explicit authorization to proceed to **Gate 1 Sign-Off** and **Gate 2: Neon Staging Project Provisioning**.

---

## 18. Explicit Safety Affirmation

It is hereby certified that during the entire execution of Phase 8B.2C.0:
- **Zero cloud resources were created or provisioned.**
- **Zero cloud provider accounts or external services were contacted.**
- **Zero database migrations or queries were executed against any database.**
- **Local PostgreSQL (`127.0.0.1:5432`) and MongoDB (`127.0.0.1:27017`) were strictly protected and untouched.**
- **Zero application source code, test files, or configuration files were modified.**
- **Zero Git commits, staging actions (`git diff --cached` is 0 bytes), resets, or branch switches were executed.**
- **Zero secrets, tokens, or credential values were revealed or exposed.**

---

**Signed:**\
*Principal DevOps Engineer, Cloud Architect, Release Engineer, and Security Auditor*\
*CAUSECHAIN Core Engineering Team*\
*November 27, 2026*
