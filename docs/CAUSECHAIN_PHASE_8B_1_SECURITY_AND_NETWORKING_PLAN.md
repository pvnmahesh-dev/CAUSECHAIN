# CAUSECHAIN — Phase 8B.1 Security & Networking Plan
## Defense-in-Depth, Network Topology, Trust Boundaries, Least Privilege & STRIDE Threat Model
### Phase 8B.1.2 Final Architecture Freeze Edition

**Project:** CAUSECHAIN — The AI Decision Archaeologist\
**Document Version:** 1.2.0 (Phase 8B.1.2 Final Architecture Freeze)\
**Status:** COMPLETE / FROZEN FOR FINAL USER REVIEW (STRICT READ-ONLY INFRASTRUCTURE — ZERO PROVISIONING)\
**Author:** Principal Application Security Engineer, Cloud Architect & Technical Reviewer\
**Date:** November 26, 2026\
**Git Baseline Commit:** `ab314ed745102158865c38642d83cec9c9e0c4ec` on branch `master`\

---

## 1. Executive Summary & Security Policy

The CAUSECHAIN security architecture is founded on **Zero Trust**, **Least Privilege**, and **Defense-in-Depth**.

### Non-Negotiable Security Mandate:
> [!CAUTION]
> **CAUSECHAIN does not authorize MongoDB Atlas access through `0.0.0.0/0`.**
> Network access restrictions represent a fundamental perimeter control. Under no circumstances may application authentication (SCRAM-SHA-256) or wire encryption (TLS 1.3) be treated as a substitute for network perimeter isolation. If an authorized restricted network path (such as a verified static egress IP) is not available, MongoDB Atlas cloud staging **is deferred**.

---

## 2. Trust Boundaries & Network Perimeter

```mermaid
flowchart TD
    subgraph Zone0 ["Untrusted Public Perimeter"]
        Internet["Public Internet"]
        Browsers["Client Web Browsers"]
        WebhookSenders["Third-Party Webhooks (Razorpay)"]
    end

    subgraph Zone1 ["Semi-Trusted Edge Perimeter (Vercel)"]
        VercelCDN["Vercel Global Edge Network (TLS 1.3 Termination, WAF)"]
        VercelFunctions["Next.js SSR & Serverless Rewrite Proxy (/api/:path*)"]
    end

    subgraph Zone2 ["Isolated Compute Perimeter (Render - Single Instance)"]
        RenderIngress["Render TLS Termination & Ingress (TRUST_PROXY=1)"]
        ExpressCore["Node.js Application Runtime (dist/server.js, UID 1000)"]
        SocketEngine["Socket.IO Real-Time Service (/socket.io)"]
    end

    subgraph Zone3 ["Hardened Persistence Tier (Cloud Managed)"]
        NeonDB["Neon PostgreSQL 16 (TLS verify-full, Port 5432)"]
        AtlasRestricted["MongoDB Atlas 8.0 (RESTRICTED to Static IP or DEFERRED)"]
        R2Bucket["Cloudflare R2 Private Bucket (AWS SigV4, HTTPS)"]
    end

    Zone0 -->|"TLS 1.3 / HTTPS"| Zone1
    Zone0 -->|"Direct WSS (Bearer Auth Handshake)"| Zone2
    Zone1 -->|"HTTPS Proxy Forward (/api/*)"| Zone2
    Zone2 -->|"Encrypted Database Sessions"| Zone3
```

---

## 3. Ingress, Egress & MongoDB Atlas Network Resolution

### 3.1 Network Perimeter Defense vs Application Authentication
Network-level filtering and application authentication operate at distinct architectural layers:
1. **Network Layer Isolation:** Restricts TCP connection establishment exclusively to trusted sources. It prevents arbitrary public hosts from opening sockets, probing open ports, or attempting to negotiate connections.
2. **Application Layer Security:** Verifies identity (SCRAM-SHA-256) and encrypts payloads (TLS 1.3). It protects data in transit and ensures authorized operations.
3. **Core Architectural Principle:** Application authentication does not replace network perimeter filtering. Without network filtering, the database port is exposed to arbitrary internet traffic, connection saturation, and denial-of-service risks.

### 3.2 Provider-Supported Connectivity Evaluation

| Connectivity Method | Provider & Architecture | Technical Suitability | Cost Classification | Security Status |
| :--- | :--- | :--- | :--- | :---: |
| **0.0.0.0/0 All IPs** | Open Atlas Firewall to all public IPs | Unacceptable | $0.00 | **REJECTED (CRITICAL BLOCKER)** |
| **Static Outbound IP** | Render Static Egress IP Add-on | **High** (Whitelists single `/32` IP) | Historical estimate: ~$4.00/mo *(CURRENT PROVIDER VERIFICATION REQUIRED)* | **APPROVED (Option B)** |
| **AWS VPC Peering / PrivateLink**| Atlas Dedicated Network Peering | High (Zero internet exposure) | Requires Atlas M10+ (~$57–$60/mo) | **APPROVED (Production Reference)** |
| **Automated IP Sync Script**| Atlas Admin API hook on Render boot | Fragile (Mid-session IP rotation drops DB) | $0.00 | **UNSTABLE / REJECTED** |
| **Secure Interim Deferral**| Defer Atlas staging; local dev & mock | **High** (Zero firewall compromise) | Potential free-tier ($0.00 within limits) | **APPROVED (Option C Baseline)** |

