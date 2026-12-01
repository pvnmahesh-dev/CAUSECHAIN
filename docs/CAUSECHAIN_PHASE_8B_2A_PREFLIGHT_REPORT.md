# CAUSECHAIN — PHASE 8B.2A
# READ-ONLY INFRASTRUCTURE PREFLIGHT REPORT
## Master Staging Preparation Audit — Option C (Free-First Hybrid)

**Project:** CAUSECHAIN\
**Tagline:** "Every decision has a reason. Every reason has evidence. Every consequence has a history."\
**Phase:** 8B.2A — Read-Only Infrastructure Preflight\
**Mode:** Strictly Read-Only Preflight & Audit (Zero Provisioning, Zero Deployment, Zero Database Operations)\
**Selected Topology:** Option C — Potential Free-Tier Hybrid (Vercel + Render Free + Neon PostgreSQL + Cloudflare R2 + Google Gemini; MongoDB Atlas DEFERRED)\
**Audit Date:** November 2026\
**Document Location:** Created in the working tree (`docs/CAUSECHAIN_PHASE_8B_2A_PREFLIGHT_REPORT.md`)\

---

## 1. Executive Summary & Baseline State

This preflight report fulfills the requirements of **Phase 8B.2A**, conducting a strictly read-only inspection of the repository, environment configurations, database migration scripts, Docker specifications, health probes, and cloud provider readiness prior to any cloud resource creation.

No cloud resources have been provisioned, no credentials requested or logged, no database mutations executed, and no local infrastructure modified.

```
================================================================================
PHASE 8B.2A STOP CONDITION: PREFLIGHT COMPLETE — AWAITING USER APPROVAL
================================================================================
All local code, configurations, schemas, and provider readiness have been audited.
Five critical implementation-to-architecture blockers have been identified.
Zero cloud resources have been created. Zero database migrations have been run.
Execution is strictly HALTED pending user review of this preflight report.
================================================================================
```

### Git Baseline & Working Tree Status:
- **Git Branch:** `master`
- **Git HEAD Commit:** `ab314ed745102158865c38642d83cec9c9e0c4ec`
- **Staged Git Diff (`git diff --cached`):** Exactly `0 bytes` (empty staged diff).
- **Tracked Modified Files:** Exactly 46 pre-existing modified files in the working tree preserved without disruption.
- **Untracked Directories & Files:** All untracked assets (`.agents/`, `.github/`, `backend/src/realtime/`, `backend/src/services/storage/`, Dockerfiles, migrations, test suites) remain preserved.
- **Working Tree Cleanliness Posture:** **Not clean** (46 tracked modifications and untracked files remain intact; only staged diff is 0 bytes).
- **Git Operations Performed:** Exactly zero Git staging (`git add`), commits (`git commit`), stashes, or checkouts.

### Protected Local Infrastructure Status:
- **Local PostgreSQL Service:** Container `causechain-postgres` / Database `causechain_dev` on `127.0.0.1:5432` with volume `causechain-postgres-data` remains completely untouched.
- **Local MongoDB Service:** Native Windows MongoDB service at `127.0.0.1:27017` remains completely untouched and isolated for local workstation development only.

---

## 2. CLI Tools & Environment Preflight

### 2.1 Host Workstation Tool Availability

| Tool / CLI | Expected Binary | Detected Status | Resolved Location / Note |
| :--- | :--- | :---: | :--- |
| **Node.js** | `node` | **FOUND** | `C:\Program Files\nodejs\node.exe` (v22.14.0) |
| **NPM** | `npm` | **FOUND** | `C:\Program Files\nodejs\npm` (v10.9.2) |
| **Git** | `git` | **FOUND** | `C:\Program Files\Git\cmd\git.exe` |
| **Docker Engine** | `docker` | **FOUND** | `C:\Users\testp\AppData\Local\Programs\DockerDesktop\resources\bin\docker` |
| **Vercel CLI** | `vercel` | **NOT FOUND** | Not installed globally on PATH |
| **Render CLI** | `render` | **NOT FOUND** | Not installed globally on PATH |
| **Neon CLI** | `neon` | **NOT FOUND** | Not installed globally on PATH |
| **Cloudflare Wrangler** | `wrangler` | **NOT FOUND** | Not installed globally on PATH |
| **PostgreSQL CLI** | `psql` | **NOT FOUND** | Not present on host Windows PATH |
| **MongoDB Shell** | `mongosh` | **NOT FOUND** | Not present on host Windows PATH |

