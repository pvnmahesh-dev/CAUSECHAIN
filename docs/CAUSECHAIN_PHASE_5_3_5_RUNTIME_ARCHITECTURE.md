# CAUSECHAIN — Phase 5.3.5 Runtime Architecture
## Technical Specification of Production Runtime, SSR, Caching, and Security Controls

**Platform:** CAUSECHAIN — The AI Decision Archaeologist\
**Phase:** 5.3.5 (Production Deployment & Runtime Readiness)\
**Date:** November 22, 2026\

---

## 1. Architectural Topology

CAUSECHAIN implements a multi-tier, hybrid architecture engineered for deterministic architectural governance, immutability, and high availability:

```
+-----------------------------------------------------------------------------------+
|                                 CLIENT TIER                                       |
|                                                                                   |
|   +-----------------------------+        +------------------------------------+   |
|   |  Public RSC Landing Pages   |        |   Authenticated Dashboard Island   |   |
|   |  (/, /_not-found)           |        |   (/dashboard, /decisions, etc.)   |   |
|   |  - Static / Server Rendered |        |   - Client-side Hydration          |   |
|   |  - Zero Secret Exposure     |        |   - In-Memory Bearer Token Closure |   |
|   |  - Typed SEO / OpenGraph    |        |   - Web Locks Single-Flight Refresh|   |
|   +-----------------------------+        +------------------------------------+   |
+-----------------------------------------------------------------------------------+
                                         |
                                         | HTTPS (Enforced CSP & CSRF)
                                         v
+-----------------------------------------------------------------------------------+
|                            APPLICATION / API TIER                                 |
|                                                                                   |
|   Node.js / Express Backend (Port 5000)                                           |
|   - Fail-Fast Boot Environment Validation (PostgreSQL, MongoDB, 256-bit JWT)      |
|   - Process Probes: /health/live (Process Alive) | /health/ready (DBs Pinged)     |
|   - Structured JSON Logger with Recursive Sensitive Field & URI Redaction         |
|   - Graceful Shutdown Manager (SIGTERM/SIGINT with 10s Active Connection Drain)   |
|                                                                                   |
|   Optional Performance Cache Abstraction (ICacheService / CacheManager)           |
|   - Project Key Isolation: causechain:proj:<id>:decisions:<hash>                  |
|   - Prohibited Key Security Guard: assertCacheableKey (Zero Auth/Blob Caching)    |
|   - Read-Through getOrSet with Fail-Open Outage Resilience                        |
+-----------------------------------------------------------------------------------+
             |                                    |                      |
             v                                    v                      v
+------------------------+              +-------------------+   +-------------------+
|  POSTGRESQL 16 (CORE)  |              |   MONGODB 8.0     |   | PHYSICAL STORAGE  |
|                        |              |                   |   |                   |
| - Authoritative State  |              | - Evidence Docs   |   | Local filesystem  |
| - Relational Entities  |              | - AI Council Runs |   | storage adapter   |
| - CAS Refresh Tokens   |              | - Audit Journals  |   | under             |
| - pgvector Embeddings  |              | - Telemetry Docs  |   | storage/evidence  |
+------------------------+              +-------------------+   +-------------------+
```

---

## 2. Server Lifecycle & Graceful Shutdown Subsystem

The backend server lifecycle is orchestrated in `backend/src/server.ts` to ensure zero dropped requests during rolling updates:

### 2.1 Boot Sequence
1. **Environment Validation:** `validateProductionStartup()` checks mandatory variables (`DATABASE_URL`, `MONGODB_URI`, `JWT_SECRET`). If invalid in production, writes fatal structured error and terminates immediately (`process.exit(1)`).
2. **Database Initialization:** Concurrent asynchronous initialization of PostgreSQL Prisma client and MongoDB Mongoose pool via `connectDatabase()`.
3. **Background Daemon Startup:** Schedules the evidence reconciliation cron worker (`startEvidenceReconciliationJob()`) and automated backup scheduler (`backupSchedulerService.start()`).
4. **HTTP Listener:** Starts Express HTTP server on the configured port.

### 2.2 Shutdown Sequence
1. Intercepts `SIGTERM` (orchestrator shutdown) or `SIGINT` (manual interrupt).
2. Sets `isShuttingDown = true`. Readiness probes immediately transition to unhealthy (HTTP 503) to divert incoming load balancer traffic.
3. Stops background jobs to prevent duplicate sweeps: `stopEvidenceReconciliationJob()` and `backupSchedulerService.stop()`.
4. Closes HTTP server with `server.close()`, actively draining current requests.
5. Enforces a 10-second timeout guard. If requests do not finish within 10 seconds, force terminates.
6. Disconnects cache service adapters, PostgreSQL Prisma connection pool, and MongoDB Mongoose connection.
7. Exits cleanly with status 0.

---

## 3. Health Probes & Observability Architecture

Health endpoints are mounted at both root (`/health`, `/health/live`, `/health/ready`) and API paths (`/api/health*`):

1. **Liveness Probe (`/health/live`):**
   - High-frequency probe for process responsiveness.
   - Evaluates process uptime and Node event-loop health.
   - Never queries downstream databases. Returns HTTP 200 `{ status: "ok", service: "causechain-backend", uptime }`.

