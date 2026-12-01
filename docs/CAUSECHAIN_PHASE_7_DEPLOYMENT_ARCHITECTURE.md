# CAUSECHAIN — PHASE 7 DEPLOYMENT ARCHITECTURE & INFRASTRUCTURE AUDIT
## Baseline Audit, Docker Database Connectivity Resolution & Staging Architecture

---

## 1. Executive Overview

This document presents the comprehensive baseline audit and deployment architecture design for Phase 7 of CAUSECHAIN. In accordance with non-negotiable safety rules, this architecture respects all existing operational invariants:
- Zero disruption or modification to the existing `causechain-postgres` container or its volume.
- Zero modification to the native MongoDB Windows service.
- Zero staging or committing of Git changes (`git diff --cached` strictly empty).
- Absolute preservation of `.agents/` and untracked files.
- Clear separation between local/staging preparations and external cloud provisioning.

---

## 2. Comprehensive Service & Deployment Requirements

### 2.1 Backend API Service (Node.js / Express / TypeScript)
- **Runtime Environment:** Node.js 22 LTS (`node:22-bookworm-slim`).
- **Build Artifacts:** Compiled JavaScript output in `dist/` generated via `npm run build` (`tsc`).
- **Entrypoint:** `node dist/server.js`.
- **Process Model:** Single-process Node.js execution. Sockets and presence registries operate in process-local memory.
- **Port:** Default container port `5000` (mapped to host `5000` or staging port `5001`).
- **Process Security:** Unprivileged user `node` (UID `1000`). Root execution strictly forbidden.
- **Reverse Proxy Contract:** `TRUST_PROXY` supports numeric hop count (`1` for single ingress), `loopback`, or explicit CIDR masks. Unrestricted `TRUST_PROXY=true` fails closed in production.
- **Health Probes:**
  - Liveness: `GET /health/live` and `GET /api/health/live` (returns HTTP 200 `{ status: "ok" }`).
  - Readiness: `GET /health/ready` and `GET /api/health/ready` (actively pings PostgreSQL and MongoDB; returns 200 when healthy, 503 when degraded).
- **Graceful Shutdown:** Intercepts `SIGTERM` and `SIGINT`, drains in-flight requests with a 10s timeout, gracefully closes Socket.IO connections, disconnects cache, and severs database pools cleanly.

### 2.2 Frontend Application (Next.js 16 / React 19 / App Router)
- **Runtime Environment:** Node.js 22 LTS (`node:22-bookworm-slim`).
- **Build Artifacts:** Standalone production build generated via `next build`.
- **Entrypoint:** `npm start` (`next start`).
- **Port:** Default container port `3000` (mapped to host `3000` or staging port `3001`).
- **Process Security:** Unprivileged user `nextjs` (UID `1001`, GID `1001`).
- **API Base URL Resolution:** `resolveApiUrl()` strictly mandates an `https:` URL targeting a non-loopback hostname in production (`NEXT_PUBLIC_API_URL`). Missing, HTTP, or loopback targets fail fast at build and boot time.
- **Security Headers & CSP:** `next.config.ts` dynamically generates Content Security Policy (CSP):
  - `connect-src 'self' <resolved-api-origin>`
  - Strictly omits `'unsafe-eval'`.
  - Enforces `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`.
- **Client Bundle Isolation:** Zero backend secrets or environment credentials are prefixed with `NEXT_PUBLIC_`.

### 2.3 PostgreSQL Relational Database (PostgreSQL 16)
- **Role:** Authoritative relational database for identity, users, projects, decisions, revisions, causal graph relationships, payments, and outbox real-time events.
- **Schema & Migrations:** Managed by Prisma (`prisma/schema.prisma`).
- **Extensions:** `pgvector` enabled for 768-dimensional RAG embeddings.
- **TLS Policy:** `sslmode=verify-full` mandated in production with CA certificate validation. `ALLOW_WEAK_SSLMODE=true` permitted exclusively for local staging/development containers.
- **Role Separation:**
  - Runtime application user: `causechain_app` (least privilege: SELECT, INSERT, UPDATE, DELETE on tables).
  - Migration user: `causechain_migration` (DDL permissions; used for `prisma migrate deploy`).
  - Disallows default `postgres` superuser unless `ALLOW_SUPERUSER_DB=true` break-glass flag is present.

