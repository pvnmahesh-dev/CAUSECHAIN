# CAUSECHAIN — Product Requirements Document (PRD)

**Document Version:** 1.0  
**Last Verified Against Codebase:** 2026-12-02 (`ui/arcade-redesign` @ `62cb4b4`)  
**Companion Documents:** [HLD.md](./HLD.md) (High-Level Design) · [LLD.md](./LLD.md) (Low-Level Design)

---

## 1. Product Vision

**CAUSECHAIN** (*"The AI Decision Archaeologist"*) transforms scattered engineering decisions into a living, auditable causal graph backed by empirical evidence, historical revision lineage, counterfactual scenario modeling, and multi-agent AI deliberation. Instead of letting Architectural Decision Records (ADRs) decay into static markdown files, CAUSECHAIN ensures every consequential technical choice remains traceable to the evidence, assumptions, and downstream risks that shaped it.

---

## 2. Problem Statement

Modern software organizations continuously make high-impact architectural, infrastructure, security, data, and AI decisions—yet lose the *reasoning*, *empirical proof*, and *dependency context* behind those choices within months. When personnel change, incidents strike, or systems scale, teams struggle to answer:
- *"Why was this architecture chosen, and what alternatives were rejected?"*
- *"Which benchmarks, security audits, or production metrics still support or invalidate our assumptions?"*
- *"If we reverse or modify this decision today, what downstream systems and dependent decisions fall inside the blast radius?"*

---

## 3. Why the Problem Matters

Without decision archaeological traceability:
1. **Recurring Architectural Regressions:** Teams inadvertently re-propose previously rejected designs or violate hidden assumptions under different names.
2. **Opaque Incident Blast Radius:** Causal chains (`DEPENDS_ON`, `LEADS_TO`, `CONTRADICTS`) remain undocumented, increasing outage recovery time and migration failures.
3. **Unverified Rationales & Compliance Gaps:** Claims inside RFCs lack immutable links to cryptographic SHA-256 evidence artifacts, leaving security and compliance audits reliant on tribal memory.

---

## 4. Product Objectives

1. Provide structured project workspaces isolating ADRs, causal dependencies, evidence artifacts, and vector precedents by strict project boundaries.
2. Track rich decision records with explicit reasoning, assumptions, rejected alternatives, expected vs. actual outcomes, priority, and risk scoring.
3. Enforce empirical grounding by attaching SHA-256-verified evidence artifacts directly to decisions.
4. Surface automated multi-perspective critique via an AI Decision Council (`Chronos`, `Veritas`, `Sentron`, `Athena`) grounded in workspace history and semantic RAG retrieval.
5. Enable impact exploration through interactive causal graph lineage, revision diffing (Time Machine), and counterfactual branching (What-If Lab).

---

## 5. Target Users & Personas

| Persona | Workspace Role Mapping | Primary Goals | Core Workflows |
| :--- | :--- | :--- | :--- |
| **Principal / Staff Architect** | `Owner` / `Supervisor` (`ARCHITECT`) | Maintain system coherence, prevent architectural drift, evaluate major trade-offs | Create workspaces, govern decision lifecycles, inspect blast radius, run AI Council reviews |
| **Engineering Lead / Tech Lead** | `Dispatcher` | Author ADRs, run AI critiques before rollouts, explore What-If branches | Draft/revise decisions, trigger AI Council streaming sessions, model scenarios |
| **Security / SRE / Peer Reviewer** | `Responder` | Verify empirical evidence, challenge risky assumptions, upload audit proof | Upload/link benchmarks & security audits, verify checksums, review evidence status |
| **PM / Auditor / Stakeholder** | `Reporter` (`VIEWER`) | Inspect rationale, review audit trails, understand historical context | Read decisions, browse Time Machine snapshots, review consolidated AI dossiers |
| **Platform Operator** | Global `ADMIN` | Safeguard disaster recovery, monitor cross-DB integrity & system health | Trigger HMAC-verified backups, run read-only/repair cross-DB reconciliation |

---

## 6. User Pain Points

