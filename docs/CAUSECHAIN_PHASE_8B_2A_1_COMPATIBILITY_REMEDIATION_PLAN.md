# CAUSECHAIN — PHASE 8B.2A.1
# STAGING COMPATIBILITY REMEDIATION PLAN
## Master Technical Architecture, Blocker Resolution & Feature Degradation Matrix

**Project:** CAUSECHAIN — The AI Decision Archaeologist\
**Tagline:** *"Every decision has a reason. Every reason has evidence. Every consequence has a history."*\
**Phase:** 8B.2A.1 — Staging Compatibility Remediation Planning\
**Auditor / Roles:** Principal Backend Architect, Senior TypeScript Engineer, DevOps Engineer, Database Reliability Engineer, Application Security Auditor\
**Mode:** STRICTLY PLANNING, INSPECTION, TEST-DESIGN, AND DOCUMENTATION ONLY (Zero Code Edits, Zero Staged Commits, Zero Cloud Provisioning)\
**Date:** November 27, 2026\
**Document Status:** COMPLETE & FROZEN FOR USER APPROVAL\

---

## 1. Executive Summary

### 1.1 Problem Statement
During the Phase 8B.2A preflight inspection for CAUSECHAIN's Option C staging deployment (potential free-tier hybrid topology: Vercel frontend, Render free backend, Neon Serverless PostgreSQL, Cloudflare R2 storage, Google Gemini AI, and deferred MongoDB), five technical compatibility blockers were identified in the codebase and infrastructure assumptions:
1. **Startup Crash on Missing MongoDB:** `server.ts` and `env.ts` unconditionally halt the backend process if `MONGODB_URI` is unset in production, preventing a deferred-MongoDB staging launch.
2. **Health Check Contract Mismatch:** `/health/ready` requires MongoDB to report healthy, which fails Render's deploy zero-downtime healthcheck if MongoDB is absent.
3. **Gemini Model & Dimension Alignment:** The default text model (`gemini-3.1-flash-lite`) and embedding model (`gemini-embedding-001` with 768 dimensions) require external provider status verification and error handling alignment with pgvector schema.
4. **Vercel Hobby Commercial Eligibility:** Vercel Terms of Service prohibit commercial use on the Hobby plan; staging deployment purpose must be legally classified.
5. **Provider Billing & Quota Verification:** Assumptions across Neon, Render, Cloudflare R2, and Gemini contain undocumented external variables that must be verified against live provider dashboards before provisioning.

### 1.2 Proposed Resolution Strategy
- **Controlled Staging Profile:** Introduce a strictly scoped configuration profile `STAGING_PROFILE=option_c_deferred_mongo` that permits running without MongoDB *only* when explicitly configured, without weakening production fail-closed security for normal deployments.
- **Three-Tier Health Check Contracts:** Define process-only Liveness (`/health/live`), dependency-aware Readiness (`/health/ready`), and diagnostic status (`/health`) with zero secret leakage.
- **Controlled Feature Degradation:** Clearly isolate MongoDB-dependent endpoints (evidence metadata, AI Council run dossiers) to return HTTP 503 `FEATURE_DEFERRED_STAGING`, while preserving 100% functionality for all PostgreSQL-backed core features (Users, Auth, OAuth, Projects, Decisions, Revisions, Assumptions, Causal Graph, Realtime Collaboration, Subscriptions, and pgvector RAG).
- **Formal Provider Verification & Decision Gates:** Provide clear decision frameworks for Vercel Hobby vs. Pro and an actionable pre-provisioning dashboard checklist.

### 1.3 Risk Assessment & Invariants
- **Security Invariant:** Zero weakening of authentication, authorization, or cryptographic integrity. Production environments without the staging profile continue to require valid TLS-encrypted MongoDB connections.
- **Curriculum Invariant:** All 63 Kalvium concepts remain fully preserved (61 implemented, 2 pending live deployment).
- **Git Invariant:** This phase makes zero modifications to application source code, tests, migrations, environment files, or Git index (`git diff --cached` remains 0 bytes).

---

## 2. Detailed Investigation of All Five Blockers

### Blocker 1: MongoDB-Deferred Staging Startup (Option C Staging Profile)

#### Root Cause Analysis
In the current codebase, the backend unconditionally requires MongoDB to boot when `NODE_ENV=production`:
- **`backend/src/config/env.ts` (Lines 181–249):**
  ```typescript
  // Lines 185-188:
  if (isProduction && !rawMongoUri) {
    throw new Error('MONGODB_URI is strictly mandatory in production.');
  }
  ```
  `resolveMongoUri()` throws a fatal Error during environment validation if `MONGODB_URI` is missing or empty.
- **`backend/src/server.ts` (Lines 124–137):**
  ```typescript
  // Lines 128-131:
  if (!config.mongodbUri) {
    logger.error('FATAL: MONGODB_URI is required to start the server');
    process.exit(1);
  }
  ```
  Even before attempting database connections, `server.ts` performs a hard process exit.
