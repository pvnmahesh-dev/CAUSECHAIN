# CAUSECHAIN — Phase 8B.1 Staging Risk Register
## Comprehensive Architectural, Operational, Security & Financial Risk Analysis
### Phase 8B.1.2 Final Architecture Freeze Edition

**Project:** CAUSECHAIN — The AI Decision Archaeologist\
**Document Version:** 1.2.0 (Phase 8B.1.2 Final Architecture Freeze)\
**Status:** COMPLETE / FROZEN FOR FINAL USER REVIEW (STRICT READ-ONLY INFRASTRUCTURE — ZERO PROVISIONING)\
**Author:** Principal Production Readiness Auditor, Senior Application Security Auditor & Risk Reviewer\
**Date:** November 26, 2026\
**Git Baseline Commit:** `ab314ed745102158865c38642d83cec9c9e0c4ec` on branch `master`\

---

## 1. Executive Summary & Risk Governance

This Risk Register establishes the technical risk posture for deploying CAUSECHAIN into cloud staging.

### Absolute Security Policy Statement:
> [!CAUTION]
> **CAUSECHAIN does not authorize MongoDB Atlas access through `0.0.0.0/0`.**
> Any configuration permitting unrestricted internet access to the database tier is classified as an immediate **CRITICAL SECURITY BLOCKER**.

Risk Score is calculated as:
$$\text{Risk Score} = \text{Probability (1–5)} \times \text{Severity (1–5)}$$

- **Critical Risk (Score 16–25):** Mandatory pre-deployment blocker. Cannot proceed without explicit architectural mitigation and sign-off.
- **High Risk (Score 10–15):** Requires verified compensating controls prior to traffic onboarding.
- **Medium Risk (Score 5–9):** Acceptable for controlled staging with monitoring.
- **Low Risk (Score 1–4):** Operational observation only.

---

## 2. Master Staging Risk Matrix