*Operational Consequence:* Because provider CLIs (`vercel`, `render`, `neon`, `wrangler`) are not installed on the workstation and no plugin account sign-ins exist, cloud infrastructure setup must either occur via the respective provider web management consoles or require explicit user authorization to install and authenticate CLI tooling.

---

### 2.2 Environment Template Audit (Names Only — Zero Secrets Logged)

#### Backend Environment Variables (`backend/.env.example` vs `backend/.env`):
- **Core Server Config:** `PORT`, `NODE_ENV`, `CORS_ORIGIN`, `TRUST_PROXY`
- **Database Connection Strings:** `DATABASE_URL`, `TEST_DATABASE_URL`, `MONGODB_URI`, `TEST_MONGODB_URI`
- **Authentication & Security:** `JWT_SECRET`, `JWT_EXPIRES_IN`, `JWT_ISSUER`, `JWT_AUDIENCE`
- **AI Reasoning & Embeddings:** `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_EMBEDDING_MODEL`, `GEMINI_TIMEOUT_MS`, `GEMINI_MAX_RETRIES`
- **Storage Subsystem:** `STORAGE_PROVIDER`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `R2_ENDPOINT`
- **Backup & DR Subsystem:** `BACKUP_ROOT_DIR`, `BACKUP_RETENTION_COUNT`, `BACKUP_RETENTION_DAYS`, `BACKUP_SCHEDULE_INTERVAL`, `BACKUP_ENABLED`, `BACKUP_MAX_CONCURRENT_JOBS`, `BACKUP_HMAC_SECRET`
- **OAuth & Frontend Ingress:** `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `OAUTH_TRANSACTION_SECRET`, `FRONTEND_URL`, `ALLOWED_FRONTEND_ORIGINS`
- **Redis Cache (Optional):** `REDIS_ENABLED`, `REDIS_URL`

#### Frontend Environment Variables (`frontend/.env.example` vs `frontend/.env.local`):
- **Client API Endpoint:** `NEXT_PUBLIC_API_URL` (Mandatory absolute HTTPS URL in production)
- **Direct WebSocket / SSE Endpoint:** `NEXT_PUBLIC_SOCKET_URL` (Direct Render backend origin)
- **Serverless Upstream Proxy:** `UPSTREAM_API_URL` or `RENDER_BACKEND_URL` (Used by Next.js `rewrites()` in `next.config.ts`)
- **Node Environment:** `NODE_ENV`

---

## 3. Database Migration & Schema Preflight

### 3.1 Version-Controlled Migration Catalog

All migrations are stored under `backend/prisma/migrations/` and verified for strict sequential ordering:

| # | Migration Directory | SQL File Size | Core DDL / Schema Operations | Neon Compatibility |
| :-: | :--- | :---: | :--- | :---: |
| **1** | `20261116085502_init_causechain_schema` | 13,773 B | Creates core relational schema: `users`, `projects`, `decisions`, `evidence_references`, `decision_reviews`, `assumptions`, `causal_relationships`, `refresh_tokens`, audit logs. | **Full** (PostgreSQL 15/16) |
| **2** | `20261123100000_add_google_oauth_federated_identity` | 2,370 B | Adds federated Google OAuth fields to `users`: `google_id`, `avatar_url`, `auth_provider`. | **Full** |
| **3** | `20261123210000_add_payment_billing_subscription` | 5,440 B | Adds payment plans, subscriptions, payment logs, invoices, and tenant subscription tracking. | **Full** |
| **4** | `20261124110000_add_realtime_events` | 1,236 B | Creates `realtime_events` table for transactional outbox persistence, status enums, and dispatch worker indices. | **Full** |
| **5** | `20261124120000_add_vector_embeddings` | 1,919 B | `CREATE EXTENSION IF NOT EXISTS vector;`<br/>Creates `vector_embeddings` table with `embedding vector(768)` and HNSW cosine distance index (`idx_vector_embeddings_hnsw`). | **Full** (Neon supports pgvector natively) |
| **6** | `20261124150000_add_durable_orphan_storage_objects` | 2,200 B | Creates `orphan_storage_objects` table and `OrphanObjectStatus` enum with lease ownership, fencing tokens, and retry scheduling. | **Full** |

### 3.2 Database Isolation Requirements for Staging:
1. **Target Database Naming:** The staging database on Neon must be named **`causechain_staging`**. Under no circumstances may `causechain_dev` or any development/local database be connected.
2. **Dual-Role Least-Privilege Requirement:**
   - **`causechain_migration` (DDL Role):** High-privilege role used exclusively during deployment to execute `npx prisma migrate deploy` and create tables/indexes.
   - **`causechain_app` (DML Role):** Least-privilege runtime application user restricted to `SELECT`, `INSERT`, `UPDATE`, `DELETE` on tables, with DDL commands prohibited.
3. **Execution Gate:** Zero migrations have been executed on Neon. Execution is strictly gated behind Phase 8B.2B user approval.

---

## 4. Provider Account & Resource Preflight Inventory

The table below distinguishes the exact operational status of each cloud provider according to strict audit taxonomy:

| Provider | Staging Component | Account Known to Exist? | Account Connection Verified? | Resource Already Configured? | Resource Absent? | Permission Status | Billing & Quota Status |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Neon** | Serverless PostgreSQL 16 (`causechain_staging`) | Unknown | No | No | **Yes (Absent)** | Unknown | Unknown (Free tier: 0.5 GiB cap; no credit card required) |
| **Render** | Backend Web Service (`causechain-api-staging`) | Unknown | No | No | **Yes (Absent)** | Unknown | Unknown (Free tier: 750h/mo shared quota; 15m idle sleep) |
| **Vercel** | Frontend Edge App (`causechain-staging`) | Unknown | No | No | **Yes (Absent)** | Unknown | Unknown (Hobby tier: 100 GB bandwidth; non-commercial) |
| **Cloudflare** | R2 Object Storage (`causechain-staging-evidence`) | Unknown | No | No | **Yes (Absent)** | Unknown | Unknown (Free tier: 10 GB storage; **Credit card on file required**) |
| **Google Cloud** | Gemini API (`gemini-1.5-flash` / embeddings) | Known (Local key exists) | No | Configured in local `.env` | Staging injection absent | Key exists locally | Unknown whether free quota or pay-as-you-go billing applies |
| **MongoDB Atlas**| Document Storage | N/A | N/A | N/A | **DEFERRED BY POLICY** | N/A | Zero cost (Service deferred in Option C) |

---

## 5. Implementation vs. Documentation Mismatches & Blockers

A thorough code audit of backend startup routines, environment parsing, and health controllers revealed **five critical compatibility blockers** between the current codebase and the Option C staging architecture:

```mermaid
flowchart TD
    subgraph Blockers ["Critical Preflight Blockers (Code vs. Architecture Mismatches)"]
        B1["BLOCKER 1: MongoDB Crash on Production Boot<br/>• server.ts lines 129-132 enforces config.mongodbUri<br/>• env.ts lines 186-191 throws FATAL if empty in prod"]
        B2["BLOCKER 2: Readiness Probe 503 Failure<br/>• health.controller.ts line 91 requires mongoStatus === 'healthy'<br/>• Render readiness check will mark service dead"]
        B3["BLOCKER 3: Vercel Production Build Rejection<br/>• apiUrl.ts lines 33-37 throws fatal build error if NEXT_PUBLIC_API_URL missing or localhost"]
        B4["BLOCKER 4: Frontend Upstream Dependency<br/>• next.config.ts rewrite proxy requires Render backend URL before Vercel deploy"]
        B5["BLOCKER 5: Missing Workstation CLIs<br/>• vercel, render, neon, wrangler not installed on host"]
    end

    B1 --> Solution1["Resolution: Support staging mode with MONGODB_DEFERRED=true"]
    B2 --> Solution2["Resolution: Configure Render health check to /health/live (not /health/ready)"]
    B3 --> Solution3["Resolution: Inject production HTTPS URL in Vercel project settings"]
    B4 --> Solution4["Resolution: Deploy Render backend first, then provide URL to Vercel"]
    B5 --> Solution5["Resolution: Use provider web dashboards or install authorized CLIs"]
