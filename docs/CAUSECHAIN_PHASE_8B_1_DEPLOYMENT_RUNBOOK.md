# CAUSECHAIN — Phase 8B.1 Staging Deployment Runbook
## 15-Stage Ordered Execution Runbook, Preflight Checks, Rollback Procedures & Acceptance Gates
### Phase 8B.1.2 Final Architecture Freeze Edition

**Project:** CAUSECHAIN — The AI Decision Archaeologist\
**Document Version:** 1.2.0 (Phase 8B.1.2 Final Architecture Freeze)\
**Status:** COMPLETE / FROZEN FOR FINAL USER REVIEW (STRICT READ-ONLY INFRASTRUCTURE — ZERO PROVISIONING)\
**Author:** Principal DevOps Lead, Senior Application Security Auditor & Production Readiness Reviewer\
**Date:** November 26, 2026\
**Git Baseline Commit:** `ab314ed745102158865c38642d83cec9c9e0c4ec` on branch `master`\

> [!IMPORTANT]
> **READ-ONLY PLANNING NOTICE:** This document is an implementation-ready staging operational manual prepared for execution in **Phase 8B.2**. Under Phase 8B.1.2 safety invariants, **zero provisioning, zero cloud deployment, zero migration execution, and zero remote API calls** are performed in this phase.

---

## 1. Overview & Execution Governance

The deployment of CAUSECHAIN to staging follows an immutable, sequential 15-stage pipeline. Every stage is gated by explicit prerequisites, preflight verification, post-execution validation, and a rollback strategy.

```mermaid
flowchart TD
    S01["Stage 1: Accounts & IAM Setup"] --> S02["Stage 2: Secret & Credential Generation"]
    S02 --> S03["Stage 3: Cloudflare R2 Bucket Provisioning"]
    S03 --> S04["Stage 4: Neon PostgreSQL Provisioning & pgvector"]
    S04 --> S05["Stage 5: DB Users & Least-Privilege Roles"]
    S05 --> S06["Stage 6: Prisma DDL Migration Execution"]
    S06 --> S07["Stage 7: MongoDB Atlas Resolution (Restricted or Deferred)"]
    S07 --> S08["Stage 8: Render Backend Web Service Setup"]
    S08 --> S09["Stage 9: Backend Liveness & Readiness Probes"]
    S09 --> S10["Stage 10: Vercel Frontend & Proxy Setup"]
    S10 --> S11["Stage 11: End-to-End DNS & SSL Binding"]
    S11 --> S12["Stage 12: Synthetic Smoke Tests"]
    S12 --> S13["Stage 13: Socket.IO & Collaboration Validation"]
    S13 --> S14["Stage 14: Gemini AI Council SSE Streaming Validation"]
    S14 --> S15["Stage 15: Observability & Final Sign-off"]
```

---

## 2. Detailed 15-Stage Staging Deployment Specifications

---

### Stage 1: Cloud Provider Account & IAM Setup
- **Objective:** Establish authenticated administrative access across Vercel, Render, Neon, Cloudflare, Google Cloud, and Razorpay. (MongoDB Atlas account is required only if Option B is selected).
- **Prerequisites:** Organization email and GitHub repository access (`CAUSECHAIN`).
- **Required Approval:** Lead Architect / Project Owner.
- **Preflight Verification:**
  - Verify two-factor authentication (2FA) is enabled on all administrative accounts.
  - Confirm repository access tokens / GitHub App permissions.
- **Step-by-Step Procedure:**
  1. Authenticate to Vercel and connect the GitHub repository.
  2. Authenticate to Render and grant repository read permissions.
  3. Create Neon organization and register staging project (`causechain-staging`).
  4. Enable Cloudflare R2 on Cloudflare account with payment card on file ($0 billed within free tier).
  5. Generate Google Cloud Gemini API key in Google AI Studio.
  6. Generate Razorpay Test API keys in Razorpay Dashboard.
- **Post-Execution Verification:** Confirm administrative dashboard access to all active platforms.
- **Rollback Plan:** Revoke OAuth app permissions; delete newly created organization projects.
- **Completion Evidence:** Screenshots of active organization dashboards; checklist sign-off.