| Risk ID | Category | Risk Description | Prob. (1-5) | Sev. (1-5) | Score | Pre-Mitigation Level | Compensating Controls / Architectural Mitigations | Post-Mitigation Level | Owner | Blocking Status |
| :---: | :--- | :--- | :---: | :---: | :---: | :---: | :--- | :---: | :--- | :---: |
| **R-01** | Security | **Unrestricted MongoDB Atlas Exposure via `0.0.0.0/0`** | 5 | 5 | **25** | **CRITICAL** | **REJECTED.** CAUSECHAIN does not authorize 0.0.0.0/0. Defer Atlas from cloud staging (Option C) or mandate Render Static Egress IP with `/32` allowlist (Option B). Native Windows MongoDB remains strictly local. | **LOW (Deferred) / LOW (Option B)** | Security Lead | **CRITICAL BLOCKER (Resolved by Deferral)** |
| **R-02** | Availability | **Render Compute Sleep, Restarts & Connection Drops** | 5 | 4 | **20** | **CRITICAL** | Free tier: 15m idle sleep and 750hr limits accepted for ad-hoc tests. Starter tier: avoids idle sleep, but platform restarts and network drops still occur. Client reconnect and outbox recovery are mandatory. | **HIGH (Free) / LOW (Starter)** | DevOps Lead | **OPERATIONAL CONSTRAINT** |
| **R-03** | Performance | **Vercel Hobby Proxy 15s Timeout on AI Deliberation** | 5 | 4 | **20** | **CRITICAL** | Source inspection confirms client uses `fetch` with `method: 'POST'` and Bearer auth. Stream directly from client to Render origin (`NEXT_PUBLIC_SOCKET_URL`) with CORS allowlist to bypass Vercel 15s limit. | **LOW** | Frontend Lead | **RESOLVED** |
| **R-04** | Integrity | **Unverified Live Durability for PostgreSQL & Cloudflare R2** | 4 | 4 | **16** | **CRITICAL** | Disclose that mocked unit tests do not equal live verification. Migration execution and live R2 blob reconciliation are gated behind Stage 6 and Stage 12 of the Phase 8B.2 runbook. | **MEDIUM** | Database Architect | **GATED IN PHASE 8B.2** |
| **R-05** | Consistency | **Horizontal Multi-Instance Outbox / Socket Split-Brain** | 4 | 4 | **16** | **CRITICAL** | **Strict Architectural Guarantee:** Staging backend compute is hard-pinned to exactly **1 single instance** on Render. Scaling to >1 instance requires Redis adapter. Single instance does NOT provide high availability. | **LOW** | System Architect | **RESOLVED** |
| **R-06** | Reliability | **Render Free 512 MB RAM Exhaustion (OOM Kill)** | 3 | 4 | **12** | **HIGH** | Set Node.js `--max-old-space-size=400`, stream file hashes without buffering, enforce 10MB JSON body limit and 50MB upload limit. | **LOW** | Backend Lead | **RESOLVED** |
| **R-07** | Latency | **Neon Serverless PostgreSQL Cold-Start Latency** | 4 | 2 | **8** | **MEDIUM** | Configure Prisma Client connection timeout to 10s. Keep compute warm during active staging evaluation windows. | **LOW** | Database Architect | **ACCEPTABLE** |
| **R-08** | Authentication| **Third-Party Cookie Deprecation in Modern Browsers** | 5 | 4 | **20** | **CRITICAL** | Implemented Next.js Same-Origin Rewrite Proxy (`/api/:path*`). Cookies are issued and read strictly on the frontend domain (`SameSite=Strict`), eliminating third-party cookies. | **LOW** | Security Lead | **RESOLVED** |
| **R-09** | Security | **Razorpay Payment Webhook Forgery** | 3 | 4 | **12** | **HIGH** | Capture raw unparsed HTTP body (`req.rawBody`) before Express JSON middleware; verify HMAC-SHA256 signature against `RAZORPAY_WEBHOOK_SECRET` fail-closed. | **LOW** | Payment Engineer | **RESOLVED** |
| **R-10** | Consistency | **Stale Lease Recovery Split-Brain on Worker Clock Drift**| 2 | 4 | **8** | **MEDIUM** | Implemented monotonic fencing tokens and database row locking (`FOR UPDATE SKIP LOCKED`) in `PrismaDurableOrphanStore`; reject updates with stale tokens. | **LOW** | Backend Architect | **RESOLVED** |
| **R-11** | Cost | **Surprise Cloud Billing via Uncapped API Operations** | 3 | 3 | **9** | **MEDIUM** | Configure hard budget caps ($0.00 on Vercel, $1.00 alarm on Cloudflare, 1,000 req/day quota on Google AI Studio). | **LOW** | FinOps Lead | **RESOLVED** |
| **R-12** | Compliance | **Database Superuser Credential Leakage** | 2 | 5 | **10** | **HIGH** | Strict role separation: `causechain_app` has zero DDL privileges. Application fails fast on boot if default superuser (`postgres`/`root`) is configured without break-glass flag. | **LOW** | Security Lead | **RESOLVED** |

---

## 3. Deep Technical Risk Analysis & Mitigations

### 3.1 R-01: Unrestricted MongoDB Atlas Exposure via `0.0.0.0/0` (REJECTED)
- **Vulnerability:** Exposing MongoDB Atlas to `0.0.0.0/0` permits direct TCP connection attempts from any public internet IP to port 27017.
- **Why Authentication & TLS Are Insufficient:**
  1. *Connection Pool Satiation:* Atlas M0 enforces a hard cap of 500 connections. Public port exposure allows arbitrary traffic to exhaust connection sockets, denying service to backend compute.
  2. *Lack of Network Perimeter Defense:* Authentication and TLS operate at the application layer; they do not restrict unauthorized network-level TCP handshakes.