- **Context Rot:** Decision rationale is scattered across PR comments, Slack threads, expired docs, and departed engineers' heads.
- **Rubber-Stamped AI Summaries:** Single-prompt LLM reviews hallucinate citations or ignore organizational precedent and security constraints.
- **Brittle Evidence Links:** Uploaded PDFs/reports disappear or get overwritten without reference counting or checksum verification.
- **Blind Blast Radius:** Editing or deprecating a foundational database, auth, or storage choice breaks downstream services whose causal link was never mapped.

---

## 7. Core Value Proposition

CAUSECHAIN unifies **ADR Governance + Causal Graph Traversal + Tamper-Evident Evidence Vault + Multi-Agent AI Council** inside a single workspace where:
- Every uploaded artifact is deduplicated and SHA-256 tracked against PostgreSQL reference counts.
- Every AI deliberation triangulates historical context (`Chronos`), empirical validation (`Veritas`), contradiction/risk (`Sentron`), and strategic options (`Athena`) with SHA-256 report integrity hashes.
- Every structural relationship allows instant upstream lineage and downstream blast-radius inspection.

---

## 8. Functional Requirements & Verification Status Summary

Every major product capability is categorized strictly by its verified codebase status as of **2026-12-02**:
- **Implemented:** Full backend persistence/API **and** working live UI wiring (or backend-complete infrastructure/API where frontend UI is N/A).
- **Partially Implemented:** Backend API/persistence exists OR frontend UI exists, with missing UI mutation wiring, hardcoded/mock UI panels, disabled adapters, or unmounted UI components.
- **Planned:** Schema models, capability constants, or test-router prototypes exist without production endpoints or interactive UI workflows.
- **Deprecated:** Superseded UI styling/components retained only in legacy files (`Sidebar`, `TopNavbar`, old `README.md` dark-navy theme, non-prod test routes in production).

---

## 9. Feature Descriptions & User Workflows