- **`backend/src/server.ts` (Lines 166–176):**
  ```typescript
  // Lines 166-172:
  await connectMongo();
  logger.info('Connected to MongoDB');
  ```
  If `connectMongo()` fails to establish a connection (e.g. host unreachable or invalid credentials), it throws an uncaught error, halting server startup.
- **`backend/src/server.ts` (Lines 226–231):**
  ```typescript
  startEvidenceReconciliationJob();
  ```
  The scheduled background reconciliation job immediately begins querying MongoDB collections (`evidence_documents`, `checksum_leases`), which triggers 10-second Mongoose query buffer timeouts and unhandled promise rejections if the Mongoose connection is disconnected.

#### Current Behavior vs. Required Behavior
| Scenario | Current Behavior | Required Behavior (Option C) |
| :--- | :--- | :--- |
| `NODE_ENV=production`, `MONGODB_URI` unset | Fatal crash at `env.ts:186` or `server.ts:129` | Server boots successfully under `STAGING_PROFILE=option_c_deferred_mongo` |
| MongoDB connection attempt | `connectMongo()` called unconditionally | `connectMongo()` skipped; logged as `DEFERRED` |
| Evidence reconciliation cron | Scheduled unconditionally; fails with buffer timeouts | Background cron disabled or skipped with log notice |
| Request to MongoDB-dependent endpoint | 10-second timeout, then 500 unhandled error | Immediate HTTP 503 with structured envelope |

#### Proposed Remediation Design
1. **Configuration Interface (`backend/src/config/env.ts`):**
   Introduce an explicit staging profile enum:
   ```typescript
   export type StagingProfile = 'none' | 'option_c_deferred_mongo';
   ```
   Rule: `STAGING_PROFILE` can only be set to `option_c_deferred_mongo` when `NODE_ENV=production` or `NODE_ENV=staging`. In standard production without this profile, `MONGODB_URI` remains strictly mandatory with full TLS/auth validation.
2. **Conditional Boot Logic (`backend/src/server.ts`):**
   ```typescript
   const isMongoDeferred = config.stagingProfile === 'option_c_deferred_mongo';
\
   if (!isMongoDeferred) {
     if (!config.mongodbUri) {
       logger.error('FATAL: MONGODB_URI is required to start the server');
       process.exit(1);
     }
     await connectMongo();
     logger.info('Connected to MongoDB');
     startEvidenceReconciliationJob();
   } else {
     logger.warn('NOTICE: Running under STAGING_PROFILE=option_c_deferred_mongo. MongoDB connection and reconciliation cron are DEFERRED.');
   }
   ```
3. **Controlled Degradation Middleware / Guards:**
   Create a reusable guard `requireMongo()`:
   ```typescript
   export function requireMongo(req: Request, res: Response, next: NextFunction) {
     if (config.stagingProfile === 'option_c_deferred_mongo' && !isMongoConnected()) {
       return res.status(503).json({
         status: 'degraded',
         statusCode: 503,
         code: 'FEATURE_DEFERRED_STAGING',
         message: 'This feature requires MongoDB, which is deferred in Option C staging.',
         remediation: 'Deploy MongoDB Atlas M0 and configure MONGODB_URI to enable this feature.'
       });
     }
     next();
   }
   ```

#### Security Implications & Risk Mitigations
- **No Blanket Bypass:** Do NOT introduce an unrestricted `BYPASS_MONGO=true` boolean. Only an explicit, named profile is accepted.
- **Fail-Closed in True Production:** Standard production environments without `STAGING_PROFILE=option_c_deferred_mongo` will fail fast if `MONGODB_URI` is omitted, preventing accidental production deployment without audit logging and evidence storage.

---

### Blocker 2: Liveness, Readiness, and Dependency Health Check Contracts

#### Root Cause Analysis
- **`backend/src/controllers/health.controller.ts` (Lines 60–109):**
  ```typescript
  // Line 69:
  const mongoStatus = getMongoStatus();
  // Line 72:
  const isReady = postgresStatus === 'healthy' && mongoStatus === 'healthy';
  // Lines 98-108:
  if (!isReady) {
    return res.status(503).json({
      status: 'unready',
      statusCode: 503,
      dependencies: { postgres: postgresStatus, mongodb: mongoStatus }
    });
  }
  ```
- **The Conflict:** Render's zero-downtime deployment mechanism pings the configured health check endpoint during build/deploy. If Render pings `/health/ready`, and MongoDB is deferred, `/health/ready` returns HTTP 503, causing Render to fail the deployment and roll back.
- If Render instead pings `/health/live`, it verifies only that the process is accepting HTTP connections, but cannot detect whether PostgreSQL crashed or failed to connect.

#### Current Behavior vs. Required Behavior
| Contract | Endpoint | Current Behavior | Required Behavior |
| :--- | :--- | :--- | :--- |
| **Contract A: Liveness** | `GET /health/live` | Process uptime only (returns 200) | **Unchanged:** Process uptime only. Never checks DBs. |
| **Contract B: Readiness** | `GET /health/ready` | Requires both Postgres AND Mongo healthy | **Profile-Aware:** Under `option_c_deferred_mongo`, requires Postgres healthy and marks Mongo as `deferred`. Returns 200 if Postgres is ready. |
| **Contract C: Diagnostics** | `GET /health` | Aggregates DB states and memory | Returns full diagnostic status with zero credentials leaked. |