- **Enforced Resolution:** **`0.0.0.0/0` is strictly forbidden.**
  - In Option C: MongoDB Atlas cloud connection is **DEFERRED**. The native Windows MongoDB service at `127.0.0.1:27017` is reserved strictly for local development and is never connected from remote staging. No Docker MongoDB is introduced.
  - In Option B: MongoDB Atlas access is permitted **strictly via Render Static Outbound IP** with an exact `/32` allowlist.

### 3.2 R-02: Render Compute Availability, Sleep & Restart Realities
- **Render Free Reality:** Spins down after 15 minutes of inactivity. Cold start takes 50 to 90 seconds. WebSockets drop on sleep. In-memory timers halt. The 750-hour monthly quota is exhausted if run continuously while any other free service exists.
- **Render Starter Reality (Option B):** Paid always-on compute avoids free-tier inactivity suspension. It does not guarantee uninterrupted WebSocket connections, zero restarts, or high availability. Reconnection, synchronization, and recovery mechanisms remain mandatory. Single-instance compute does NOT provide high availability.
- **Mandatory Mitigations:**
  - Client-side reconnect and replay (`reconnect`, `events:sync`).
  - Transactional outbox recovery in PostgreSQL.
  - Server liveness and readiness health probes.

### 3.3 R-03: Vercel Hobby 15s Proxy Timeout on AI Council Deliberation
- **Vulnerability:** Multi-agent AI Council debate (Chronos, Veritas, Sentron, Athena) runs for 25 to 45 seconds. Vercel Hobby serverless functions have a hard 15-second execution ceiling.
- **Empirical Source Finding:** Source code inspection confirms that the client (`frontend/src/services/api.ts`) uses `fetch` with `POST /api/projects/:projectId/decisions/:decisionId/ai-council/deliberate?stream=true` and `Authorization: Bearer <token>`.
- **Compensating Control:**
  - Configure the client to stream directly from the Render origin (`NEXT_PUBLIC_SOCKET_URL` $\rightarrow$ `https://<service-name>.onrender.com`), bypassing Vercel's 15s serverless execution limit.
  - Express CORS and `csrfGuard` explicitly allow the Vercel frontend origin, ensuring valid cross-origin POST streaming.

### 3.4 R-04: Unverified Live Durability for PostgreSQL & Cloudflare R2
- **Reality Check:**
  - Category B concurrency unit tests executed against an in-memory double (`MockPrismaClientForOrphanStore`).
  - Migration `20261124150000_add_durable_orphan_storage_objects` has **NOT been executed** on any live PostgreSQL database.
  - Live upload, download, and deletion against Cloudflare R2 servers have **NOT been executed**.
- **Compensating Control:** Classified as **Code Implemented, Live Cloud Unverified**. Live validation is gated behind Stage 6 and Stage 12 of the Phase 8B.2 deployment runbook.

---

## 4. Go / No-Go Blocking Conditions for Phase 8B.2

Before authorizing staging implementation in **Phase 8B.2**, the following blocking conditions must be satisfied:

1. **MongoDB Atlas Policy Acceptance:** Confirmation that `0.0.0.0/0` is strictly rejected, and either:
   - Atlas is deferred from cloud staging (Option C).
   - Render Static Outbound IP is funded and verified to restrict Atlas to a `/32` allowlist (Option B).
2. **Render Reliability Acceptance:** User selection between:
   - Option A/C: Accepting Render Free cold starts (50–90s) and 15m idle spin-downs for ad-hoc testing.
   - Option B: Funding Render Starter ($7.00/mo provisional historical reference) for paid always-on compute avoiding free-tier inactivity suspension (acknowledging platform restarts, deployments, and network drops still occur; does not guarantee uninterrupted connections, zero restarts, or high availability; reconnection, synchronization, and recovery mechanisms remain mandatory).
3. **Database Migration User Creation Sign-off:** Confirmation that two separate PostgreSQL credentials (`causechain_app` and `causechain_migration`) will be provisioned in Neon to preserve least-privilege runtime security.