| ID | Feature Area | User Workflow & Expected Behavior | Codebase Status | Verified Implementation Reality |
| :--- | :--- | :--- | :--- | :--- |
| **F1** | **Email/Password Auth & Session Rotation** | Register (12–128 char NFC), log in, refresh silently across tabs, log out single/all sessions | **Implemented** | Full backend Argon2id + HS256 JWT + PostgreSQL CAS `refresh_tokens` (`auth.routes.ts`) wired to `/login`, `/register`, `AuthProvider`, `TokenRefreshCoordinator`. |
| **F2** | **Google OAuth 2.0 Login & Linking** | Sign in with Google PKCE S256; link/unlink Google identity in `/settings` within 300s reauth window | **Implemented** | Backend `GoogleOAuthService` (`OAuthTransaction`, `FederatedIdentity`) + `/auth/callback` + live `/settings` `identities` tab. |
| **F3** | **Workspaces & Ownership Transfer** | View accessible workspaces (`/projects`), switch workspace context, create workspaces, transfer ownership | **Implemented** *(except member/settings UI)* | Live `GET/POST /api/projects` + `POST .../transfer-ownership` wired to `/projects`, `CreateProjectModal`, and `ForensicCommandRibbon`. |
| **F4** | **ADR Docket (`/decisions`)** | Browse, filter, create, edit drafts, attach assumptions/alternatives, inspect dossier, transition approval status | **Partially Implemented** | Backend read/create/draft-update/delete APIs exist (`decision.routes.ts`), **but** UI reads live only on mount, `CreateDecisionModal` creates local-only state (never calls `createDecision()`), status buttons mutate local state only, and approval/reviewer HTTP routes are not yet exposed. |
| **F5** | **Causal Graph Explorer (`/graph`)** | Visualize nodes/edges, filter node types, compute upstream lineage & downstream blast radius, add/delete edges | **Partially Implemented** | Backend `relationship.routes.ts` implements deadlock-free edge CRUD + recursive CTE `blast-radius`/`lineage`. UI loads `fetchProjectGraph` (with `DEMO_GRAPH_DATA` fallback + `DemoDataBanner`), computes BFS client-side, and does not wire edge creation/deletion UI or server CTE endpoints. |
| **F6** | **Evidence Vault (`/evidence`)** | Upload artifacts (<=50 MiB PDF/PNG/JPEG/JSON), SHA-256 deduplicate, link to ADRs, download, two-phase delete | **Partially Implemented** | Backend `evidence.routes.ts`, `EvidenceIngestionService`, `EvidenceDeletionService`, and `Local`/`R2` storage are production-hardened. UI lists live evidence when authenticated, **but** `EvidenceUploadZone` uses a simulated `setInterval` instead of `uploadEvidenceArtifact()`, and `EvidenceDetailModal` renders placeholder SHA-256 text. |
| **F7** | **AI Decision Council (`/ai-council`)** | Run 4-agent Gemini streaming deliberation with RAG context & review persistent dossiers | **Partially Implemented** | Backend SSE orchestrator (`Chronos`, `Veritas`, `Sentron`, `Athena`), `pgvector` RAG, & MongoDB `ai_agent_runs` are live; `/ai-council` streams real SSE updates when authenticated. However, UI omits custom prompt forwarding, `AgentCard` displays static metadata, and `FunctionCallingRunner` tools are not wired into `CouncilOrchestrator`. |
| **F8** | **Decision Time Machine (`/time-machine`)** | Browse versioned ADR snapshots and diff fields & reasoning changes over time | **Partially Implemented** | Backend stores JSONB `DecisionRevision` snapshots and exposes `/revisions`, `/revisions/compare`, `/revisions/:version`. UI masthead hardcodes `DEC-104`, fetches revision headers (`changes: []`), never invokes `/compare`, and falls back to `DEMO_REVISIONS`. |
| **F9** | **What-If Lab (`/what-if`)** | Create and compare counterfactual decision branches (impact score, cost change, risk assessment) | **Partially Implemented** | Backend supports full scenario CRUD (`scenario.routes.ts`); `/what-if` reads & creates scenarios via API (with demo fallback), while UI masthead hardcodes `Root DEC-104` and delete/edit UI flows remain unexposed. |
| **F10** | **Executive Dashboard (`/dashboard`)** | Real-time workspace KPIs, recent ADRs, velocity timeline, risk overview, and council activity | **Partially Implemented** *(UI is Mock-Only)* | `/dashboard` imports 100% static `DEMO_*` fixtures from `mockData.ts`; date range and project filters do not trigger API requests, and inline `CreateDecisionModal` mutates only local state. |
| **F11** | **Analytics & Global Search (`/analytics`, `Ctrl+K`)** | Inspect decision/evidence telemetry charts, causal impact rankings, and workspace search | **Partially Implemented** | Backend `analytics.routes.ts` computes live PG/Mongo aggregations, causal impact, & search. UI wires `GlobalSearchModal` (mixed with static workspace search) and 4 top KPI cards on `/analytics`, while all 5 Recharts charts, `"Review turnaround"`, and CSV/PDF export are static/simulated. |
| **F12** | **Subscriptions & Razorpay Billing (`/settings` → Billing)** | Browse Free/Pro/Team plans, create orders, verify Razorpay checkout or mock dev payment, webhooks | **Implemented** | Backend `billing.routes.ts` + `PaymentService` + idempotent webhooks wired cleanly to `/settings` billing tab. |
| **F13** | **Real-Time Collaboration & Presence** | See active teammates, live event stream, and missed-event sync across tabs/users | **Partially Implemented** | Backend Socket.IO server (`realtime.service.ts`), advisory-locked `realtime_events` outbox, and `SocketContext.tsx` work, **but** active `AppLayout`/`ForensicCommandRibbon` leaves `TopNavbar`, `CollaboratorPresencePile`, `ConnectionStatusBadge`, and `LiveActivityFeed` unmounted, so no active route joins project rooms. |
| **F14** | **Admin Backups, DR & Cross-DB Audit** | Trigger signed PG+Mongo+Evidence backups, verify HMAC manifests, restore, audit/repair drift | **Implemented (Backend API)** | Full `backup.routes.ts` + CLI/services restricted to global `ADMIN`; no dedicated frontend Admin DR console exists. |
| **F15** | **Durable R2 Orphan Recovery Worker** | Automatically detect, lease (`FOR UPDATE SKIP LOCKED`), verify SHA-256, and purge orphan R2 objects | **Partially Implemented** | `OrphanStorageObject` schema, `PrismaDurableOrphanStore`, and `DurableOrphanRecoveryService` are implemented and verified in tests, **but** are not yet wired into `EvidenceIngestionService` or the 5-minute `evidenceReconciliation.job.ts` sweep. |
| **F16** | **Decision Review Workflow & Member Mgmt APIs** | Assign reviewers, submit reviews, approve ADRs, add/remove workspace members, read audit logs | **Planned** | Prisma schema (`DecisionReviewer`, `DecisionStatus`), repository methods (`removeMemberSafe`, `updateMemberRoleSafe`, `updateStatus`), and 14 RBAC capabilities exist; member/settings endpoints exist only in non-prod `rbacTest.routes.ts` (`NODE_ENV !== 'production'`). |