```

### Blocker 1: Backend Startup Crashes in Production Mode Without MongoDB
* **Code Location:** [backend/src/server.ts](file:///c:/Users/testp/Desktop/PROJECTS/CAUSECHAIN/backend/src/server.ts#L129-L132) & [backend/src/config/env.ts](file:///c:/Users/testp/Desktop/PROJECTS/CAUSECHAIN/backend/src/config/env.ts#L186-L191)
* **Finding:**
  ```typescript
  // server.ts
  if (config.nodeEnv === 'production') {
    if (!config.mongodbUri) {
      logger.fatal('FATAL: Production startup halted: MONGODB_URI is not configured.');
      process.exit(1);
    }
  }
  // env.ts
  if (nodeEnv === 'production') {
    if (!uri || uri.length === 0) {
      throw new Error('FATAL: MONGODB_URI environment variable is required and cannot be empty in production.');
    }
  }
  ```
* **Architecture Contradiction:** Option C explicitly specifies **MongoDB Atlas: DEFERRED**. If Render runs with `NODE_ENV=production` without a valid `MONGODB_URI`, the backend crashes on boot and exits with code 1.
* **Remediation Requirement:** The backend requires a documented runtime configuration to permit staging operation with deferred MongoDB (e.g., an explicit flag `ALLOW_DEFERRED_MONGODB=true` or running with an in-memory/mock document repository during staging validation).

---

### Blocker 2: Readiness Health Probe Returns HTTP 503 When MongoDB is Deferred
* **Code Location:** [backend/src/controllers/health.controller.ts](file:///c:/Users/testp/Desktop/PROJECTS/CAUSECHAIN/backend/src/controllers/health.controller.ts#L90-L108)
* **Finding:**
  ```typescript
  // Core readiness requires PostgreSQL and MongoDB
  const isReady = postgresStatus === 'healthy' && mongoStatus === 'healthy';
  ...
  if (isReady) {
    res.status(200).json(responsePayload);
  } else {
    res.status(503).json(responsePayload);
  }
  ```
* **Architecture Contradiction:** If MongoDB is deferred, `mongoStatus` is `'unhealthy'`. Any orchestrator or monitor hitting `/health/ready` receives HTTP 503 (`status: 'not_ready'`).
* **Remediation Requirement:** Render Web Service must be explicitly configured to use the **Liveness probe (`/health/live`)** as its health check path, which returns HTTP 200 based on process uptime, rather than `/health/ready`.

---

### Blocker 3: Next.js Frontend Production Build Rejection
* **Code Location:** [frontend/src/lib/config/apiUrl.ts](file:///c:/Users/testp/Desktop/PROJECTS/CAUSECHAIN/frontend/src/lib/config/apiUrl.ts#L32-L37) & [frontend/next.config.ts](file:///c:/Users/testp/Desktop/PROJECTS/CAUSECHAIN/frontend/next.config.ts#L22-L24)
* **Finding:** `resolveApiUrl()` strictly fails fast during `next build` if `NEXT_PUBLIC_API_URL` is omitted, empty, or targeting localhost.
* **Remediation Requirement:** `NEXT_PUBLIC_API_URL` must be injected into Vercel Project Environment Variables *before* triggering the initial production build.

---

### Blocker 4: Frontend Upstream Proxy Sequencing Dependency
* **Code Location:** [frontend/next.config.ts](file:///c:/Users/testp/Desktop/PROJECTS/CAUSECHAIN/frontend/next.config.ts#L84-L96)
* **Finding:** The rewrite proxy requires `UPSTREAM_API_URL` or `RENDER_BACKEND_URL` to route `/api/:path*` to the backend.
* **Remediation Requirement:** Render backend must be provisioned **first** to determine its provider-assigned domain (e.g., `https://causechain-api-staging.onrender.com`), which is then injected into Vercel before the frontend is built.

