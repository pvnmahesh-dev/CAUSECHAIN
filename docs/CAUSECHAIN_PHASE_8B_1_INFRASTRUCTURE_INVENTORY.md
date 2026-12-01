# CAUSECHAIN — Phase 8B.1 Infrastructure Inventory & Environment Matrix
## Cloud Provider Specifications, Repository Assets, Quotas & Environment Tiering
### Phase 8B.1.2 Final Architecture Freeze Edition

**Project:** CAUSECHAIN — The AI Decision Archaeologist\
**Document Version:** 1.2.0 (Phase 8B.1.2 Final Architecture Freeze)\
**Status:** COMPLETE / FROZEN FOR FINAL USER REVIEW (STRICT READ-ONLY INFRASTRUCTURE — ZERO PROVISIONING)\
**Author:** Principal DevOps Engineer, Cloud Architect & Application Security Auditor\
**Date:** November 26, 2026\
**Git Baseline Commit:** `ab314ed745102158865c38642d83cec9c9e0c4ec` on branch `master`\

---

## 1. External Cloud Provider Inventory & Service Classification

This inventory categorizes all cloud platforms into **Proposed Active Services** and **Deferred Services**, establishing clear cost classifications and operational realities.

### 1.1 Proposed Active Staging Services

#### A. Vercel (Frontend & Edge Routing)
- **Account Model:** Vercel Hobby (Personal). *(Account availability is an assumption to be verified in Stage 1 preflight)*.
- **Cost Classification:** Verified Provider Free Plan ($0.00/mo within usage limits).
- **Services Utilized:**
  - Next.js 16 Managed Hosting & Continuous Deployment (via GitHub webhook integration).
  - Global Edge CDN for static asset delivery and edge caching.
  - Edge Rewrite Proxy (`next.config.ts` `rewrites()` rule routing `/api/:path*` to Render backend).
- **Hard Quotas & Constraints (Hobby Tier):**
  - Maximum Serverless Execution Duration: **15 seconds** per invocation.
  - Maximum Request Body Size: **4.5 MB** for serverless functions.
  - Bandwidth: **100 GB** / month.
- **Staging Role:** Client-facing web application host and same-origin cookie proxy.
- **Default Subdomain Target:** `https://<project-name>.vercel.app`.

#### B. Render (Backend Application Compute)
- **Account Model:** Render Free Web Service (with Option B upgrade to Starter Tier). *(Account availability to be verified in Stage 1 preflight)*.
- **Cost Classification:**
  - Free Web Service: Potential free-tier configuration — estimated cost may be $0 within applicable provider limits and eligibility, subject to current provider verification, usage, overages, taxes, and service availability (subject to 750-hour account quota).
  - Starter Plan: **$7.00/month** (Provisional historical price reference / estimate; *CURRENT PROVIDER VERIFICATION REQUIRED*).
- **Services Utilized:**
  - Render Web Service (`Docker` runtime or native `Node` runtime targeting `node dist/server.js`).
  - TLS termination and ingress routing on standard port 443.
- **Operational Reality & Reliability Constraints:**
  - *Free Tier Constraints:* 0.1 vCPU, 512 MB RAM. Automatically suspends after **15 minutes of zero HTTP traffic**. Cold start wakeup takes **50 to 90 seconds**. 750 compute hours/month shared across all free services on the account. Shared dynamic outbound IP pool across AWS subnets. WebSockets sever on sleep. Ephemeral filesystem (local files wiped on restart).
  - *Starter Tier Reality (Option B):* Paid always-on compute avoids free-tier inactivity suspension. It does not guarantee uninterrupted WebSocket connections, zero restarts, or high availability. Reconnection, synchronization, and recovery mechanisms remain mandatory. Single-instance deployment **does not provide high availability**.
- **Staging Role:** Central application server, Socket.IO coordinator, and outbox relay worker. Single instance pinned.
- **Default Subdomain Target:** `https://<service-name>.onrender.com`.

#### C. Neon (Serverless PostgreSQL with pgvector)
- **Account Model:** Neon Serverless Free Tier. *(Account availability to be verified in Stage 1 preflight)*.
- **Cost Classification:** Verified Provider Free Plan ($0.00/mo within 0.5 GiB limit).
- **Services Utilized:**
  - Serverless PostgreSQL 16 engine.
  - Native `pgvector` extension (version 0.7.0+ supported) for 768-dimensional RAG vector embeddings.
  - Built-in connection pooler (`neondb-pooler` powered by PgBouncer).
- **Hard Quotas & Constraints (Free Tier):**
  - Storage: **0.5 GiB** (512 MB) of relational data.
  - Compute Auto-Suspend: Suspends after **5 minutes of idle time**; resumes in ~500ms to 2s on incoming TCP connection.
  - Max Direct Connections: 100 via pooler.
- **Staging Role:** Authoritative transactional database, relational DAG store, auth tokens, and vector embeddings.