---

## 10. AI Council Capabilities

- **Multi-Agent Chamber:** Executes `Chronos` (Decision Historian) and `Veritas` (Evidence Analyst) concurrently, then passes cumulative findings to `Sentron` (Contradiction & Risk Analyst) and `Athena` (Strategic Reasoning Agent).
- **Grounded Precedent Search (RAG):** Embeds active ADR summaries and MongoDB evidence into `768`-dimension Gemini vectors (`gemini-embedding-001`) indexed by `pgvector` HNSW cosine similarity strictly within the active `project_id`.
- **Resilience & Auditability:** Survives partial agent failures via normalized consensus weights (`Veritas 30%`, `Sentron 30% risk-inverted`, `Athena 25%`, `Chronos 15%`), guards prompts against injection using randomized 12-hex-char nonce delimiters (`PromptSanitizer`), streams progress via SSE (`council_init` → `council_complete`), and stores immutable dossiers with SHA-256 integrity hashes and USD token cost estimates in MongoDB `ai_agent_runs`.
- **Pending Enhancements:** Autonomous mid-deliberation tool execution (`FunctionCallingRunner` + 7 registered `CouncilToolRegistry` tools) is implemented and unit-tested (`verifyAiCouncil.ts`) but not yet wired into `CouncilOrchestrator`, and frontend prompt overrides (`analysisPrompt`) are not yet transmitted by `deliberateAICouncilStream()`.

---

## 11. Evidence Management Capabilities

- **Accepted Artifacts & Limits:** Up to `50 MiB` per file (`PDF`, `PNG`, `JPEG`, `JSON`, `TXT`, `MD`, `CSV`) verified by both MIME allowlist and magic-byte inspection (`%PDF-`, image headers, JSON braces; rejecting `MZ`/`ELF`/`Mach-O` binaries).
- **Cryptographic Deduplication & Integrity:** Streaming SHA-256 digest prevents duplicate storage across decisions; PostgreSQL `decision_evidence_refs` maintains authoritative reference counts.
- **Pluggable Durability:** Supports local filesystem (`STORAGE_PROVIDER=local` protected by OS-kernel Named Pipe / Unix Socket locks and `realpathSync` symlink checks) or Cloudflare R2 (`STORAGE_PROVIDER=r2` with AWS SigV4 SHA-256 verification).
- **Safe Deletion & Recovery:** Unlinking checks remaining PostgreSQL reference counts before quarantining unreferenced blobs (24h cooling window before purge); 5-minute background reconciliation heals crashed uploads (`staged` → `active` or safe rollback). *(Wiring `EvidenceUploadZone` to `POST .../evidence/upload` and integrating `DurableOrphanRecoveryService` into background sweeps remain open.)*

---

## 12. Decision Intelligence & Causal Analysis Capabilities