### 3.3 Interim Staging & Local Database Isolation Rules:
- **Rule 1 (Local Service Isolation):** The existing native Windows MongoDB service at `127.0.0.1:27017` is strictly reserved for local development on the workstation. It is **never** connected to from remote staging compute.
- **Rule 2 (No Docker Mutation):** **No MongoDB Docker container is introduced, provisioned, or modified.** The native Windows service remains untouched.
- **Rule 3 (Option C Deferral):** Under Option C (Potential free-tier configuration — estimated cost may be $0 within applicable provider limits and eligibility, subject to current provider verification, usage, overages, taxes, and service availability), **MongoDB Atlas cloud connectivity is DEFERRED**. Unit and integration tests utilize in-memory/mock document doubles where appropriate. Core relational data, auth, pgvector, and ADR graph functionality are validated on Neon PostgreSQL without exposing Atlas to the internet.
- **Rule 4 (Option B Prerequisite):** Under Option B (Funded Staging), MongoDB Atlas is connected only after a Render Static Outbound IP is provisioned and whitelisted as an exact `/32` CIDR entry.

---

## 4. SSE Streaming Security & Authentication Analysis

Empirical source code inspection reveals the concrete security architecture governing AI Council deliberation streaming:

### 4.1 Implementation Reality (Source-Verified):
- **Endpoint:** `POST /api/projects/:projectId/decisions/:decisionId/ai-council/deliberate?stream=true`
- **Client Implementation:** `frontend/src/services/api.ts` (`deliberateAICouncilStream`).
- **Mechanism:** Implemented via standard browser `fetch()`, consuming chunks with `res.body.getReader()` (`ReadableStreamDefaultReader`) and `TextDecoder`. **Native browser `EventSource` is NOT used.**
- **Authentication:** `Authorization: Bearer <accessToken>` header is attached directly to the `fetch` request. Tokens are never passed in URL query strings.
- **Security Validation Pipeline:**
  1. `authenticate` middleware: Validates JWT access token, extracting user ID and global role.
  2. `validateUuidParam`: Strictly validates format of `projectId` and `decisionId`.
  3. `requireProjectAccess()` & `requireCapability('AI_DELIBERATION_TRIGGER')`: Enforces project-level RBAC.
  4. `csrfGuard`: On `POST`, validates `Origin` or `Referer` against `getAllowedOrigins()`.
  5. `aiCouncilRateLimiter`: Enforces sliding-window rate limit.
  6. Disconnection Handling: Client cancellation (`controller.abort()`) emits `close` on the Node.js request, triggering `req.on('close')`, which halts the Gemini orchestrator and broadcasts `AI_CANCELLED` via Socket.IO.

### 4.2 Streaming Ingress & Platform Timeout Constraints:
- **Vercel Hobby Serverless Timeout (15s):** Because multi-agent deliberation across Chronos, Veritas, Sentron, and Athena takes 25 to 45 seconds, routing this `fetch` call through Vercel's serverless rewrite proxy (`/api/:path*`) risks HTTP 504 Gateway Timeout truncation.
- **Direct Backend Ingress Option:** If configured to target Render origin directly (`NEXT_PUBLIC_SOCKET_URL` $\rightarrow$ `https://<service-name>.onrender.com`):
  - Browser passes `Origin: https://<project-name>.vercel.app`.
  - Express CORS configuration explicitly allows the Vercel frontend origin (`CORS_ORIGIN`).
  - `csrfGuard` validates the allowed origin.
  - Bearer token is validated in memory.
  - Direct connection supports long-duration streaming without 15s serverless limits.

---

## 5. Least-Privilege Database Access Architecture

PostgreSQL credentials are strictly separated into two distinct roles:

```mermaid
flowchart TD
    subgraph MigrationFlow ["Phase A: Schema Migration (CI/CD / One-Off Job)"]
        Migrator["Prisma Migrate CLI (`prisma migrate deploy`)"]
        MigUser["Role: causechain_migration"]
        MigPermissions["Permissions: CREATE, ALTER, DROP, REFERENCES, INDEX"]
        Migrator --> MigUser --> MigPermissions
    end

    subgraph RuntimeFlow ["Phase B: Application Runtime (Web Service)"]
        AppServer["Express Application Runtime"]
        AppUser["Role: causechain_app"]
        AppPermissions["Permissions: SELECT, INSERT, UPDATE, DELETE on tables only"]
        AppServer --> AppUser --> AppPermissions
    end

    NeonCluster["Neon PostgreSQL 16 Instance"]
    MigPermissions ==>|"Runs DDL"| NeonCluster
    AppPermissions ==>|"Runs DML"| NeonCluster
```