#### D. Cloudflare R2 (S3-Compatible Object Storage)
- **Account Model:** Cloudflare Account with R2 Free Plan. *(Payment method required on file for activation, $0 charged within free tier)*.
- **Cost Classification:** Verified Provider Free Tier ($0.00/mo within 10 GB limit).
- **Services Utilized:**
  - S3-compatible REST API for binary blob storage.
  - Private bucket configuration (zero public read access).
- **Hard Quotas & Constraints (Free Tier):**
  - Storage: **10 GB** / month.
  - Class A Operations (Writes, Lists): **1,000,000 requests** / month.
  - Class B Operations (Reads, Downloads): **10,000,000 requests** / month.
  - Egress Fees: **$0.00** (Zero egress bandwidth charges globally).
- **Staging Role:** Binary evidence storage (PDFs, images, data files) and offsite backup archives.

#### E. Google AI Studio / Gemini API
- **Account Model:** Google Cloud Project with Gemini API enabled.
- **Cost Classification:** Verified Provider Free Tier (Within rate quotas).
- **Services Utilized:**
  - LLM Inference: `gemini-3.1-flash-lite` (or `gemini-1.5-flash`).
  - Text Embeddings: `gemini-embedding-001` (or `text-embedding-004`) producing 768-dimensional vectors.
- **Hard Quotas (Free Tier):**
  - Rate Limits: 15 RPM, 1,000,000 TPM, 1,500 RPD.
- **Staging Role:** AI Council multi-agent debate, evidence validation, semantic search indexing.

#### F. Razorpay (Payment Gateway Sandbox)
- **Account Model:** Razorpay Registered Account in Test Mode.
- **Cost Classification:** Verified Provider Sandbox ($0.00).
- **Services Utilized:**
  - Razorpay Orders & Payments API (Sandbox environment).
  - Automated Webhook dispatch targeting `/api/billing/webhook`.
- **Staging Role:** Testing subscription billing flows and webhook signature verification.

---

### 1.2 Deferred Cloud Services & Local MongoDB Isolation

#### MongoDB Atlas (Document Database) — **DEFERRED**
- **Status:** **DEFERRED FROM ACTIVE CLOUD STAGING.**
- **Policy Mandate:** **"CAUSECHAIN does not authorize MongoDB Atlas access through `0.0.0.0/0`."**
- **Interim Development & Staging Rules:**
  1. **Local Development:** The existing native Windows MongoDB service at `127.0.0.1:27017` is reserved strictly for local development on the workstation. It is **never** connected to from remote staging.
  2. **Isolated Tests:** Unit and integration tests utilize in-memory/mock document doubles where appropriate.
  3. **No Docker Mutation:** **No MongoDB Docker container is introduced, provisioned, or modified.** The native Windows service is untouched.
  4. **Cloud Activation Prerequisite:** Atlas cloud connectivity is deferred until a verified static IP (e.g. Render Static Egress IP at ~$4.00/mo; *CURRENT PROVIDER VERIFICATION REQUIRED*) is provisioned and authorized.

---

## 2. Pre-Existing Repository Infrastructure Assets

```
CAUSECHAIN/
├── backend/
│   ├── Dockerfile                           # Multi-stage Node 22-bookworm-slim production build (UID 1000)
│   ├── .dockerignore                        # Excludes tests, node_modules, local storage
│   └── prisma/
│       ├── schema.prisma                    # Authoritative relational schema (54 models/tables)
│       └── migrations/
│           ├── 20261116085502_init_causechain_schema/
│           ├── 20261123100000_add_google_oauth_federated_identity/
│           ├── 20261123210000_add_payment_billing_subscription/
│           ├── 20261124110000_add_realtime_events/
│           ├── 20261124120000_add_vector_embeddings/
│           └── 20261124150000_add_durable_orphan_storage_objects/
├── frontend/
│   ├── Dockerfile                           # Multi-stage standalone Next.js 16 build (UID 1001)
│   ├── .dockerignore                        # Excludes node_modules, build cache
│   └── next.config.ts                       # Dynamic CSP generator and /api rewrite proxy
├── docker-compose.yml                       # Local development compose (Postgres + Mongo + Redis)
└── docker-compose.staging.yml               # Pre-configured staging container topology
```

---

## 3. Environment Variable Classification & Validation Matrix

Every variable required for staging is cataloged with its security classification, scope, and validation rule.