- **Rich ADR Structure:** Captures `code` (`DEC-xxx`), `title`, `category` (`ARCHITECTURE | INFRASTRUCTURE | SECURITY | DATA | AI_ML | COMPLIANCE`), `priority` (`CRITICAL | HIGH | MEDIUM | LOW`), `riskScore` (`0–100`), `reasoning`, `expectedOutcome`, `actualOutcome`, `assumptions`, `alternatives`, and `scenarios`.
- **Directed Causal Graph:** Supports 5 typed weighted edges (`SUPPORTS`, `CONTRADICTS`, `DEPENDS_ON`, `LEADS_TO`, `ALTERNATIVE_TO`) with backend deadlock-free cycle prevention on `DEPENDS_ON`/`LEADS_TO` and SQL recursive CTE traversal (`blast-radius` / `lineage` up to 20 hops).
- **Temporal & Counterfactual Exploration:** Immutable `DecisionRevision` JSONB snapshots capture every draft edit for Time Machine comparison; `Scenario` entities capture divergence points, impact scores, and cost deltas in the What-If Lab.

---

## 13. Project Management & Collaboration Capabilities

- **Bounded Workspaces (`projects`, `project_members`):** Authenticated users can list accessible workspaces, create new workspaces (`Owner` automatically added as `'Supervisor'`), and transfer ownership safely to an existing member (`FOR UPDATE`).
- **Billing Tiers (`billing.routes.ts`):** Supports `FREE`, `PRO` (₹2,499), and `TEAM` (₹7,999) subscriptions via Razorpay checkout, server-enforced pricing, idempotent webhooks, and auto-renewal cancellation.
- **Collaboration Presence (Backend Ready / Frontend Unwired):** Socket.IO authenticates per user, scopes rooms by project membership, publishes advisory-locked `realtime_events`, and supports `sinceSeq` catch-up sync—awaiting frontend component mounting inside `ForensicCommandRibbon` / `AppLayout`.

---

## 14. Analytics & Reporting

- **Backend Quantitative Engine (`analytics.routes.ts`):** Aggregates decision status/category/priority breakdowns, risk distributions, MongoDB evidence verification counts (gracefully marking `deferred` in Option C staging), top-10 foundational & high-blast-radius decisions (`/causal-impact`), and cross-entity search (`/search`).
- **Frontend Reporting Status:** Currently renders only top-level KPI totals from live analytics; chart series (`Recharts`) and CSV/PDF export actions in `/analytics` remain backed by `DEMO_ANALYTICS` fixtures and local UI notices.

---

## 15. User Roles & Permissions

- **Global User Roles (`UserRole`):** `ADMIN` (full cross-project + `/api/admin/*` DR access), `ARCHITECT` (default registrant role), `REVIEWER`, `VIEWER`.
- **Workspace Roles (`ProjectRole` → `14` `ProjectCapability` keys):**
  - **Owner** (`14/14`): Full workspace governance including `PROJECT_TRANSFER` and `PROJECT_ARCHIVE`.
  - **Supervisor** (`12/14`): Settings, member governance, ADR creation/editing/approval/deletion, AI Council triggering, evidence upload/linking, read/audit.
  - **Dispatcher** (`10/14`): ADR creation/editing/review/approval, AI Council triggering, evidence upload/linking, read/audit.
  - **Responder** (`5/14`): Review submission (`DECISION_SUBMIT_REVIEW`), evidence upload/linking, read/audit.
  - **Reporter** (`2/14`): Read-only workspace and audit log access (`PROJECT_READ`, `AUDIT_LOG_READ`).

---

## 16. Non-Functional Requirements

### 16.1 Security & Privacy Requirements
- Zero credentials or project authorization roles inside JWTs; JWTs stored strictly in browser memory (no `localStorage`/`sessionStorage`).
- Refresh cookies configured `HttpOnly`, `SameSite=Strict`, `Path=/api/auth`, `Secure` in production, backed by atomic CAS replay detection revoking whole token families.
- Mandatory CSRF Origin/Referer validation (`csrfGuard`) on core auth/domain/evidence/AI/admin mutations *(remediation tracked for `project` & authenticated `billing` POST routes)*.
- Redacted logging (`logger.ts`) masking credentials/URIs and strict TLS (`sslmode=verify-full` for migrations, `rejectUnauthorized: true` in production/staging pools).