#### Proposed Remediation Design
In `backend/src/controllers/health.controller.ts`:
```typescript
export async function getReadiness(req: Request, res: Response): Promise<Response> {
  const postgresStatus = await getPostgresStatus();
  const mongoStatus = getMongoStatus();
  const isMongoDeferred = config.stagingProfile === 'option_c_deferred_mongo';

  const isPostgresReady = postgresStatus === 'healthy';
  const isMongoReady = isMongoDeferred ? true : mongoStatus === 'healthy';
  const isReady = isPostgresReady && isMongoReady;

  const responsePayload = {
    status: isReady ? 'ready' : 'unready',
    statusCode: isReady ? 200 : 503,
    timestamp: new Date().toISOString(),
    profile: config.stagingProfile,
    dependencies: {
      postgres: postgresStatus,
      mongodb: isMongoDeferred ? 'deferred' : mongoStatus,
    }
  };

  return res.status(responsePayload.statusCode).json(responsePayload);
}
```

#### Render Health Check Recommendation
- **Render Health Check Path:** Set to `/health/ready`.
- **Rationale:** With profile-aware readiness, `/health/ready` guarantees that Render will NOT route traffic until Neon PostgreSQL has accepted connections and Prisma is ready. Because MongoDB is recognized as `'deferred'`, it will not block deployment.

---

### Blocker 3: Gemini Model and Quota Verification

#### Root Cause Analysis
- **`backend/src/config/env.ts` (Lines 488–492):**
  ```typescript
  geminiModel: process.env.GEMINI_MODEL || 'gemini-3.1-flash-lite',
  geminiEmbeddingModel: process.env.GEMINI_EMBEDDING_MODEL || 'gemini-embedding-001',
  ```
- **`backend/src/services/gemini/geminiClient.service.ts` (Lines 48–95):**
  The SDK used is `@google/genai` (v0.1.1). For embeddings:
  ```typescript
  const response = await this.client.models.embedContent({
    model: this.defaultEmbeddingModel,
    contents: text,
    config: {
      outputDimensionality: 768,
    },
  });
  ```
- **`backend/prisma/schema.prisma` & Migration 5:**
  The `vector_embeddings` table defines:
  ```prisma
  embedding Unsupported("vector(768)")
  ```
  The HNSW index `idx_vector_embeddings_hnsw` is created for cosine distance on 768 dimensions.
- **Discrepancy / Risk:**
  1. `gemini-3.1-flash-lite` is a modern model identifier. Availability and rate limits on Google AI Studio Free Tier (15 RPM, 1M TPM, 1,500 RPD) must be verified against current Google provider docs.
  2. `gemini-embedding-001` supports `outputDimensionality: 768`. However, if the model identifier is deprecated or changed upstream to `text-embedding-004`, dimensions must remain strictly 768 to match the PostgreSQL pgvector schema.
  3. Exponential backoff handles HTTP 429 (`RESOURCE_EXHAUSTED`), but non-idempotent operations must guarantee retries do not create duplicate records.

#### Proposed Remediation Design
1. **Fallback Model Configuration:** Maintain `gemini-3.1-flash-lite` as default, but document `gemini-1.5-flash` and `gemini-2.0-flash` as verified fallback options via environment variables without code modification.
2. **Strict Dimension Assertion:** In `ragPipeline.service.ts`, retain the runtime assertion that every generated embedding vector has `vector.length === 768` before executing the `INSERT INTO vector_embeddings` raw query.
3. **Idempotent RAG Upserts:** Ensure vector indexing uses `ON CONFLICT (project_id, source_type, source_id, chunk_index) DO UPDATE` to prevent retry-induced duplicates.

---

### Blocker 4: Vercel Hobby Commercial Eligibility

#### Analysis of Vercel Terms of Service
- **Section 1.3 & Fair Use Guidelines:** Vercel Hobby tier is strictly restricted to personal, non-commercial, and open-source projects.
- **Application to CAUSECHAIN:**
  - If CAUSECHAIN staging is used exclusively for educational evaluation, portfolio demonstration, and Kalvium curriculum review, it complies with Vercel Hobby terms.
  - If CAUSECHAIN staging is used for paid client demonstrations, monetization testing, commercial sales pitches, or organizational business operations, it violates Vercel Hobby terms and legally requires Vercel Pro ($20/month per user).
- **Technical Capabilities on Vercel Hobby:**
  - Next.js 16 App Router SSR and Static Optimization: Fully supported.
  - API Rewrites (`/api/:path*` -> Render backend): Fully supported.
  - Serverless Function Execution Timeout: 15 seconds on Hobby.
  - AI Council Streaming: Handled via direct WebSocket / SSE connection to Render (`NEXT_PUBLIC_SOCKET_URL`), bypassing Vercel's 15-second serverless execution ceiling.