1. **`causechain_migration` (DDL Role):** Elevated DDL privileges used strictly for `prisma migrate deploy`.
2. **`causechain_app` (Runtime DML Role):** Strictly granted `SELECT`, `INSERT`, `UPDATE`, `DELETE` on tables and `USAGE` on sequences. Denied all DDL (`CREATE`, `ALTER`, `DROP`).
3. **Fail-Fast Superuser Defense:** `resolveDatabaseUrl()` automatically halts server boot if default superusers (`postgres`, `root`, `superuser`) are detected without the `ALLOW_SUPERUSER_DB=true` break-glass flag.

---

## 6. Authentication, Session & Cookie Security Architecture

- **Same-Origin Rewrite Proxy:** All client authentication calls target the frontend origin (`/api/auth/*`) and are rewritten to Render server-side.
- **Authoritative Refresh Cookie:**
  ```
  Set-Cookie: refreshToken=eyJhbGciOi...;
              Path=/api/auth;
              HttpOnly;
              Secure;
              SameSite=Strict;
              Max-Age=604800
  ```
- **Access Tokens:** Short-lived JWTs (15 minutes) kept strictly in memory (React context/state). Never written to `localStorage` or `sessionStorage`.
- **CORS Allowed Origins:** Validated via `getAllowedOrigins()`. Wildcards (`*`) are strictly prohibited across all environments.

---

## 7. Evidence Artifact & R2 Object Storage Security

- **Binary Header Validation:** Enforces magic byte checks (`validateFileSignature()`) for PDF, PNG, JPEG, and JSON. File extensions are discarded.
- **50 MB File Ceiling:** Enforced at both Express body parser middleware and stream ingestion level.
- **Streaming SHA-256 Checksum Calculation:** Calculated in real-time as data streams into memory/storage. Discrepancies trigger an immediate abort.
- **Private Bucket Security:** The Cloudflare R2 bucket has public read and write access disabled. All operations require AWS SigV4 authorization headers.
- **RFC 3986 Canonical Encoding:** Cloudflare R2 presigned URLs use `encodeRfc3986Path()` to guarantee byte-for-byte SigV4 canonical URI compliance.
- **Durability Classification Notice:** While `PrismaDurableOrphanStore` is code-complete and verified in mocked unit tests, **actual live database persistence of `orphan_storage_objects` and live R2 blob cleanup remain unverified** until execution in Phase 8B.2.

---

## 8. STRIDE Threat Model & Mitigations

| Threat Category | Specific Attack Vector | Severity | Impact | CAUSECHAIN Mitigation Controls |
| :--- | :--- | :---: | :---: | :--- |
| **Spoofing** | Public MongoDB Exposure via `0.0.0.0/0` | **CRITICAL** | Database compromise / DoS | **CAUSECHAIN does not authorize 0.0.0.0/0.** Atlas is deferred until Static Egress IP or private network is provisioned. |
| **Spoofing** | JWT token forgery or tampering | **CRITICAL** | Unauthorized account takeover | Minimum 32-character high-entropy secret, HMAC-SHA256 signature verification, strict `iss` and `aud` validation. |
| **Spoofing** | Razorpay payment webhook spoofing | **HIGH** | Fraudulent subscription upgrades | Cryptographic signature validation via `razorpay.webhooks.verify()` using raw request buffer captured prior to JSON parsing. |
| **Tampering** | Evidence artifact modification | **CRITICAL** | Forensic audit invalidation | SHA-256 stream calculation, immutable storage paths, PostgreSQL hash cross-verification. |
| **Tampering** | SQL Injection via Prisma queries | **CRITICAL** | Database compromise | 100% parameterized queries via Prisma ORM; raw SQL strictly isolated to typed `$queryRaw`. |
| **Repudiation** | Denying approval of critical decision | **HIGH** | Loss of governance accountability | Immutable audit trail; decision revisions tracked in PostgreSQL with author ID and timestamp. |
| **Information Disclosure** | Stack traces or credentials in errors | **HIGH** | Architecture leakage | Production error handler intercepts all exceptions, sanitizes connection strings, returns generic codes. |
| **Information Disclosure** | Cross-project evidence access | **CRITICAL** | Multi-tenant data breach | Authoritative `req.project` context validation on every evidence request; anti-enumeration UUIDs. |
| **Denial of Service** | AST / Large PDF memory exhaustion | **HIGH** | Backend crash (OOM Kill) | 50 MB hard upload ceiling, streaming hash calculation, Express body limit caps (10 MB JSON). |
| **Denial of Service** | Socket.IO room connection flooding | **MEDIUM** | Real-time starvation | Socket-level rate limiter (60 events/minute per socket), 64 KB max message payload size. |
| **Elevation of Privilege** | Reviewer modifying decisions | **HIGH** | Unauthorized graph changes | Project-scoped RBAC middleware (`authorizeProject('ARCHITECT')`) enforced on all mutating routes. |
| **Elevation of Privilege** | Database superuser account compromise | **CRITICAL** | Complete host / DB takeover | Enforcement of `causechain_app` least-privilege role; automatic boot halt if superuser username is detected. |