2. **Readiness Probe (`/health/ready`):**
   - Evaluates whether the backend instance is capable of accepting user requests.
   - Executes active lightweight ping against PostgreSQL: `prisma.$queryRaw`SELECT 1``.
   - Checks MongoDB connection state: `mongoose.connection.readyState === 1`.
   - Checks optional Redis availability if enabled.
   - If core databases are reachable: returns HTTP 200 `{ status: "ready", checks: { postgres: "healthy", mongodb: "healthy" } }`.
   - If either database is unreachable: returns HTTP 503 `{ status: "not_ready", checks: { ... } }`.
   - **Zero Information Leakage:** Hostnames, IP addresses, database names, and internal error stacks are strictly omitted from response payloads.

3. **Structured Logger (`backend/src/utils/logger.ts`):**
   - Production logs output newline-delimited JSON with `timestamp`, `level`, `service`, `message`, and sanitized `meta`.
   - Recursive sanitization redacts sensitive field names (`password`, `token`, `secret`, `authorization`, `cookie`, `apiKey`, `databaseUrl`, `mongodbUri`).
   - URI credential parser replaces `user:pass@host` patterns with `[REDACTED]:[REDACTED]@host`.

---

## 4. Optional Redis Caching Layer Architecture

To accelerate read operations on high-traffic decision collections without compromising consistency:

1. **Authoritative Core Invariant:**
   - PostgreSQL is authoritative at all times.
   - Redis operates strictly as an ephemeral, read-through performance cache.
   - If Redis crashes, is disconnected, or is disabled, the system fails open: queries transparently fall back to PostgreSQL with zero user-visible errors.

2. **Prohibited Key Guard (`assertCacheableKey`):**
   - Caching of passwords, refresh tokens, access tokens, authentication decisions, authorization permission matrices, user sessions, or physical evidence blobs is strictly prohibited.
   - Any attempt to set or read a prohibited key pattern immediately throws an Error before touching the network.

3. **Key Isolation & Mutation Invalidation:**
   - Keys are isolated per project: `causechain:proj:<projectId>:decisions:<filterSha256>`.
   - Mutation operations in `DecisionController` (`create`, `update`, `deleteDecision`) execute atomic PostgreSQL modifications first, then invoke `cacheService.invalidateProject(projectId)` to evict all cached queries for that project namespace.

4. **Zero-Dependency Native Socket Client (`RedisCacheAdapter`):**
   - Implements Redis Serialization Protocol (RESP) directly using Node.js native `net` and `tls` sockets.
   - Eliminates vulnerabilities and version mismatch risks associated with heavy third-party driver dependencies.

---

## 5. Frontend SSR & Security Architecture

1. **React Server Components (RSC):**
   - Public landing page (`frontend/src/app/page.tsx`) executes as an RSC without client-side JavaScript execution overhead.
   - Exports typed `Metadata` containing canonical title, description, and OpenGraph metadata for search indexing.
   - Interactive `<BackendConnectionStatus />` component is isolated into a client island.

2. **Client-Side Hydration on Authenticated Dashboards:**
   - Dynamic workspaces (`/dashboard`, `/decisions`, `/evidence`, `/ai-council`, `/graph`) require caller authentication.
   - Utilizes Next.js client hydration with in-memory Bearer token state (zero storage in `localStorage` or `sessionStorage`).
   - Coordinates multi-tab token rotation via Web Locks API (`causechain_auth_refresh`) with single-flight leader election.

3. **Fail-Fast Centralized API URL Validation (`frontend/src/lib/config/apiUrl.ts`):**
   - In production, `NEXT_PUBLIC_API_URL` must be explicitly configured, parseable, and use `https:`.
   - Localhost, `127.0.0.1`, loopback addresses, `.local` domains, and insecure HTTP are strictly rejected during build and boot.
   - REST API calls, SSE streaming, and Next.js CSP configuration derive from this centralized origin.

---

## 6. Multi-Stage Containerization Architecture

1. **Backend (`backend/Dockerfile`):**
   - `builder`: Node 22 alpine, installs full dependencies, compiles TypeScript with `tsc`, prunes development dependencies.
   - `runner`: Minimal alpine image, non-root user `node` (UID 1000), runs compiled `dist/server.js`, contains container healthcheck.
   - `.dockerignore`: Prevents copying `.env*`, `node_modules`, `storage/evidence`, and `backups`.

2. **Frontend (`frontend/Dockerfile`):**
   - `deps`: Installs production dependencies.
   - `builder`: Builds Next.js static and server components via `next build`.
   - `runner`: Minimal alpine image, non-root user `nextjs` (UID 1001), port 3000, contains container healthcheck.
   - `.dockerignore`: Prevents copying `.env*`, `node_modules`, and `.next`.

3. **Docker Compose (`docker-compose.yml`):**
   - Orchestrates backend and frontend services.
   - Employs `extra_hosts: ["host.docker.internal:host-gateway"]` to route database traffic directly to existing host instances (`causechain-postgres` and MongoDB on host port 27017).
   - Prevents the creation of redundant, out-of-sync database containers.