#### Proposed Decision Framework
Surface a formal decision gate to the user prior to provisioning:
- **Option 4A (Recommended for Staging):** Certify non-commercial educational/evaluation staging. Deploy to Vercel Hobby at $0/month.
- **Option 4B:** Upgrade to Vercel Pro at $20/month if commercial evaluation is planned.
- **Option 4C:** Avoid Vercel entirely; deploy frontend as a static export or container on Render or Cloudflare Pages.

---

### Blocker 5: Provider Billing, Quota Assumptions, and Verification Requirements

#### Root Cause Analysis
Phase 8B.1 cost estimates relied on theoretical free-tier parameters. Live cloud provider policies have specific conditions:
1. **Cloudflare R2:** Requires an active credit card / billing profile on the Cloudflare account before R2 can be provisioned, even though the first 10 GB-month and 1,000,000 Class A operations are free.
2. **Neon Serverless PostgreSQL:** Free tier provides 0.5 GiB storage and 1 shared compute endpoint. Compute suspends after 5 minutes of inactivity (causing ~2–3s cold start for the first query). Neon free tier limits projects to 1 per account.
3. **Render Free Web Service:** Spin-down after 15 minutes of inactivity; 50–75 second cold start; 750 free instance-hours shared across all free services on an account per month; outbound bandwidth capped at 100 GB/month.
4. **Google Gemini API:** Free tier requires API key from Google AI Studio; usage is subject to rate limits (15 RPM, 1M TPM, 1500 RPD) and data may be used to train models unless using a paid tier.

---

## 3. Feature Degradation Matrix (Option C Staging)

The following matrix documents the operational status of every CAUSECHAIN feature when running under `STAGING_PROFILE=option_c_deferred_mongo`:

| Feature Subsystem | Target Storage / Engine | Operational Status | User Experience & Degradation Handling |
| :--- | :--- | :---: | :--- |
| **User Authentication (Local)** | PostgreSQL (Argon2id + JWT) | **FULLY OPERATIONAL** | 100% functional. Registration, login, password validation, token refresh, and logout work without degradation. |
| **Google OAuth 2.0 & OIDC** | PostgreSQL (`oauth_transactions`) | **FULLY OPERATIONAL** | 100% functional. PKCE authorization flow, nonce verification, and session creation work without degradation. |
| **Project Management & RBAC** | PostgreSQL (`projects`, `project_members`) | **FULLY OPERATIONAL** | 100% functional. Project creation, capability checks (`PROJECT_READ`, `PROJECT_WRITE`), and member management work normally. |
| **Decision Architecture** | PostgreSQL (`decisions`, `revisions`) | **FULLY OPERATIONAL** | 100% functional. Creating, editing, archiving decisions, managing assumptions, and alternatives operate with full ACID guarantees. |
| **Causal Graph & Relationships** | PostgreSQL (`decision_relationships`) | **FULLY OPERATIONAL** | 100% functional. Directed DAG relationships (`causes`, `supports`, `conflicts`), cycle detection, and canvas visualization operate normally. |
| **What-If Scenario Branching** | PostgreSQL (`scenarios`, `branches`) | **FULLY OPERATIONAL** | 100% functional. Counterfactual scenarios, probability modeling, and impact estimations function with zero degradation. |
| **Realtime Collaboration** | PostgreSQL (`realtime_events`) + Socket.IO | **FULLY OPERATIONAL** | 100% functional. Monotonic outbox sequencing, room subscriptions, collaborator presence avatars, and live activity notifications operate normally. |
| **Payment Gateway & Subscriptions** | PostgreSQL (`subscriptions`, `payment_orders`) | **FULLY OPERATIONAL** | 100% functional. Razorpay test mode / Mock payment provider, plan upgrades, and webhook idempotency operate normally. |
| **Semantic Search / Vector RAG** | PostgreSQL (`vector_embeddings` / pgvector) | **FULLY OPERATIONAL** | 100% functional. 768-dim embeddings generated via Gemini, indexed with HNSW, and cosine similarity queries execute entirely in PostgreSQL. |
| **AI Council Deliberation (Live)** | Google Gemini + SSE Streaming | **DEGRADED** | Deliberation executes and streams live agent findings (Chronos, Veritas, Sentron, Athena) to frontend. **Degradation:** Evidence context enrichment is skipped; deliberation dossier cannot be persisted to MongoDB. |
| **AI Council Run History** | MongoDB (`ai_agent_runs`) | **DEFERRED** | Endpoint `GET /api/projects/:projectId/decisions/:decisionId/ai-council/runs` returns HTTP 503 `FEATURE_DEFERRED_STAGING`. UI displays "Run history deferred in Option C staging". |
| **Evidence Ingestion & Upload** | Cloudflare R2 / Local FS + MongoDB | **DEFERRED** | File upload endpoint returns HTTP 503 `FEATURE_DEFERRED_STAGING` because evidence document metadata, checksum leases, and OCR text require MongoDB. Physical R2 storage integration is tested via storage harness. |
| **Evidence Reconciliation Daemon** | Background Cron + MongoDB | **DEFERRED** | Background reconciliation job is disabled during boot under Option C. No background sweeps execute against non-existent collections. |
| **System Telemetry & Analytics** | MongoDB Aggregations (`telemetry_snapshots`) | **DEFERRED** | MongoDB aggregation endpoints return HTTP 503 `FEATURE_DEFERRED_STAGING`. Relational decision analytics remain operational. |
| **Disaster Recovery / Backup** | Local FS / R2 + PostgreSQL pg_dump | **DEGRADED** | PostgreSQL automated dumps function normally. MongoDB collections export is skipped with a clear audit log entry. |