---

### Stage 2: Secret & Credential Generation
- **Objective:** Generate cryptographically secure, high-entropy secrets using CSPRNG.
- **Prerequisites:** Local OpenSSL CLI environment.
- **Required Approval:** Application Security Lead.
- **Preflight Verification:** Ensure workstation terminal is secure and history logging is sanitized.
- **Step-by-Step Procedure:**
  1. Generate 64-hex-char JWT Secret: `openssl rand -hex 32`.
  2. Generate 64-hex-char Backup HMAC Secret: `openssl rand -hex 32`.
  3. Generate 64-hex-char OAuth Transaction Secret: `openssl rand -hex 32`.
  4. Generate 48-char PostgreSQL Application Password: `openssl rand -base64 36`.
  5. Generate 48-char PostgreSQL Migration Password: `openssl rand -base64 36`.
  6. (If Option B) Generate 48-char MongoDB Application Password: `openssl rand -base64 36`.
  7. Store all secrets in a temporary encrypted vault (e.g. 1Password / Bitwarden).
- **Post-Execution Verification:** Verify all secrets meet or exceed 32-byte entropy requirements.
- **Rollback Plan:** Purge generated secret files; wipe temporary memory buffers.
- **Completion Evidence:** Cryptographic entropy audit log containing SHA-256 digests of generated keys (never raw values).

---

### Stage 3: Cloudflare R2 Bucket & Lifecycle Rule Provisioning
- **Objective:** Provision private S3-compatible bucket for evidence artifacts with automated staging cleanup.
- **Prerequisites:** Cloudflare Account with R2 enabled.
- **Required Approval:** Cloud Architect.
- **Preflight Verification:** Verify Cloudflare API tokens have `Object Read & Write` permissions.
- **Step-by-Step Procedure:**
  1. Create private bucket: `causechain-staging-evidence`.
  2. Configure CORS Policy: Restrict allowed origins to frontend domain and Render backend.
  3. Configure Object Lifecycle Rules:
     - Rule 1: Abort incomplete multipart uploads after 7 days.
     - Rule 2: Expire objects under prefix `staging/` after 24 hours (automatic cleanup of uncommitted uploads).
  4. Generate R2 Access Key ID and Secret Access Key with bucket-scoped permissions.
- **Post-Execution Verification:**
  - Execute S3 HeadBucket API call using AWS CLI:
    ```bash
    aws s3api head-bucket --bucket causechain-staging-evidence --endpoint-url https://<ACCOUNT_ID>.r2.cloudflarestorage.com
    ```
- **Rollback Plan:** Delete bucket `causechain-staging-evidence` via Cloudflare Dashboard or CLI.
- **Completion Evidence:** S3 HeadBucket HTTP 200 response; lifecycle policy JSON export.

---

### Stage 4: Neon PostgreSQL Provisioning & pgvector Extension Verification
- **Objective:** Provision serverless PostgreSQL 16 instance and verify native `pgvector` support.
- **Prerequisites:** Neon Account.
- **Required Approval:** Database Architect.
- **Preflight Verification:** Verify Neon region matches Render region (`us-east-1` preferred).
- **Step-by-Step Procedure:**
  1. Create project `causechain-staging` on PostgreSQL 16.
  2. Note primary endpoint hostname (`ep-xyz.neon.tech`) and connection string.
  3. Connect via psql using superuser connection and verify extension availability:
     ```sql
     SELECT * FROM pg_available_extensions WHERE name = 'vector';
     CREATE EXTENSION IF NOT EXISTS vector;
     SELECT extversion FROM pg_extension WHERE extname = 'vector';
     ```
  4. Verify pgvector version is 0.7.0 or higher.
- **Post-Execution Verification:** Confirm `CREATE EXTENSION vector` succeeds and `extversion` returns valid version string.
- **Rollback Plan:** Drop extension: `DROP EXTENSION IF EXISTS vector CASCADE;`; delete Neon project.
- **Completion Evidence:** SQL terminal output demonstrating active `vector` extension.

---