### 2.4 MongoDB Document Database (MongoDB 8.0)
- **Role:** Document metadata, AI agent runs, telemetry, and forensic append-only audit traces.
- **Authentication & Security:** In production, authenticated credentials (`mongodb://user:pass@host/db`) and `tls=true` are strictly enforced by `resolveMongoUri()`. Insecure TLS bypasses (`tlsinsecure=true`) fail fast.
- **Indexes:** Compound and unique indexes on `_id`, `checksumSha256`, `specimenId_timestamp`, and full-text search indexes.

### 2.5 Evidence Artifact Storage
- **Current State:** Local filesystem storage adapter (`localFileStorageService`) at `/app/storage/evidence` (or `storage/evidence/`).
- **Security Controls:**
  - 50MB strict file size limit.
  - Binary magic byte validation (PDF, PNG, JPEG, JSON) prevents extension spoofing.
  - Streaming SHA-256 computation on ingest.
  - Atomic promotion from temporary staging to permanent project-scoped directory.
  - Pre- and post-execution fencing guards with filesystem lock manager (`FilesystemLockManager`).
  - Private access only: No direct public static file serving. All access routed through authenticated endpoint `GET /api/evidence/:id/download`.
- **Cloud Readiness Reality:** The abstract interface `IFileStorageService` is fully implemented for local storage. Cloud S3/GCS adapters are architectural interfaces pending cloud deployment.

### 2.6 Socket.IO Reverse-Proxy & WebSockets
- **Protocols:** HTTP long-polling upgrade to standard WebSockets (`ws://` / `wss://`).
- **Buffer Limits:** 64 KB max HTTP buffer size.
- **Reverse Proxy Ingress Requirements:**
  - Support `Upgrade: websocket` and `Connection: "Upgrade"` headers.
  - For HTTP long-polling handshakes, sticky sessions (cookie affinity) are required if multiple backend processes exist.
  - Single-instance topology: Current presence and socket registries are process-local in the Node.js heap.

---

## 3. Environment Variable Classification Matrix

To ensure zero credential leakage and safe cloud deployment, environment variables are categorized into five distinct tiers:

| Variable Name | Tier / Scope | Sensitivity | Purpose / Description | Production Validation Rule |
| :--- | :---: | :---: | :--- | :--- |
| `NEXT_PUBLIC_API_URL` | Public Frontend | Public | Public backend API endpoint | Mandatory; must be valid HTTPS; loopback forbidden |
| `NODE_ENV` | Shared Runtime | Public | Environment indicator (`production`, `staging`, `development`) | Enforces production security policies when set |
| `PORT` | Shared Runtime | Public | Listening port for service | Defaults to 5000 (backend), 3000 (frontend) |
| `CORS_ORIGIN` | Backend Runtime | Deployment | Comma-separated allowed frontend origins | Wildcards (*) prohibited; valid URLs required |
| `TRUST_PROXY` | Backend Runtime | Deployment | Upstream reverse proxy trust configuration | `true` prohibited in production; hop count or CIDRs |
| `DATABASE_URL` | Database Secret | Critical | PostgreSQL connection string | Requires `sslmode=verify-full` or approved CA |
| `ALLOW_WEAK_SSLMODE` | Backend Runtime | Operational | Permits weaker SSL mode in staging/local | Optional; defaults to false |
| `MIGRATION_DATABASE_URL`| Database Secret | Critical | Elevated PostgreSQL connection for DDL migrations | Optional; falls back to `DATABASE_URL` |
| `MONGODB_URI` | Database Secret | Critical | MongoDB authenticated connection string | Must contain auth credentials and enforce TLS |
| `JWT_SECRET` | Backend Secret | Critical | HMAC SHA-256 signing secret for JWT access tokens | Minimum 32 characters; high entropy |
| `JWT_EXPIRES_IN` | Backend Config | Config | Access token lifespan | Defaults to `15m` |
| `JWT_ISSUER` | Backend Config | Config | JWT `iss` claim | Defaults to `causechain-auth` |
| `JWT_AUDIENCE` | Backend Config | Config | JWT `aud` claim | Defaults to `causechain-api` |
| `BACKUP_HMAC_SECRET` | Backend Secret | Critical | HMAC SHA-256 signing secret for backup manifests | Minimum 32 characters |
| `GEMINI_API_KEY` | Integration Secret| Critical | Google Gemini API key for Decision Council & embeddings | Kept backend-only; never exposed to frontend |
| `GEMINI_MODEL` | Integration Config| Config | Primary Gemini model ID | Defaults to `gemini-3.1-flash-lite` |
| `GEMINI_EMBEDDING_MODEL`| Integration Config| Config | Embedding model ID for pgvector RAG | Defaults to `gemini-embedding-001` |
| `GOOGLE_CLIENT_ID` | Integration Secret| Restricted | Google OAuth 2.0 Client ID | Required for federated login |
| `GOOGLE_CLIENT_SECRET` | Integration Secret| Critical | Google OAuth 2.0 Client Secret | Required for token exchange |
| `GOOGLE_REDIRECT_URI` | Integration Config| Deployment | OAuth callback redirect URL | Must match Google Console authorized redirect URIs |
| `OAUTH_TRANSACTION_SECRET`| Backend Secret | Critical | AES-256-GCM encryption key for PKCE code verifiers | Minimum 32 characters |
| `RAZORPAY_KEY_ID` | Integration Secret| Restricted | Razorpay API key ID (`rzp_test_...`) | Test mode prefix required |
| `RAZORPAY_KEY_SECRET` | Integration Secret| Critical | Razorpay API secret key for HMAC verification | Test mode secret key |
| `RAZORPAY_WEBHOOK_SECRET`| Integration Secret| Critical | Webhook secret for raw body signature audit | Minimum 16 characters |
| `REDIS_ENABLED` | Backend Config | Operational | Toggles Redis caching | Defaults to false |
| `REDIS_URL` | Backend Config | Operational | Redis connection URL | Used if `REDIS_ENABLED=true` |

---

## 4. Resolution of the Docker Database Connectivity Issue

### 4.1 Problem Investigation & Technical Diagnosis
Inspection of running containers revealed:
- `causechain-postgres` container port mapping: `127.0.0.1:5432->5432/tcp`.
- Native MongoDB Windows service port mapping: `127.0.0.1:27017` (Listening on loopback only).

**Root Cause:**
On Windows with Docker Desktop (WSL2 backend), `host.docker.internal` routes traffic from inside containers through the WSL virtual bridge interface (`192.168.65.2` / host gateway). Because `causechain-postgres` is bound strictly to `127.0.0.1` on the host, packets from `host.docker.internal` arrive with a non-loopback destination IP and are immediately rejected by the Windows host TCP network stack.

### 4.2 Comprehensive Evaluation of Safe Alternatives