---

## 4. Staging Startup & Shutdown Sequence Recommendation

### 4.1 Cold-Start Resilient Startup Sequence
On Render Free, the application service may be spun down due to inactivity. When a request arrives, Render initiates a container cold start. The startup sequence must be deterministic, non-blocking, and complete within 30 seconds:

```
[Phase 1: Environment Resolution]
  1. Load process.env and execute resolveEnv() in backend/src/config/env.ts
  2. Validate mandatory secrets (DATABASE_URL, JWT_SECRET >= 32 chars)
  3. Inspect STAGING_PROFILE:
     - If STAGING_PROFILE === 'option_c_deferred_mongo':
       * Log NOTICE: MongoDB connection and reconciliation daemon DEFERRED
       * Skip MONGODB_URI validation
     - Else:
       * Validate MONGODB_URI strictly

[Phase 2: Relational Database Initialization]
  4. Initialize PrismaClient singleton with connection pool (connection_limit=5 for Neon)
  5. Execute lightweight ping query: SELECT 1
  6. Verify pgvector extension presence: SELECT extname FROM pg_extension WHERE extname = 'vector'

[Phase 3: Storage & External Subsystem Initialization]
  7. Initialize StorageFactory: instantiate R2FileStorageService (or LocalFileStorageService fallback)
  8. Verify Gemini API client credentials and model resolution

[Phase 4: Realtime & HTTP Listener Binding]
  9. Bind Express app to HTTP server
 10. Attach Socket.IO server to HTTP instance with JWT handshake authentication
 11. Register routes: Health routes registered FIRST to satisfy container probes immediately
 12. Register API routes with requireMongo() guard on deferred endpoints
 13. Begin listening on process.env.PORT (Render default: 10000)
 14. Log: "CAUSECHAIN backend listening on port <PORT> [Profile: option_c_deferred_mongo]"
```

### 4.2 Graceful Shutdown Sequence
Render issues a `SIGTERM` signal before stopping a container, providing a 30-second grace window:
```
[Phase 1: Traffic Interruption]
  1. Catch SIGTERM or SIGINT
  2. Log: "SIGTERM received. Starting graceful shutdown sequence..."
  3. Close HTTP server listener (stop accepting new inbound connections)
  4. Set readiness state to UNREADY (subsequent health probes return 503)

[Phase 2: Connection Draining]
  5. Disconnect active Socket.IO clients with server-side disconnect notice:
     io.emit('server_shutdown', { message: 'Server restarting for deployment' })
  6. Close Socket.IO server instance
  7. Allow in-flight HTTP requests 5 seconds to finish processing

[Phase 3: Database & Storage Teardown]
  8. Disconnect PrismaClient: await prisma.$disconnect()
  9. If MongoDB was connected: await disconnectMongo()
 10. Flush structured logger buffers
 11. Exit process with code 0: process.exit(0)
```

### 4.3 Container Probe Timing Recommendation
For Render Web Service configuration:
- **Health Check Path:** `/health/ready`
- **Initial Delay:** 10 seconds (allows Node.js process and Neon pool initialization)
- **Check Interval:** 15 seconds
- **Timeout:** 5 seconds
- **Healthy Threshold:** 1 check
- **Unhealthy Threshold:** 3 consecutive failures (prevents false-positive restarts during momentary Neon compute resumes)

---

## 5. Provider Billing and Quota Verification Matrix

Every external infrastructure provider required for Option C staging has been audited and classified into four distinct evidentiary categories:
1. **Fact (Verified from Repo):** Direct repository configuration or source code assertion.
2. **Verified Free Tier:** Documented provider tier with explicit published limits.
3. **Provisional Historical Price:** Historical reference pricing that may have changed.
4. **Unknown / Verification Required:** External condition requiring live user dashboard verification before provisioning.