### Stage 5: Database User & Least-Privilege Role Provisioning
- **Objective:** Implement role separation between DDL migration execution and DML runtime operations.
- **Prerequisites:** Active Neon PostgreSQL 16 database.
- **Required Approval:** Application Security Lead.
- **Preflight Verification:** Verify superuser connection to database `causechain_staging`.
- **Step-by-Step Procedure:**
  1. Create elevated migration role:
     ```sql
     CREATE ROLE causechain_migration WITH LOGIN PASSWORD '<MIGRATION_PASSWORD>';
     GRANT ALL PRIVILEGES ON DATABASE causechain_staging TO causechain_migration;
     GRANT ALL ON SCHEMA public TO causechain_migration;
     ```
  2. Create least-privilege application runtime role:
     ```sql
     CREATE ROLE causechain_app WITH LOGIN PASSWORD '<APP_PASSWORD>';
     GRANT CONNECT ON DATABASE causechain_staging TO causechain_app;
     GRANT USAGE ON SCHEMA public TO causechain_app;
     ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO causechain_app;
     ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO causechain_app;
     ```
  3. Construct verified connection strings with mandatory TLS:
     - `MIGRATION_DATABASE_URL="postgresql://causechain_migration:<PASS>@<HOST>/causechain_staging?sslmode=verify-full"`
     - `DATABASE_URL="postgresql://causechain_app:<PASS>@<HOST>/causechain_staging?sslmode=verify-full"`
- **Post-Execution Verification:** Connect as `causechain_app` and verify attempt to execute `DROP TABLE` fails with `permission denied`.
- **Rollback Plan:** `DROP OWNED BY causechain_app; DROP ROLE causechain_app; DROP OWNED BY causechain_migration; DROP ROLE causechain_migration;`.
- **Completion Evidence:** psql permission rejection log for `causechain_app` DDL attempt.

---

### Stage 6: Database Schema Migration Execution (`prisma migrate deploy`)
- **Objective:** Apply version-controlled Prisma migrations in chronological sequence in an **isolated staging database**.
- **Prerequisites:** Stage 5 complete; `MIGRATION_DATABASE_URL` configured targeting `causechain_staging`. Zero connection to production or dev databases.
- **Required Approval:** Database Architect & Lead Developer.
- **Preflight Verification:**
  - Verify migration status on clean database: `npx prisma migrate status`.
- **Step-by-Step Procedure:**
  1. Execute authoritative migrations using migration credentials:
     ```bash
     MIGRATION_DATABASE_URL="postgresql://causechain_migration:***@ep-xyz.neon.tech/causechain_staging?sslmode=verify-full" \
     npx prisma migrate deploy
     ```
  2. Verify all 6 migrations apply cleanly in order:
     - `20261116085502_init_causechain_schema`
     - `20261123100000_add_google_oauth_federated_identity`
     - `20261123210000_add_payment_billing_subscription`
     - `20261124110000_add_realtime_events`
     - `20261124120000_add_vector_embeddings`
     - `20261124150000_add_durable_orphan_storage_objects`
  3. Grant table permissions to `causechain_app`:
     ```sql
     GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO causechain_app;
     GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO causechain_app;
     ```
- **Post-Execution Verification:**
  - Verify table existence: `\dt` shows 54 tables including `vector_embeddings`, `realtime_events`, and `orphan_storage_objects`.
  - Verify HNSW index: `\d vector_embeddings` shows `idx_vector_embeddings_hnsw`.
- **Rollback Plan:** Drop schema public cascade: `DROP SCHEMA public CASCADE; CREATE SCHEMA public;`.
- **Completion Evidence:** `prisma migrate deploy` exit code 0 log output; `_prisma_migrations` table dump.

---

### Stage 7: MongoDB Atlas Resolution (Restricted or Deferred)
- **Objective:** Establish compliant MongoDB staging connectivity or explicitly enforce deferral.
- **Prerequisites:** Stage 1 account review.
- **Required Approval:** Application Security Lead.
- **Security Rule Enforcement:**
  > **CAUSECHAIN does not authorize MongoDB Atlas access through `0.0.0.0/0`.**