### 16.2 Performance & Reliability Requirements
- Express JSON cap (`10 MiB`), evidence upload cap (`50 MiB`), PostgreSQL connection pool cap (`DB_POOL_MAX=10`), recursive graph depth ceiling (`20`), and Gemini API per-attempt timeout (`30s` with `3` exponential-backoff retries).
- Graceful HTTP + Socket.IO shutdown within `10s` drain timeout; fail-closed readiness probes (`/health/ready`) verifying PostgreSQL and MongoDB (unless `option_c_deferred_mongo` active).
- Cross-DB atomicity: PostgreSQL commits act as the Point of No Return; forward reconciliation sweeps heal post-commit storage/Mongo promotion failures cleanly.

### 16.3 Accessibility & Usability Requirements
- **Keyboard & Focus:** `:focus-visible` `2px solid var(--color-focus)` outlines across interactive buttons, links, inputs, and modal triggers (`GlobalSearchModal` `Ctrl/Cmd+K`).
- **Motion Sensitivity (`prefers-reduced-motion`):** Enforced both in CSS (`base.css` zeroes durations and hover translations) and JS (`usePrefersReducedMotion`, `useAnimatedDisclosure`, Recharts `isAnimationActive`).
- **Hallmark Arcade Contrast & Readability:** High-contrast aubergine/ink palette (`Bungee` / `Chivo` / `Silkscreen`), tabular numeric alignment (`.arcade-figure`), and `overflow-x: clip` layout integrity.

---

## 17. Acceptance Criteria

A release candidate meets CAUSECHAIN Phase Readiness when:
1. All backend verification suites (`npm run typecheck`, `test:db`, `test:pgvector-contract`, `test:vector-validation`, `test:ai-council`, `test:evidence`, `test:lifecycle`, `test:evidence-concurrency`, `test:security`, `test:staging-readiness`) pass with zero failures against `causechain_test`.
2. All production frontend gates (`npm run lint`, `npx tsc --noEmit`, `npm run build`, `test:auth`, `test:api-url`) pass without ESLint or TypeScript errors.
3. Prisma `migrate status` reports zero pending migrations (`Database schema is up to date!`) under strict `DIRECT_URL` (`sslmode=verify-full` in staging/prod).
4. Live vs demo data boundaries are explicitly surfaced cleanly (zero silent mock leakage in production authentication or AI Council endpoints).

---

## 18. MVP Scope vs. Current Implementation Status

| Scope Bucket | Included Capabilities | Current Readiness |
| :--- | :--- | :--- |
| **Core Security & Multi-Tenant Backend** | Auth, CAS refresh, Google OAuth PKCE, 4x14 RBAC, CSRF/Rate Limit, Razorpay Billing, Signed DR Backups | **Implemented & Verified** |
| **Relational + Vector + Document Engine** | 24-model Prisma PG schema, `pgvector` `vector(768)` HNSW search, 6 Mongoose collections, Outbox | **Implemented & Test-Verified** (`causechain_dev` awaiting Phase B migration sync) |
| **AI Decision Council Engine** | 4-agent Gemini SSE streaming, `PromptSanitizer`, consensus hashing, live SSE integration in `/ai-council` | **Live Core Ready** (`FunctionCallingRunner` tools & custom UI prompt forwarding pending) |
| **End-to-End Frontend Data Integration** | Connecting `/dashboard`, `CreateDecisionModal`, `EvidenceUploadZone`, `/analytics` charts, `/time-machine` diff, & realtime presence UI | **Partially Implemented** (UI routes currently rely heavily on `mockData.ts` fallbacks) |
| **Governance Lifecycle & Prod Scaling** | Review/Approval API endpoints, Project member CRUD routes, `@socket.io/redis-adapter`, durable orphan cron wiring | **Planned / Next Milestone** |