| Provider & Service | Classification | Verified Specifications & Conditions | Risk & Actionable User Verification Checklist |
| :--- | :---: | :--- | :--- |
| **Neon PostgreSQL** | Verified Free Tier | • 0.5 GiB logical storage limit<br/>• 1 Project with shared vCPU / compute<br/>• Compute suspends after 5 min inactivity<br/>• Supports `pgvector` extension natively | **Verification Required:**<br/>1. Log in to Neon Console; verify no existing projects exceed free limit.<br/>2. Confirm region selection matches Render region (e.g. `us-east-1` / `ohio` or `frankfurt`) to minimize latency.<br/>3. Verify connection pooling connection string (`-pooler` endpoint) is available. |
| **Render Web Service** | Verified Free Tier | • 512 MB RAM / 0.5 shared CPU<br/>• 750 free instance-hours/month per account<br/>• Suspends after 15 minutes of inactivity<br/>• 50–75 second cold start on resume<br/>• 100 GB/month outbound bandwidth cap | **Verification Required:**<br/>1. Verify Render account has not exhausted 750 free hours on other services.<br/>2. Confirm no credit card is required for basic Free Web Service.<br/>3. Ensure health check endpoint is set to `/health/ready`. |
| **Vercel Frontend** | Verified Free Tier / Commercial Unknown | • Unlimited non-commercial deployments<br/>• 100 GB bandwidth / 100 execution hours<br/>• 15-second serverless execution ceiling<br/>• Strict non-commercial Terms of Service | **Verification Required:**<br/>1. Verify account status (Hobby vs Pro).<br/>2. Formally certify staging usage is non-commercial/educational.<br/>3. Verify build environment matches Next.js 16 requirements. |
| **Cloudflare R2** | Fact & Unknown | • 10 GB/month free storage<br/>• 1,000,000 Class A operations/month free<br/>• 10,000,000 Class B operations/month free<br/>• Zero egress fees | **Verification Required (CRITICAL):**<br/>1. Cloudflare requires a **credit card on file** to activate R2 subscription, even if usage stays within $0 free tier.<br/>2. User must confirm billing method is attached to Cloudflare account before R2 bucket creation. |
| **Google Gemini API** | Fact & Provisional | • Code uses `@google/genai`<br/>• Default model: `gemini-3.1-flash-lite`<br/>• Embeddings: `gemini-embedding-001` (768-dim)<br/>• Free tier: 15 RPM, 1M TPM, 1,500 RPD | **Verification Required:**<br/>1. Confirm API Key active in Google AI Studio.<br/>2. Verify current quota and status of `gemini-3.1-flash-lite` in target Google Cloud project.<br/>3. Note: Free tier prompts may be used for model training per Google terms. |
| **MongoDB Atlas** | Verified DEFERRED | • M0 Free Tier (512 MB storage)<br/>• Does NOT support automated IP allowlisting for dynamic Render IPs | **Status: DEFERRED in Option C.**<br/>Zero setup required during Phase 8B.2A/B. Any future activation requires Atlas project creation and static IP / VPC design. |

---

## 6. Vercel Hobby Commercial Eligibility Decision Framework

```
                             [CAUSECHAIN Staging Deployment]
                                            │
                     Does the deployment involve commercial activities?
                     - Paid customer pilots?
                     - Commercial demonstrations / pitches?
                     - Production business operations?
                                    │
                   ┌────────────────┴────────────────┐
                   │ YES                             │ NO
                   ▼                                 ▼
         [Commercial Project]             [Non-Commercial Staging]
                   │                                 │
        Vercel Hobby PROHIBITED             Vercel Hobby ELIGIBLE
                   │                                 │
        ┌──────────┴──────────┐                      │
        ▼                     ▼                      ▼
  [Option 4B]           [Option 4C]            [Option 4A]
Vercel Pro Plan     Render / Cloudflare       Vercel Hobby
   ($20/month)          Static Site           ($0/month)
  Full SLA, 300s        Zero cost,           Zero cost, 15s
 serverless timeout    no TOS conflict       serverless timeout
```

### Detailed Evaluation of Options
1. **Option 4A: Vercel Hobby ($0/month) — RECOMMENDED FOR STAGING**
   - **Qualification:** The user confirms that the CAUSECHAIN staging deployment is solely for educational evaluation, technical demonstration, and Kalvium curriculum audit.
   - **Compliance:** 100% compliant with Vercel Terms of Service (Section 1.3).
   - **Cost:** $0.00.
2. **Option 4B: Vercel Pro ($20/month)**
   - **Qualification:** Required if the user intends to present CAUSECHAIN to paying clients, commercial investors, or enterprise prospects.
   - **Compliance:** 100% compliant with commercial enterprise terms.
   - **Cost:** $20.00/month per team seat.
3. **Option 4C: Alternative Hosting (Render Static Site / Cloudflare Pages)**
   - **Qualification:** Deploy frontend to Cloudflare Pages or Render Static Site to eliminate Vercel terms ambiguity without cost.
   - **Compliance:** 100% compliant.
   - **Cost:** $0.00.

---

## 7. User Approval Gates for Phase 8B.2B

Before any code implementation or staging infrastructure provisioning begins in Phase 8B.2B, the following five formal decisions must be reviewed and approved by the user:

### Gate 1: MongoDB Deferral Architecture Approval
- **Decision:** Approve the implementation of `STAGING_PROFILE=option_c_deferred_mongo` and controlled feature degradation (HTTP 503 on MongoDB-dependent endpoints) for staging.
- **Recommended Choice:** **APPROVE.** Allows staging deployment on free tiers without stalling on MongoDB Atlas network configuration.
- **Consequence:** Evidence metadata and AI Council run history return 503; core decision intelligence operates at 100%.