- **Decision Pathways & Local Isolation Invariants:**
  - **Local Service Protection:** The native Windows MongoDB service at `127.0.0.1:27017` is reserved exclusively for local development on the workstation. It is **never** connected to from remote staging compute.
  - **No Docker Mutation:** **No MongoDB Docker container is introduced, provisioned, or modified.** The native Windows service remains untouched.
  - **Path A (Option C - Potential Free-Tier Baseline):** **EXPLICITLY DEFER MONGODB ATLAS.** Potential free-tier configuration — estimated cost may be $0 within applicable provider limits and eligibility, subject to current provider verification, usage, overages, taxes, and service availability. Configure backend with mock document store. Core relational data, auth, pgvector, and ADR graph functionality are validated on Neon PostgreSQL without exposing Atlas to the internet.
  - **Path B (Option B - Funded Staging):** Verify Render Static Outbound IP ($4/mo historical estimate; *CURRENT PROVIDER VERIFICATION REQUIRED*) is provisioned. Create MongoDB Atlas M0 cluster, add the single `/32` static IP to the Access List, create database user `causechain_app`, and construct `MONGODB_URI` with `tls=true`.
- **Post-Execution Verification:** If Path B, execute `mongosh "$MONGODB_URI" --eval "db.runCommand({ ping: 1 })"` from the static IP host.
- **Rollback Plan:** If Path B fails, delete Atlas IP Access List entry immediately.
- **Completion Evidence:** Signed deferral record (Path A) or mongosh `{ ok: 1 }` log with `/32` IP confirmation (Path B).

---

### Stage 8: Render Backend Web Service Setup & Environment Injection
- **Objective:** Build and deploy backend Express application container on Render (pinned to 1 instance).
- **Prerequisites:** Stages 2 through 7 complete.
- **Required Approval:** DevOps Lead.
- **Preflight Verification:** Verify `npm --prefix backend run build` passes cleanly.
- **Step-by-Step Procedure:**
  1. In Render Dashboard, click **New + $\rightarrow$ Web Service**.
  2. Connect GitHub repository and select `master` branch. Root Directory: `backend`.
  3. Environment: `Docker` (or Node runtime targeting `node dist/server.js`).
  4. Plan: `Free` (Option A/C) or `Starter` (Option B; *CURRENT PROVIDER VERIFICATION REQUIRED*).
  5. Instance Count: **Strictly 1 instance**.
  6. Reliability Notice: Paid always-on compute avoids free-tier 15m idle sleep, but does not eliminate platform maintenance restarts, deployments, or transient network drops. Readiness and reconnect logic remain mandatory.
  7. Inject verified environment variables:
     - `NODE_ENV=production`
     - `PORT=5000`
     - `DATABASE_URL=<from Stage 5>`
     - `JWT_SECRET=<from Stage 2>`
     - `JWT_EXPIRES_IN=15m`
     - `JWT_ISSUER=causechain-auth`
     - `JWT_AUDIENCE=causechain-api`
     - `CORS_ORIGIN=https://<project-name>.vercel.app`
     - `TRUST_PROXY=1`
     - `STORAGE_PROVIDER=r2`
     - `R2_ACCOUNT_ID=<from Stage 3>`
     - `R2_ACCESS_KEY_ID=<from Stage 3>`
     - `R2_SECRET_ACCESS_KEY=<from Stage 3>`
     - `R2_BUCKET_NAME=causechain-staging-evidence`
     - `GEMINI_API_KEY=<from Stage 1>`
     - `RAZORPAY_KEY_ID=<from Stage 1>`
     - `RAZORPAY_KEY_SECRET=<from Stage 1>`
     - `MONGODB_URI` (Injected only if Stage 7 Path B is selected)
  8. Trigger initial deployment.
- **Post-Execution Verification:** Monitor Render deployment log; verify compilation and startup message:
  `[Server] CAUSECHAIN backend running at http://localhost:5000`.
- **Rollback Plan:** Suspend service in Render dashboard.
- **Completion Evidence:** Render deployment dashboard indicating `Live` status with zero exit codes.

---

