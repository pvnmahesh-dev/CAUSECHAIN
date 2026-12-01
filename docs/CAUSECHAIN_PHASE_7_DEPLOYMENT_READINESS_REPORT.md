# CAUSECHAIN — PHASE 7 DEPLOYMENT READINESS REPORT
## Production Hardening, Runtime Invariants & Third-Party Integration Audit

---

## 1. Executive Summary

This report documents the verification and readiness state of CAUSECHAIN across all technical subsystems prior to staging deployment:
1. **Backend Deployment Readiness (Phase 7.3):** Verified production build, fail-fast configuration validation, reverse-proxy trust policies, security headers, rate limiting, structured logging, health probes, and graceful shutdown lifecycle.
2. **Frontend Deployment Readiness (Phase 7.4):** Verified Next.js 16 production build, server-side rendering, fail-fast production API URL resolution, strict CSP generation without `'unsafe-eval'`, and complete absence of client-bundle secret leakage.
3. **Storage & Database Staging Readiness (Phase 7.5):** Verified PostgreSQL connection pooling, TLS enforcement, pgvector readiness, role separation, and local evidence storage integrity guards.
4. **Third-Party Integration Readiness (Phase 7.6):** Audited Google Gemini SDK integration, Google OAuth 2.0 PKCE and OIDC nonce verification, Razorpay test-mode payment gateway, and Socket.IO real-time event pipeline.

---

## 2. Backend Deployment Readiness Verification (Phase 7.3)

### 2.1 Production Compilation & Startup Command
- **Build Command:** `npm --prefix backend run build` (`tsc`).
  - Output directory: `backend/dist/`.
  - TypeScript compilation: Completed cleanly with **0 errors**.
- **Startup Command:** `node dist/server.js`.
  - The runtime loads `.env` only if present, while production parameters can be injected via container environment variables.
  - Startup fails fast if mandatory parameters (`DATABASE_URL`, `MONGODB_URI`, `JWT_SECRET`) are missing or insecure in production.

### 2.2 Environment Validation & Fail-Fast Behavior
The configuration module in `backend/src/config/env.ts` enforces deterministic validation rules in production (`NODE_ENV === 'production'`):
- **JWT Secret:** Rejects secrets under 32 characters (`MIN_JWT_SECRET_LENGTH = 32`). Development fallback keys are strictly rejected.
- **CORS Allowed Origins:** Prohibits wildcard (`*`). Validates each comma-separated origin for valid `http:` or `https:` protocol syntax.
- **Reverse Proxy Trust:** Rejects `TRUST_PROXY=true` indiscriminately trusting all networks. Validates hop counts (`TRUST_PROXY=1`), `loopback`, or explicit IP/CIDR masks.
- **PostgreSQL TLS Mode:** Requires `sslmode=verify-full` or `sslmode=verify-ca`. Bypasses like `sslaccept=accept_invalid_certs` or `rejectunauthorized=false` throw fatal exceptions.
- **MongoDB URI:** Requires authenticated credentials (username and password) and enforces TLS (`tls=true` or `ssl=true`). Disabling TLS fails fast.

### 2.3 HTTP Security Headers & Helmet Directives
Mounted via `helmet()` in `backend/src/server.ts`:
- **HSTS:** `maxAge: 31536000` (1 year), `includeSubDomains: true`, `preload: true`.
- **Frame Protection:** `X-Frame-Options: DENY` and `frameAncestors: ["'none'"]`.
- **MIME Sniffing:** `X-Content-Type-Options: nosniff`.
- **Referrer Policy:** `strict-origin-when-cross-origin`.
- **Request Body Limit:** Enforces `10mb` limit on JSON and URL-encoded payloads to mitigate DoS buffer exhaustion attacks. Captures `req.rawBody` buffer for webhook signature validation.

### 2.4 Rate Limiting & DoS Protection
Implemented via process-local `SlidingWindowRateLimiter` (`backend/src/middleware/rateLimiter.ts`):
- Login rate limit: 5 requests per 15-minute window per IP.
- Registration rate limit: 3 requests per hour per IP.
- Token refresh limit: 30 requests per minute per IP.
- AI Council deliberation limit: 10 requests per 5-minute window per user.
- Billing order creation limit: 20 requests per hour per user.
- Socket.IO rate limit: 60 events per minute per socket.
- Exceeded limits return HTTP 429 `RATE_LIMIT_EXCEEDED` with a standard `Retry-After` header.