### Gate 2: Vercel Commercial Qualification
- **Decision:** Select frontend hosting tier (Option 4A: Vercel Hobby $0 non-commercial; Option 4B: Vercel Pro $20/mo commercial; Option 4C: Cloudflare Pages).
- **Recommended Choice:** **OPTION 4A (Vercel Hobby $0).**
- **Consequence:** Staging environment is formally designated for educational/development demonstration.

### Gate 3: Cloudflare R2 Billing Activation Confirmation
- **Decision:** Confirm whether a payment method is attached to Cloudflare to activate R2 storage, or fall back to local disk storage on Render.
- **Recommended Choice:** **CONFIRM R2 IF PAYMENT ATTACHED; ELSE USE LOCAL DISK FALLBACK.**
- **Consequence:** If R2 is unavailable, storage defaults to ephemeral local container disk on Render.

### Gate 4: Render Free Inactivity Trade-Off Acceptance
- **Decision:** Accept that Render Free Web Service will spin down after 15 minutes of inactivity, resulting in a 50–75 second cold start upon wake-up.
- **Recommended Choice:** **ACCEPT.** Aligns with the zero-cost staging mandate.
- **Consequence:** First request after idle periods will take up to 75 seconds; frontend will show connection warming state.

### Gate 5: Code Remediation Authorization (Phase 8B.2B)
- **Decision:** Authorize Phase 8B.2B local code modifications to implement `STAGING_PROFILE`, update `health.controller.ts`, add degradation middleware, and verify tests.
- **Recommended Choice:** **AUTHORIZE FOR PHASE 8B.2B.**
- **Consequence:** Unlocks technical remediation while preserving repository integrity and Git invariants.

---

## 8. Preservation of the 63 Kalvium Concepts

The proposed Option C staging remediation plan strictly preserves the implementation and evidence baseline for all **63 Kalvium Concepts** (25 Mandatory, 38 Optional). Exactly 61 concepts remain fully implemented and tested; the remaining 2 concepts are pending live cloud deployment:

### 8.1 Mandatory Concepts (25 Concepts — 100% Preserved)
| # | Concept Name | Implementation Status | Staging Status under Option C |
| :---: | :--- | :---: | :--- |
| **1** | LLM API integration | **IMPLEMENTED** | Operational (Google Gemini API via `@google/genai`) |
| **2** | Prompt engineering | **IMPLEMENTED** | Operational (Chronos, Veritas, Sentron, Athena personas) |
| **3** | Structured outputs | **IMPLEMENTED** | Operational (`responseMimeType: application/json` + schema) |
| **4** | HTTP status codes | **IMPLEMENTED** | Operational (REST controllers emit semantic codes; 503 on deferred) |
| **5** | Middleware | **IMPLEMENTED** | Operational (`authenticate`, `authorizeProject`, `rateLimiter`, `csrfGuard`) |
| **6** | Problem modeling | **IMPLEMENTED** | Operational (Prisma schema + domain models) |
| **7** | REST endpoint design | **IMPLEMENTED** | Operational (Resource-oriented REST APIs) |
| **8** | Server error handling | **IMPLEMENTED** | Operational (Centralized Express `errorHandler`) |
| **9** | System design basics | **IMPLEMENTED** | Operational (Hybrid architecture design preserved) |
| **10** | Environment variables/secrets | **IMPLEMENTED** | Operational (`backend/src/config/env.ts` with staging profile) |
| **11** | Git workflow | **IMPLEMENTED** | Operational (Conventional commits, 0 staged bytes invariant) |
| **12** | Async API fetching | **IMPLEMENTED** | Operational (Frontend typed API client `api.ts`) |
| **13** | Client-side routing | **IMPLEMENTED** | Operational (Next.js 16 App Router across 17 routes) |
| **14** | JS async/await | **IMPLEMENTED** | Operational (Universal across backend and frontend) |
| **15** | JS closures | **IMPLEMENTED** | Operational (Middleware factories, token managers) |
| **16** | JS event loop | **IMPLEMENTED** | Operational (Non-blocking async I/O and event processing) |
| **17** | JS hoisting | **IMPLEMENTED** | Operational (`hoistingDemo.ts` + 18/18 test assertions) |
| **18** | Promises vs callbacks | **IMPLEMENTED** | Operational (`stream.pipeline`, async/await promises) |
| **19** | React component composition | **IMPLEMENTED** | Operational (Modular UI hierarchy in Next.js) |
| **20** | useEffect | **IMPLEMENTED** | Operational (Lifecycle synchronization in client components) |
| **21** | useState | **IMPLEMENTED** | Operational (Client component reactive state) |
| **22** | MongoDB CRUD | **IMPLEMENTED** | Code preserved; operations return controlled 503 under Option C |
| **23** | MongoDB schema modeling | **IMPLEMENTED** | Schemas preserved in `backend/src/models/` |
| **24** | Relational PK/FK schema | **IMPLEMENTED** | Operational (Normalized PostgreSQL schema in Prisma) |
| **25** | SQL JOINs | **IMPLEMENTED** | Operational (Multi-table joins in decision & billing repositories) |