### Stage 9: Render Health Probe & Liveness/Readiness Validation
- **Objective:** Validate application health, active database pings, and fail-safe error isolation.
- **Prerequisites:** Stage 8 deployed.
- **Required Approval:** QA & Security Engineer.
- **Preflight Verification:** Obtain Render assigned URL (`https://<service-name>.onrender.com`).
- **Step-by-Step Procedure:**
  1. Query Liveness Probe:
     ```bash
     curl -i https://<service-name>.onrender.com/health/live
     ```
     *Expectation:* HTTP 200 `{ "status": "ok", "service": "causechain-backend" }`.
  2. Query Readiness Probe:
     ```bash
     curl -i https://<service-name>.onrender.com/health/ready
     ```
     *Expectation:* HTTP 200 `{ "status": "ready", "checks": { "postgres": "healthy" } }`.
  3. Verify probe response contains zero credentials, hostnames, or internal stack traces.
- **Post-Execution Verification:** Both probes return HTTP 200 within <1,500ms.
- **Rollback Plan:** If readiness returns 503, inspect Render runtime logs for database connection failures.
- **Completion Evidence:** HTTP headers and JSON bodies from both `/health/live` and `/health/ready`.

---

### Stage 10: Vercel Frontend Project Setup & Proxy Environment Injection
- **Objective:** Deploy Next.js 16 frontend with edge rewrite proxy to Render backend.
- **Prerequisites:** Stage 9 verified; Stage 1 Vercel access.
- **Required Approval:** Frontend Lead.
- **Preflight Verification:** Verify `npm --prefix frontend run build` passes locally.
- **Step-by-Step Procedure:**
  1. In Vercel Dashboard, import GitHub repository `CAUSECHAIN`. Root Directory: `frontend`.
  2. Inject Environment Variables:
     - `NEXT_PUBLIC_API_URL=https://<project-name>.vercel.app`
     - `NEXT_PUBLIC_SOCKET_URL=https://<service-name>.onrender.com`
     - `UPSTREAM_API_URL=https://<service-name>.onrender.com`
     - `NODE_ENV=production`
  3. Deploy project.
- **Post-Execution Verification:**
  - Query Vercel deployment URL: `curl -i https://<project-name>.vercel.app/`.
  - Query Proxied API endpoint through frontend domain:
    ```bash
    curl -i https://<project-name>.vercel.app/api/health/live
    ```
    *Expectation:* HTTP 200 returned from Render backend via Vercel proxy.
- **Rollback Plan:** Revert deployment in Vercel.
- **Completion Evidence:** HTTP 200 response from proxied `/api/health/live` via Vercel domain.

---

### Stage 11: End-to-End DNS, Subdomain & SSL Binding
- **Objective:** Establish TLS bindings using provider default subdomains (`*.vercel.app` and `*.onrender.com`).
- **Prerequisites:** Stages 8 and 10 complete.
- **Required Approval:** Systems Administrator.
- **Planning Baseline:** Operates on default provider subdomains. (Custom domain binding is optional and executed only if domain ownership is verified).
- **Post-Execution Verification:** Verify HTTPS connections succeed with valid TLS certificates on both origins.
- **Completion Evidence:** SSL handshake logs for both provider endpoints.

---

### Stage 12: Synthetic Smoke Tests (Health, Auth, Graph, Storage)
- **Objective:** Execute automated end-to-end synthetic API integration tests across the live staging environment.
- **Prerequisites:** Stages 10 and 11 complete.
- **Required Approval:** QA Lead.
- **Preflight Verification:** Staging database contains zero corrupt records.
- **Step-by-Step Procedure:**
  1. User Registration & Login:
     - `POST /api/auth/register` $\rightarrow$ Verify user row created in Neon.
     - `POST /api/auth/login` $\rightarrow$ Verify `refreshToken` cookie set on frontend domain with `SameSite=Strict`.
  2. Token Refresh:
     - `POST /api/auth/refresh` $\rightarrow$ Verify rotated access token returned.
  3. Project & Decision Graph Creation:
     - `POST /api/projects` $\rightarrow$ Create Project.
     - `POST /api/decisions` $\rightarrow$ Create Decisions.
     - `POST /api/relationships` $\rightarrow$ Link Decisions.
  4. Evidence Ingestion & R2 Dual-Store:
     - `POST /api/evidence/upload` with test PDF $\rightarrow$ Verify staged in R2 and linked in PostgreSQL.
     - `GET /api/evidence/:id/download` $\rightarrow$ Verify stream integrity and SHA-256 match.