### 2.5 Structured Logging & Sensitive Secret Redaction
Implemented via `StructuredLogger` (`backend/src/utils/logger.ts`):
- Production logs output formatted JSON with ISO timestamp, level, context, and message.
- Automatic recursive redaction scans payloads and sanitizes 35+ sensitive keys (e.g. `password`, `token`, `secret`, `jwtSecret`, `geminiApiKey`, `razorpaySignature`, `keySecret`, `cvv`).
- Embedded credentials in database URIs (`postgres://user:pass@host`) are automatically scrubbed to `postgres://[REDACTED]:[REDACTED]@host`.

### 2.6 Health & Readiness Lifecycle Probes
Implemented in `backend/src/controllers/health.controller.ts`:
- **Liveness Probe (`GET /health/live` & `GET /api/health/live`):** Returns HTTP 200 `{ status: "ok", uptime: <seconds> }` if the process loop is responsive.
- **Readiness Probe (`GET /health/ready` & `GET /api/health/ready`):** Actively executes `SELECT 1` on PostgreSQL and verifies MongoDB `readyState === 1`. Returns HTTP 200 `{ status: "ready" }` only when all core databases respond; returns HTTP 503 `{ status: "not_ready" }` otherwise.
- Never leaks internal credentials, hostnames, ports, or error stack traces to clients.

### 2.7 Graceful Shutdown Lifecycle
Handling `SIGTERM` and `SIGINT` signals in `backend/src/server.ts`:
1. Marks `isShuttingDown = true` to reject new connections with 503 or immediate termination.
2. Stops recurring background cron jobs (Evidence reconciliation daemon and automated backup scheduler).
3. Closes real-time Socket.IO server, draining active presence registries.
4. Closes HTTP server with a 10-second forced drain ceiling.
5. Gracefully disconnects Redis cache, PostgreSQL Prisma pool, and MongoDB Mongoose client.
6. Process exits with code 0.

---

## 3. Frontend Deployment Readiness Verification (Phase 7.4)

### 3.1 Next.js 16 Production Build
- **Build Command:** `NEXT_PUBLIC_API_URL="https://api.causechain.io" npm --prefix frontend run build` (`next build`).
- **Compilation Output:** Compiled in 687ms; finished TypeScript checks in 3.0s.
- **Static Route Generation:** Prerendered **17/17 routes** as static content with zero errors:
  - `/`, `/_not-found`, `/ai-council`, `/analytics`, `/auth/callback`, `/dashboard`, `/decisions`, `/evidence`, `/graph`, `/login`, `/projects`, `/register`, `/settings`, `/time-machine`, `/what-if`.

### 3.2 Server-Side Rendering (SSR) & Route Separation
- Landing page (`/`) is implemented as a React Server Component (no root `"use client"` directive) exporting typed OpenGraph `Metadata` for SEO.
- Interactive components (e.g. `ConnectionStatusBadge`, `TopNavbar`, `SocketProvider`) are decoupled as isolated client islands.
- Protected views (`/dashboard`, `/decisions`, `/projects`, `/evidence`) enforce client auth checks with `useAuth()`, redirecting unauthenticated users to `/login`.

### 3.3 Fail-Fast Production API URL Resolution
Implemented in `frontend/src/lib/config/apiUrl.ts`:
- In production (`NODE_ENV === 'production'`), `NEXT_PUBLIC_API_URL` is mandatory.
- Rejects missing, empty, or whitespace-only variables.
- Requires valid `https:` protocol.
- Prohibits loopback/localhost hostnames (`localhost`, `127.0.0.1`, `::1`, `0.0.0.0`, `.local`, `.localhost`).
- Prohibits embedded credentials, search queries, or hash fragments.
- Prevents silent fallback to `http://localhost:5000`.

### 3.4 Dynamic Content Security Policy (CSP) Generation
Implemented in `frontend/next.config.ts`:
- Generates strict CSP headers on all routes:
  - `connect-src 'self' <resolved-api-origin>`
  - `script-src 'self' 'unsafe-inline'` (strictly omits `'unsafe-eval'`).
  - `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`.
- Production build fails fast if `NEXT_PUBLIC_API_URL` is invalid or missing during CSP generation.

### 3.5 Client Secret Isolation
- Audited all frontend source files: Zero backend private secrets (Argon2 hashes, JWT secrets, database connection strings, Gemini API keys, Razorpay secret keys) are imported or prefixed with `NEXT_PUBLIC_`.

---

## 4. Storage & Database Staging Readiness (Phase 7.5)