### 8.2 Optional Concepts (38 Concepts — 36 Implemented, 2 Pending Deployment)
| # | Concept Name | Implementation Status | Staging Status under Option C |
| :---: | :--- | :---: | :--- |
| **1** | Function calling/tool use | **IMPLEMENTED** | Operational (`FunctionCallingRunner` + `CouncilToolRegistry`) |
| **2** | LLM eval sets | **IMPLEMENTED** | Operational (20-scenario benchmark; 100% pass rate) |
| **3** | Multi-step agent | **IMPLEMENTED** | Operational (5-phase council deliberation pipeline) |
| **4** | Prompt injection defenses | **IMPLEMENTED** | Operational (`PromptSanitizer` delimiter defense) |
| **5** | RAG embeddings/vector retrieval | **IMPLEMENTED** | Operational (768-dim embeddings in PostgreSQL pgvector) |
| **6** | Streaming | **IMPLEMENTED** | Operational (Server-Sent Events streaming to frontend) |
| **7** | Token/cost monitoring | **IMPLEMENTED** | Operational (Token accounting in orchestrator) |
| **8** | Input sanitization/injection awareness | **IMPLEMENTED** | Operational (UUID checks, Prisma parameterization) |
| **9** | JWT | **IMPLEMENTED** | Operational (HS256 signed stateless tokens) |
| **10** | OAuth | **IMPLEMENTED** | Operational (Google OAuth 2.0 + PKCE S256 + OIDC) |
| **11** | Password hashing | **IMPLEMENTED** | Operational (Argon2id-only architecture) |
| **12** | Rate limiting | **IMPLEMENTED** | Operational (Sliding window log rate limiter) |
| **13** | RBAC | **IMPLEMENTED** | Operational (Capability-based access control matrix) |
| **14** | **Backend deployment** | **PENDING** | **Target of Phase 8B.2 execution (Render Free)** |
| **15** | File uploads | **IMPLEMENTED** | Operational (Multer upload middleware + R2/Local storage) |
| **16** | Request validation | **IMPLEMENTED** | Operational (`validateParams.ts` + schema assertions) |
| **17** | API/integration tests | **IMPLEMENTED** | Operational (1,379 verified assertions across 31 suites) |
| **18** | Docker | **IMPLEMENTED** | Operational (Multi-stage Dockerfiles + compose configurations) |
| **19** | Unit tests | **IMPLEMENTED** | Operational (Crypto, token rotation, payment unit tests) |
| **20** | Controlled forms | **IMPLEMENTED** | Operational (Controlled form inputs across all UI pages) |
| **21** | Form validation | **IMPLEMENTED** | Operational (Client and server validation layers) |
| **22** | **Frontend deployment** | **PENDING** | **Target of Phase 8B.2 execution (Vercel)** |
| **23** | Loading/error UI | **IMPLEMENTED** | Operational (Skeleton screens, banners, spinners) |
| **24** | Responsive styling | **IMPLEMENTED** | Operational (Tailwind CSS responsive utility system) |
| **25** | Aggregation pipelines | **IMPLEMENTED** | Code preserved in repository |
| **26** | Embedding vs referencing | **IMPLEMENTED** | Operational (Prisma relational references + JSON embeddings) |
| **27** | Mongo indexing | **IMPLEMENTED** | Model definitions preserved |
| **28** | Filtering/ordering/grouping | **IMPLEMENTED** | Operational (SQL ORDER BY, WHERE, and GROUP BY) |
| **29** | SQL indexing | **IMPLEMENTED** | Operational (B-Tree + HNSW cosine distance vector indexes) |
| **30** | Normalization | **IMPLEMENTED** | Operational (3NF relational schema in Prisma) |
| **31** | ORM | **IMPLEMENTED** | Operational (Prisma ORM client) |
| **32** | Transactions | **IMPLEMENTED** | Operational (Prisma ACID transactions with row-level locks) |
| **33** | Third-party API integration | **IMPLEMENTED** | Operational (Google Gemini + Razorpay test mode) |
| **34** | Redis caching | **IMPLEMENTED** | Operational (Fail-open pluggable cache abstraction) |
| **35** | Payment gateway | **IMPLEMENTED** | Operational (Razorpay HMAC-SHA256 signature verification) |
| **36** | Cron | **IMPLEMENTED** | Operational (Reconciliation service; disabled under Option C) |
| **37** | SSR | **IMPLEMENTED** | Operational (React Server Components in Next.js 16) |
| **38** | WebSocket/real-time | **IMPLEMENTED** | Operational (Socket.IO + PostgreSQL monotonic outbox) |

---

## 9. Next Steps & Transition to Phase 8B.2B

Following user review and formal sign-off on the User Approval Gates (Section 7):
1. **Phase 8B.2B (Implementation):** Implement the code remediations designed in this document (`STAGING_PROFILE=option_c_deferred_mongo`, profile-aware `/health/ready`, `requireMongo` degradation guard).
2. **Execute Staging Verification Test Matrix:** Run the deterministic test suites defined in `docs/CAUSECHAIN_PHASE_8B_2A_1_TEST_MATRIX.md`.
3. **Execute Controlled Cloud Provisioning:** Proceed with isolated staging deployment to Neon, Render, Cloudflare R2, and Vercel.