| Evaluation Dimension | Alternative A: Host-Native Backend Staging Execution | Alternative B: Isolated Staging DB Container & Network | Alternative C: Rebind Existing PostgreSQL Container | Alternative D: Separately Provisioned Cloud DB |
| :--- | :--- | :--- | :--- | :--- |
| **Description** | Run backend staging process on host (`PORT=5001`), connecting directly to `127.0.0.1:5432` and `127.0.0.1:27017` targeting database `causechain_staging`. Frontend runs in Docker or on host. | Spin up an independent `causechain-staging-postgres` container on a dedicated Docker bridge network with an isolated volume (`staging-pgdata`). | Modify the existing `causechain-postgres` container port binding from `127.0.0.1:5432` to `0.0.0.0:5432`. | Provision an external managed PostgreSQL (e.g. Neon/RDS) and MongoDB Atlas cluster for staging. |
| **Security Impact** | **Low Risk.** Databases remain bound to `127.0.0.1` loopback only. Zero external network exposure. | **High Security.** Staging database resides in an internal Docker network, unreachable from the LAN. | **High Risk.** Exposes the development database to the entire local physical LAN / Wi-Fi network. | **High Security.** TLS enforced by cloud provider; protected by cloud security groups. |
| **Data Isolation** | **Logical Isolation.** Staging uses dedicated databases (`causechain_staging`), avoiding dev collisions. | **Physical Isolation.** Completely independent PostgreSQL container and volume. Zero risk to dev volume. | **Zero Physical Isolation.** Dev and staging share the exact same container and volume. | **Physical Isolation.** Independent cloud databases. Zero risk to local development data. |
| **Network Exposure** | Only staging HTTP ports (5001, 3001) are exposed on host. DB ports remain loopback. | Container DB is private to Docker network. | DB port 5432 exposed to `0.0.0.0` (all host network interfaces). | Public cloud endpoints secured via TLS and IP allowlists. |
| **Operational Complexity**| **Very Low.** Uses standard Node.js runtime commands; zero Docker network modifications. | **Low.** Requires one staging docker-compose service definition. | **Moderate.** Requires container recreation, risking volume detachment. | **High.** Requires provisioning accounts, configuring cloud VPCs, and managing remote credentials. |
| **Cost Implications** | **$0.00** | **$0.00** | **$0.00** | Potential cloud hosting costs or credit consumption. |
| **Existing Volumes Affected?** | **NO.** Existing `causechain-postgres` and MongoDB service untouched. | **NO.** Existing container, volume, and service untouched. | **RISK.** Container recreation could detach or damage volume if parameters differ. | **NO.** Existing local databases completely untouched. |
| **User Approval Status** | **Approved.** Respects all non-negotiable safety rules. | **Requires Approval** before creating new container instances. | **STRICTLY PROHIBITED.** Violates Non-Negotiable Rule 1 & 2. | **Requires Explicit Approval** (Rules 6 & 7). |

### 4.3 Staging Decision & Recommendation
- **Selected Immediate Staging Strategy:** **Alternative A** for local staging verification and staging builds. The backend runs with `NODE_ENV=production PORT=5001` connecting locally to `127.0.0.1:5432/causechain_staging` and `127.0.0.1:27017/causechain_staging`, requiring zero container modification and preserving all database volumes.
- **For Containerized Staging Deployment:** If full container orchestration is requested, **Alternative B** (isolated staging container on an internal Docker network) is recommended, subject to explicit user approval before provisioning.

---

## 5. Architectural Recommendations for Production Staging

1. **Staging Ingress Architecture:**
   - Single TLS-terminating reverse proxy (Nginx or Caddy) handling `https://staging.causechain.org` (routing to frontend:3000) and `https://staging-api.causechain.org` (routing to backend:5000).
   - WebSocket upgrades forwarded with HTTP `101 Switching Protocols` support.
2. **Database Provisioning:**
   - Isolated staging PostgreSQL database with `pgvector` extension enabled.
   - Separate database roles for runtime execution (`causechain_app`) and migrations (`causechain_migration`).
3. **Evidence Artifact Pipeline:**
   - Persistent volume mounted at `/app/storage/evidence` with daily backups to `/app/backups`.
4. **Third-Party Integrations:**
   - Dedicated Google OAuth staging client with callback registered for `https://staging-api.causechain.org/api/auth/google/callback`.
   - Razorpay in Test Mode (`rzp_test_...`) with staging webhook endpoint `https://staging-api.causechain.org/api/billing/webhook`.
   - Real Google Gemini API with standard tier quota limits.