---

### Blocker 5: Absence of Provider CLIs on Host
* **Finding:** Host workstation lacks `vercel`, `render`, `neon`, and `wrangler`.
* **Remediation Requirement:** Staging setup must proceed through web console provisioning or via locally installed/NPX-invoked tooling after explicit user authorization.

---

## 6. Features Affected by MongoDB Atlas Deferral

Because MongoDB Atlas is deferred under Option C, the following features are temporarily inactive in the cloud staging environment:

| Feature / Domain | Backend Controller / Service | Staging Behavior Under Option C Deferral |
| :--- | :--- | :--- |
| **Evidence Metadata Linking** | `evidence.controller.ts` | Evidence blob uploads succeed in Cloudflare R2; MongoDB document indexing is bypassed or logged to PostgreSQL audit records. |
| **AI Council Session History** | `aiCouncil.controller.ts` | Real-time AI deliberation streaming functions via SSE; historical run session persistence in `ai_agent_runs` collection is deferred. |
| **Telemetry Analytics Snapshots** | `analytics.controller.ts` | Real-time project telemetry calculation operates in memory; persistent historical snapshot queries return empty sets. |
| **Evidence Sweeper Daemon** | `evidenceReconciliation.job.ts` | Scheduled sweeper logs a warning and skips MongoDB sweeps while preserving PostgreSQL relational integrity. |