### 4.1 PostgreSQL 16 Relational Engine
- **Connection Management:** Connection pooling managed by Prisma Client.
- **TLS Protocol:** Configured for `sslmode=verify-full` with trusted root certificates.
- **Role Permissions:** Production mandates application runtime role `causechain_app` (DML only) separate from migration role `causechain_migration` (DDL).
- **pgvector Extension:** Verified available and active; powers 768-dimensional normalized decision embeddings.
- **Migration Deployment:** Production migrations are applied strictly via `npx prisma migrate deploy`.

### 4.2 MongoDB 8.0 Document Store
- **Connection Pool:** Mongoose connection pool with automatic retry on transient socket drops.
- **TLS & Authentication:** Mandates SCRAM-SHA-256 or certificate authentication with `tls=true`.
- **Indexing:** Automated synchronization of unique and compound indexes (`specimenId`, `checksumSha256`, full-text).
- **Append-Only Immutability:** Application models prohibit in-place updates or deletions on forensic events and completed AI runs.

### 4.3 Evidence Storage Subsystem
- **Current Architecture:** Local filesystem storage service (`LocalFileStorageService`) storing artifacts at `storage/evidence/{projectId}/{hash}.{ext}`.
- **Integrity Enforcement:**
  - File size bounded at 50 MB.
  - Magic byte validation checks binary signatures for PDF, PNG, JPEG, and JSON.
  - Streaming SHA-256 checksum calculated on ingest and verified before database reference commitment.
  - Deduplication: Identical file uploads across decisions share a single disk artifact with independent PostgreSQL references.
  - Non-destructive quarantine: Deletions move files to `.quarantine/` guarded by kernel-level filesystem locks.
- **Cloud Storage Status:** Interface `IFileStorageService` defines cloud-agnostic methods (`stageUpload`, `promoteFile`, `getFileStream`, `quarantineFile`). A native AWS S3 or Google Cloud Storage adapter is an architectural specification currently pending implementation.

---

## 5. Third-Party Integration Readiness (Phase 7.6)

### 5.1 Google Gemini AI Integration
- **SDK:** Official `@google/genai` SDK v3.6.1.
- **Key Management:** `GEMINI_API_KEY` is strictly server-side and never exposed to clients.
- **Models:** Primary model `gemini-3.1-flash-lite`, embeddings via `gemini-embedding-001`.
- **Resilience:** Requests enforce a 30s timeout (`GEMINI_TIMEOUT_MS`) and up to 3 automatic retries (`GEMINI_MAX_RETRIES`) on HTTP 429/503.
- **Telemetry & Cost:** Token counts (prompt, candidate, total) and estimated USD costs are tracked per deliberation run in MongoDB.
- **Production Guard:** Production mode prohibits mock fallbacks for AI Council deliberations.

### 5.2 Google OAuth 2.0 & Identity Federation
- **Protocol:** OpenID Connect (OIDC) and OAuth 2.0 authorization code grant.
- **PKCE:** RFC 7636 compliant with high-entropy `code_verifier` (86 chars) and `code_challenge_method=S256`. Verifiers are encrypted at rest with AES-256-GCM.
- **Nonce & State:** CSPRNG 256-bit hex tokens for `state` and `nonce`. Nonce validation against Google's ID token claim is mandatory.
- **Anti-Auto-Link:** Password accounts cannot be silently claimed by OAuth without explicit reauthentication within 300 seconds (`auth_time` verification).

### 5.3 Razorpay Payment Gateway (Test Mode)
- **Environment:** Test mode prefix `rzp_test_...` enforced. Zero live transactions.
- **Authoritative Pricing:** Plan price map in `billing.service.ts` dictates amounts (STARTER: ₹0, PRO: ₹2,499, TEAM: ₹7,999); client amounts are ignored.
- **Signature Validation:** Checkout verification verifies HMAC SHA-256 over `${orderId}|${paymentId}` using `RAZORPAY_KEY_SECRET`.
- **Webhook Raw-Body Audit:** Webhook signature verification operates on unparsed `req.rawBody` buffer using `RAZORPAY_WEBHOOK_SECRET`.
- **Idempotency:** Payment events are recorded in `reconciliation_audit_logs` and PostgreSQL `payments` table with row-level locks preventing duplicate credits.

### 5.4 Socket.IO Real-Time Messaging Subsystem
- **Security:** Handshake verifies JWT access token and active database user status. Project room join requires verified project membership.
- **Durability:** Transactional outbox commits events to `realtime_events` with monotonic sequence numbers. Reconnection uses `events:sync` with retention boundary detection.
- **Known Limitation:** Presence registry and active socket maps are strictly process-local in the Node.js heap. Clustered or multi-instance deployment requires `@socket.io/redis-adapter` and distributed presence.