- **Post-Execution Verification:** 100% of smoke test steps return HTTP 200/201 without errors.
- **Rollback Plan:** Cascade delete test project.
- **Completion Evidence:** Automated synthetic test execution report with assertion counts.

---

### Stage 13: Real-Time Socket.IO & Collaboration Validation
- **Objective:** Verify WebSocket upgrades, project room isolation, presence heartbeats, and transactional outbox broadcast.
- **Prerequisites:** Stage 12 complete.
- **Required Approval:** Realtime / Frontend Architect.
- **Preflight Verification:** Confirm Render WebSocket support is active.
- **Step-by-Step Procedure:**
  1. Initialize two client sessions (Client A and Client B) connected directly to `NEXT_PUBLIC_SOCKET_URL`.
  2. Client A emits `project:join { projectId }`.
  3. Client B joins same room $\rightarrow$ Verify Client A receives `presence:joined` event.
  4. Client A patches decision $\rightarrow$ Verify transactional outbox worker picks up event in PostgreSQL and broadcasts `decision:updated` to Client B within 5 seconds.
  5. Disconnection and Reconnection: Simulate network drop; verify client reconnects and syncs state.
- **Post-Execution Verification:** Event delivery latency < 5,000ms; zero dropped messages.
- **Rollback Plan:** Restart backend service to clear process-local presence tables.
- **Completion Evidence:** Client-side event log recording `presence:joined` and `decision:updated` receipts.

---

### Stage 14: Gemini AI Council SSE Streaming Validation
- **Objective:** Verify live server-sent event (SSE) streaming via `fetch`-based reader, multi-round agent debate, and vector context enrichment.
- **Prerequisites:** Stage 12 complete; `GEMINI_API_KEY` active.
- **Required Approval:** AI Systems Engineer.
- **Preflight Verification:** Test Gemini API key connectivity.
- **Step-by-Step Procedure:**
  1. Trigger AI Council evaluation via `fetch` streaming request:
     ```bash
     curl -N -X POST -H "Authorization: Bearer <TOKEN>" -H "Accept: text/event-stream" \
     https://<service-name>.onrender.com/api/projects/<PID>/decisions/<DID>/ai-council/deliberate?stream=true
     ```
  2. Observe incoming chunked SSE stream events:
     - `event: agent_start`
     - `event: agent_chunk` (Streamed per agent)
     - `event: agent_complete`
     - `event: synthesis_complete`
     - `event: council_complete`
  3. Verify vector context retrieval executed without pgvector dimension mismatch.
  4. Verify client cancellation (`controller.abort()`) broadcasts `AI_CANCELLED` via Socket.IO.
- **Post-Execution Verification:** Stream runs to completion without disconnection or truncation.
- **Rollback Plan:** Abort active council job; delete uncommitted `ai_council_runs` record.
- **Completion Evidence:** Raw SSE stream capture transcript and database verification log.

---

### Stage 15: Post-Deployment Observability, Alarms & Final Sign-off
- **Objective:** Enable monitoring, error alerting, uptime observation, and formal staging sign-off.
- **Prerequisites:** Stages 1 through 14 complete.
- **Required Approval:** Principal Cloud Architect & Project Stakeholders.
- **Preflight Verification:** All core systems operational.
- **Step-by-Step Procedure:**
  1. (Option A/C) Acknowledge 15-minute idle spin-down behavior; document evaluation schedule.
  2. Configure Cloudflare R2 budget alarm at $1.00.
  3. Perform final database backup verification (`POST /api/backup/run`).
  4. Issue formal Staging Readiness Sign-Off.
- **Post-Execution Verification:** System operates cleanly during evaluation window.
- **Rollback Plan:** Freeze deployments; isolate traffic if anomaly detected.
- **Completion Evidence:** Staging sign-off certificate signed by all technical leads.