| Variable Name | Scope | Tier / Sensitivity | Purpose | Production Validation Rule | Example Value Format |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `NODE_ENV` | Backend & Frontend | Public Config | Execution environment flag | Strictly `production` in staging | `production` |
| `PORT` | Backend Runtime | Public Config | Listening port | Defaults to 5000 | `5000` |
| `DATABASE_URL` | Backend Secret | **Critical Secret** | PostgreSQL connection string | Mandates `sslmode=verify-full`, non-root user | `postgresql://causechain_app:pass@ep-xyz.neon.tech/causechain_staging?sslmode=verify-full` |
| `MIGRATION_DATABASE_URL`| Backend Secret | **Critical Secret** | Elevated DDL user connection string | Mandates `sslmode=verify-full` | `postgresql://causechain_migration:pass@ep-xyz.neon.tech/causechain_staging?sslmode=verify-full`|
| `MONGODB_URI` | Backend Secret | **Critical Secret** | MongoDB authenticated connection | Mandates TLS `mongodb+srv://`, username/password | `mongodb+srv://causechain_app:pass@cluster0.xyz.mongodb.net/causechain_staging` *(Deferred in Option C)* |
| `JWT_SECRET` | Backend Secret | **Critical Secret** | HMAC-SHA256 JWT signing key | Minimum 32 characters, high entropy | 64-char hex string |
| `JWT_EXPIRES_IN` | Backend Config | Config | Access token lifespan | Standard duration | `15m` |
| `JWT_ISSUER` | Backend Config | Config | JWT `iss` claim | Exact string match | `causechain-auth` |
| `JWT_AUDIENCE` | Backend Config | Config | JWT `aud` claim | Exact string match | `causechain-api` |
| `CORS_ORIGIN` | Backend Config | Config | Allowed frontend origin | Must match Vercel URL, no wildcards | `https://causechain-staging.vercel.app` |
| `TRUST_PROXY` | Backend Config | Operational | Reverse proxy hop count | Integer `1` for Render ingress | `1` |
| `STORAGE_PROVIDER` | Backend Config | Config | File storage adapter selector | Set to `r2` for cloud staging | `r2` |
| `R2_ACCOUNT_ID` | Backend Secret | Deployment Secret| Cloudflare Account Identifier | Hex identifier | 32-char hex string |
| `R2_ACCESS_KEY_ID` | Backend Secret | **Critical Secret** | Cloudflare R2 API Access Key | Alphanumeric key | 32-char alphanumeric |
| `R2_SECRET_ACCESS_KEY`| Backend Secret | **Critical Secret** | Cloudflare R2 Secret Key | 64-character hash | 64-char hex string |
| `R2_BUCKET_NAME` | Backend Config | Config | Target R2 Bucket | Bucket name string | `causechain-staging-evidence` |
| `GEMINI_API_KEY` | Backend Secret | **Critical Secret** | Google AI Studio API Key | Valid Google API Key format | `AIzaSy...` |
| `GEMINI_MODEL` | Backend Config | Config | LLM reasoning model | Valid model identifier | `gemini-3.1-flash-lite` |
| `GEMINI_EMBEDDING_MODEL`| Backend Config| Config | Text embedding model | Valid embedding identifier | `gemini-embedding-001` |
| `RAZORPAY_KEY_ID` | Backend Secret | Deployment Secret| Razorpay Key ID | Test key prefix | `rzp_test_...` |
| `RAZORPAY_KEY_SECRET` | Backend Secret | **Critical Secret** | Razorpay Key Secret | High-entropy string | Alphanumeric secret |
| `RAZORPAY_WEBHOOK_SECRET`| Backend Secret| **Critical Secret** | Webhook signature secret | Minimum 32 characters | High-entropy string |
| `NEXT_PUBLIC_API_URL` | Frontend Config | Public Config | Client API endpoint (Proxy origin) | Mandatory HTTPS, non-loopback | `https://causechain-staging.vercel.app` |
| `NEXT_PUBLIC_SOCKET_URL`| Frontend Config| Public Config | Direct WebSocket backend endpoint | Mandatory HTTPS/WSS, non-loopback | `https://causechain-backend.onrender.com` |
| `UPSTREAM_API_URL` | Frontend Secret | Deployment Secret| Upstream backend target for rewrite proxy | Mandatory HTTPS URL | `https://causechain-backend.onrender.com` |

---

## 4. Account Availability Assumptions & Preflight Verification Gates

Before cloud provisioning begins in Phase 8B.2, the following account entitlements must be verified during Stage 1:

| Provider | Service / Plan | Verified vs Assumed | Billing Requirement | Preflight Verification Check |
| :--- | :--- | :---: | :---: | :--- |
| **Vercel** | Hobby Plan | **Assumed** | None | Confirm GitHub repository link and Hobby build minutes |
| **Render** | Free Plan / Starter | **Assumed** | Free: None / Starter: Credit Card | Confirm account active, zero existing free service hour overlap |
| **Neon** | Serverless Free | **Assumed** | None | Confirm organization created and 0.5 GiB project available |
| **MongoDB Atlas**| Shared M0 | **DEFERRED** | None | Deferred from cloud staging until static IP is provisioned |
| **Cloudflare** | R2 Free Plan | **Assumed** | Card required on file | Confirm R2 API enabled and zero active payment disputes |
| **Google Cloud** | Gemini Free API | **Assumed** | None | Confirm API key active with 15 RPM / 1M TPM quota |
| **Razorpay** | Test Mode | **Assumed** | None | Confirm Sandbox key active; zero live banking required |