*Core Intact Features:* User authentication, JWT issuance and refresh-token rotation, project management, ADR decision authoring, causal graph relationships, 768-dimensional RAG vector embeddings (`pgvector`), transactional outbox real-time events, and Cloudflare R2 blob storage remain **100% operational** on Neon PostgreSQL.

---

## 7. Cost & Billing Uncertainties

To ensure zero surprise charges, every provider's commercial boundaries are classified:

1. **Neon Serverless PostgreSQL:**
   - *Free Quota:* 0.5 GiB storage, 1 project.
   - *Surprise Billing Risk:* Once 0.5 GiB is exceeded, Neon locks writes. No automated credit card charges occur on the free plan unless upgraded to Launch tier ($19/mo).
2. **Render Free Web Service:**
   - *Free Quota:* 750 compute hours/month across all free services on an account.
   - *Surprise Billing Risk:* If more than one free web service runs on the same account, the 750h quota exhausts mid-month, suspending all services. Single instance pinned. No credit card required.
   - *Operational Constraint:* Suspends after 15 minutes of zero traffic; cold start takes 50–90 seconds.
3. **Vercel Hobby Tier:**
   - *Free Quota:* 100 GB bandwidth, non-commercial use.
   - *Surprise Billing Risk:* Vercel enforces Spend Management. Hard budget limit can be set to $0.
4. **Cloudflare R2 Object Storage:**
   - *Free Quota:* 10 GB storage, 1M Class A operations, 10M Class B operations/month. Zero egress fees.
   - *Billing Invariant:* **Cloudflare requires a valid payment method (credit card) on file to activate the R2 subscription**, even though usage within the free tier is billed at $0.00.
5. **Google Cloud Gemini Studio:**
   - *Free Quota:* 15 RPM, 1M TPM, 1,500 RPD on `gemini-1.5-flash`.
   - *Surprise Billing Risk:* If linked to a billing account without budget caps, high-volume loops could generate charges. Daily request quotas must be capped in Google Cloud Console.

---

## 8. Required User Approvals (Approval Gates)

To transition safely to **Phase 8B.2B (Approval-Gated Resource Preparation)**, the user must provide explicit approval on the following six gates:

```
[GATE 1] Neon PostgreSQL Staging Database
  - Approve creation of cloud project on Neon and dedicated database: causechain_staging
  - Confirm pgvector extension enablement and dual-role credentials (app vs migration)

[GATE 2] Render Free Web Service Creation
  - Approve creation of single Free Web Service: causechain-api-staging
  - Accept 15-minute inactivity spin-down and cold-start latencies
  - Approve health check path configured to /health/live

[GATE 3] Cloudflare R2 Bucket & Payment Method
  - Approve creation of private bucket: causechain-staging-evidence
  - Acknowledge Cloudflare requirement for credit card on file for R2 activation

[GATE 4] Vercel Frontend Project Creation
  - Approve creation of Vercel project: causechain-staging
  - Approve injection of Render backend URL into rewrite proxy and CSP

[GATE 5] Deferred MongoDB Compatibility Mode
  - Approve runtime code/config adjustment to allow backend production boot
    with MongoDB deferred (enabling Option C deployment without crash)

[GATE 6] Staging Migration Execution
  - Approve executing the 6 Prisma migrations strictly against causechain_staging
```

---

## 9. Safe Phased Execution Road Map (Phase 8B.2B Sequencing)

Upon receiving user approval on the gates above, the safe implementation sequence is:

```
Stage 1: Resolve MongoDB deferred boot compatibility in backend configuration
Stage 2: Create Neon PostgreSQL project & staging database (causechain_staging)
Stage 3: Execute Prisma migrations against Neon (using causechain_migration role)
Stage 4: Create Cloudflare R2 bucket & generate scoped staging credentials
Stage 5: Deploy Render backend web service with injected environment configuration
Stage 6: Verify Render backend live deployment & validate /health/live endpoint
Stage 7: Deploy Vercel frontend with Render backend URL configured
Stage 8: Execute end-to-end post-deployment acceptance smoke tests
```

---

## 10. Preflight Stop Condition Sign-Off

```
================================================================================
FINAL VERDICT: PHASE 8B.2A PREFLIGHT COMPLETE
================================================================================
The read-only infrastructure preflight is finalized and recorded in the working tree.
Zero cloud resources have been created. Zero database migrations have been executed.
No deployment commands have been issued.
Awaiting user review and authorization of the approval gates before Phase 8B.2B.
================================================================================
```