---

## 19. Future Roadmap

### Priority 1 — Complete Frontend Live Wiring (Close Demo Fallbacks)
1. Connect `CreateDecisionModal` (`POST /decisions`), status transition buttons, and `DecisionDetailDrawer` Evidence/History tabs to live APIs.
2. Wire `EvidenceUploadZone` directly to `uploadEvidenceArtifact()` (`POST .../evidence/upload`) and surface real `checksumSha256` & ingestion status in `EvidenceDetailModal`.
3. Replace static `DEMO_*` data across `/dashboard` and the 5 `/analytics` Recharts components with live `fetchProjectAnalytics()`, `fetchCausalImpact()`, and `fetchDecisionsByProject()` data; wire `/time-machine` to `compareRevisions()` and remove hardcoded `DEC-104` / `"Alex Rivera"` fallbacks.
4. Mount `ConnectionStatusBadge`, `CollaboratorPresencePile`, and `LiveActivityFeed` inside `ForensicCommandRibbon` / `AppLayout` so `SocketProvider` joins the active project room; deduplicate `Docket`/`Decisions` nav links on `/`.

### Priority 2 — Backend Governance & Security Consistency
1. Promote member management (`removeMemberSafe`, `updateMemberRoleSafe`), project settings, and review/approval transitions (`DECISION_ASSIGN_REVIEWER`, `DECISION_SUBMIT_REVIEW`, `DECISION_APPROVE`) from repositories / `rbacTest.routes.ts` into production `project.routes.ts` and `decision.routes.ts`.
2. Enforce `csrfGuard` consistently on `project.routes.ts` and authenticated `billing.routes.ts` mutations (`/order`, `/verify`, `/cancel`).
3. Wire `DurableOrphanRecoveryService.runReconciliationSweep()` and `R2FileStorageService.recordOrphanObject()` into `evidenceReconciliation.job.ts` and failure paths, and replace RAM-buffered R2 staging with streaming multipart upload.

### Priority 3 — AI Tooling & Horizontal Cluster Scale
1. Wire `FunctionCallingRunner` and `CouncilToolRegistry` into `CouncilOrchestrator` agents (and forward `analysisPrompt` from UI) so agents autonomously inspect dependencies and vector precedents mid-turn.
2. Add `@socket.io/redis-adapter` and Redis-backed distributed rate limiting for multi-replica horizontal scaling.
3. Clean up unused `framer-motion` dependency (or adopt deliberately) and update `README.md` / `docs/API_DESIGN.md` to reflect Hallmark Arcade UI and project-scoped routes.

---

## 20. Known Limitations & Out-of-Scope Functionality

### Known Implementation Limitations
- **Database Migration Sync Pending on Dev:** Phase A reconciled `causechain_test` to all 6 Prisma migrations; `causechain_dev` remains pending explicit Phase B authorization (`20261124110000`, `20261124120000`, `20261124150000`).
- **Single-Node Realtime & Rate Limits:** Socket.IO room broadcasts, `PresenceService`, and `SlidingWindowRateLimiter` are process-local in memory (`REDIS_ENABLED=false` affects cache only).
- **MongoDB Deferral in Option C Staging:** Evidence vault, AI run history list/details, backups, and cross-DB reconciliation intentionally return `503 FEATURE_DEFERRED_STAGING` when `STAGING_PROFILE=option_c_deferred_mongo`.
- **Route Access Openness in UI:** Unauthenticated visitors are not redirected to `/login` at Next.js edge middleware level; pages fall back to `mockData.ts` instead.

### Explicitly Out of Scope (Current Architecture)
- Native mobile applications (iOS/Android) or offline client-side databases.
- Multi-currency international payment gateways beyond Razorpay (`INR`) or self-serve enterprise SAML/SCIM beyond Google OAuth 2.0.
- Automated external CI/CD webhook ingestion from GitHub/Slack/Jira into `forensic_events` (schema `source_system` enum exists; external webhook receivers are not implemented).
