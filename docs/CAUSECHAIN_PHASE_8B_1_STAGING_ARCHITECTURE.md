# CAUSECHAIN — Phase 8B.1 Staging Architecture Blueprint
## Comprehensive Cloud Topology, Provider Evaluation & Lifecycle Flow Specification
### Phase 8B.1.2 Final Architecture Freeze Edition

**Project:** CAUSECHAIN — The AI Decision Archaeologist\
**Tagline:** *"Every decision has a reason. Every reason has evidence. Every consequence has a history."*\
**Document Version:** 1.2.0 (Phase 8B.1.2 Final Architecture Freeze)\
**Status:** COMPLETE / FROZEN FOR FINAL USER REVIEW (STRICT READ-ONLY INFRASTRUCTURE — ZERO PROVISIONING)\
**Author:** Principal Cloud Architect, Senior DevOps Engineer & Application Security Auditor\
**Date:** November 26, 2026\
**Git Baseline Commit:** `ab314ed745102158865c38642d83cec9c9e0c4ec` on branch `master`\

---

## 1. Executive Summary & Architecture Objectives

CAUSECHAIN is an enterprise-grade decision intelligence and architectural archaeology platform designed to reconstruct, preserve, audit, and evaluate the rationale behind complex technical, organizational, and strategic choices.

The objective of **Phase 8B.1.2** is to establish the final, frozen, implementation-ready staging blueprint, ensuring complete technical defensibility, security rigor, and cost transparency:
1. **Mandatory MongoDB Atlas Network Security Policy:**
   > **"CAUSECHAIN does not authorize MongoDB Atlas access through `0.0.0.0/0`."**
   Under no circumstances may application authentication or wire encryption be treated as a substitute for network perimeter access control. Network-level filtering is an essential defense-in-depth boundary. If an authorized, restricted network path (such as a verified static egress IP) is not available, MongoDB Atlas cloud staging **is deferred**.
2. **Strict Separation of Local Development and Remote Staging:**
   - Existing native Windows MongoDB service at `127.0.0.1:27017` remains strictly reserved for local development on the host workstation. It is **never** exposed to, nor connected from, a remote staging backend.
   - Isolated unit and integration tests utilize in-memory/mock document doubles where appropriate.
   - **No MongoDB Docker container is introduced, provisioned, or modified.** The native Windows service remains untouched.
3. **Accurate Render Compute Reliability Posture:**
   - Paid always-on compute avoids free-tier inactivity suspension. It does not guarantee uninterrupted WebSocket connections, zero restarts, or high availability. Reconnection, synchronization, and recovery mechanisms remain mandatory.
   - Client-side reconnect and replay (`reconnect`, `events:sync`), transactional outbox recovery, worker restart recovery, and readiness checks remain mandatory architectural components.
   - Single-instance deployment **does not provide high availability**. High availability requires multi-instance redundancy, distributed coordination, and verified failover.
4. **Source-Verified SSE Streaming & Same-Origin Auth:**
   - Confirmed client-side `fetch` request (`POST .../ai-council/deliberate?stream=true`) passing an in-memory `Authorization: Bearer <token>` header, consumed via a `ReadableStreamDefaultReader` (`res.body.getReader()`) with an `AbortController`.
   - Next.js same-origin rewrite proxy (`/api/:path*`) protects `refreshToken` cookies (`SameSite=Strict; HttpOnly; Secure; Path=/api/auth`).
5. **Zero Cloud Provisioning & Zero Database Mutation:** Strictly planning and documentation only. Zero cloud API calls, zero database migrations executed, and zero Git state changes.

---

## 2. End-to-End System Topology

The staging ecosystem partitions edge routing, client presentation, stateful WebSocket connections, transactional relational processing, and distributed blob storage across explicit security boundaries.

```mermaid
flowchart TD
    subgraph ClientZone ["Client Browser Environment"]
        User["User Browser / Client"]
    end

    subgraph EdgeRouting ["Edge Ingress & Presentation Layer (Vercel)"]
        VercelCDN["Vercel Global Edge Network / CDN"]
        NextFrontend["Next.js 16 SSR & App Router (/dashboard, /projects, /decisions)"]
        NextProxy["Next.js Same-Origin Rewrite Proxy (/api/:path*)"]
        VercelCDN --> NextFrontend
        VercelCDN --> NextProxy
    end

    subgraph ComputeLayer ["Backend Application Compute Layer (Render - Single Instance)"]
        RenderIngress["Render Ingress Router (TLS Termination & Reverse Proxy)"]
        ExpressApp["Node.js 22 LTS Express Server (dist/server.js)"]
        SocketServer["Socket.IO Server (/socket.io - Direct Ingress)"]
        OutboxWorker["Transactional Outbox Relay Worker (5s sweep)"]
        OrphanWorker["Durable Orphan Recovery Worker (15m sweep)"]

        RenderIngress --> ExpressApp
        RenderIngress --> SocketServer
        ExpressApp --- OutboxWorker
        ExpressApp --- OrphanWorker
    end

    subgraph DataLayer ["Data & State Persistence Tier"]
        subgraph NeonPostgres ["Neon Serverless PostgreSQL 16"]
            PgTables["Relational Tables (users, projects, decisions, relations, outbox)"]
            PgVectorExt["pgvector Extension (768-dim embeddings, HNSW Cosine)"]
            PgOrphanStore["orphan_storage_objects (Row Locking FOR UPDATE SKIP LOCKED)"]
        end

        subgraph MongoTier ["MongoDB Document Tier (Staging vs Local Isolation)"]
            AtlasSecure["MongoDB Atlas (Gated by Verified Static IP; DEFERRED in Option C)"]
            LocalNativeMongo["Native Windows MongoDB (127.0.0.1:27017 - Strictly Local Dev)"]
            MockStore["Mock Document Store (Isolated Test Harnesses)"]
        end

        subgraph CloudflareStorage ["Cloudflare R2 Object Storage (S3-Compatible)"]
            R2Staging["Staged Uploads (staging/temp-*)"]
            R2Permanent["Permanent Evidence Objects (evidence/proj-*)"]
            R2Quarantine["Quarantine Bucket (quarantine/*)"]
        end
    end

    subgraph ExternalServices ["External Managed Cloud APIs"]
        GeminiAPI["Google Gemini AI Studio (gemini-3.1-flash-lite & text-embedding-004)"]
        RazorpayAPI["Razorpay Payment Gateway (Test Sandbox / Webhooks)"]
        GoogleOAuth["Google Cloud Identity Platform (OAuth 2.0 / OIDC)"]
    end

    %% Client Interactions
    User -->|"HTTPS GET /"| VercelCDN
    User -->|"HTTPS POST /api/* (Same-Origin Cookie Transmitted)"| NextProxy
    User -->|"WSS /socket.io (Direct WebSocket Upgrade)"| RenderIngress
    User -->|"HTTPS POST .../ai-council/deliberate?stream=true (fetch-based SSE)"| NextProxy

    %% Ingress to Compute
    NextProxy -->|"HTTPS Proxy Forward with Header Forwarding"| RenderIngress

    %% Compute to Storage & Database
    ExpressApp -->|"TLS verify-full / TCP 5432"| NeonPostgres
    ExpressApp -.->|"TLS SCRAM-SHA-256 (Gated by Static IP or DEFERRED)"| AtlasSecure
    ExpressApp -->|"AWS SigV4 HTTPS / REST API"| CloudflareStorage
    OutboxWorker -->|"Poll & Mark PUBLISHED"| PgTables
    OrphanWorker -->|"Reconcile Stale Blobs"| PgOrphanStore
    OrphanWorker -->|"Purge Leaked Objects"| CloudflareStorage

    %% Compute to Third-Party APIs
    ExpressApp -->|"HTTPS REST / Chunked Streams"| GeminiAPI
    ExpressApp -->|"HTTPS REST / Webhook Verification"| RazorpayAPI
    ExpressApp -->|"HTTPS Token Exchange"| GoogleOAuth
    RazorpayAPI -->|"HTTPS Webhook POST /api/billing/webhook"| RenderIngress
```

---

## 3. Staging Architecture Options Analysis

Three candidate cloud topologies are evaluated for staging:

```mermaid
flowchart LR
    subgraph OptionA ["Option A: Free-First Intermittent Evaluation"]
        direction TB
        A1["Vercel Hobby (Free)"]
        A2["Render Free (0.1 vCPU / 512MB RAM / 15m idle sleep)"]
        A3["Neon Free PostgreSQL (0.5GB)"]
        A4["MongoDB Atlas DEFERRED (Mock/Local Dev Only)"]
        A5["Cloudflare R2 Free (10GB)"]
        A1 --- A2 --- A3 --- A4 --- A5
    end

    subgraph OptionB ["Option B: Minimum Reliable Staging"]
        direction TB
        B1["Vercel Hobby"]
        B2["Render Starter (Paid Always-On Compute)"]
        B3["Render Static Egress IP (Dedicated /32)"]
        B4["Neon Free / Launch"]
        B5["Atlas M0 (Restricted to /32 Static IP)"]
        B6["Cloudflare R2 Standard"]
        B1 --- B2 --- B3 --- B4 --- B5 --- B6
    end

    subgraph OptionC ["Option C: Hybrid Progressive Staging (RECOMMENDED)"]
        direction TB
        C1["Vercel Hobby (Frontend + Proxy)"]
        C2["Render Free / Starter Compute"]
        C3["Neon Free (pgvector Enabled)"]
        C4["Atlas DEFERRED until Restricted Egress Funded"]
        C5["Cloudflare R2 + Prisma Orphan Store"]
        C1 --- C2 --- C3 --- C4 --- C5
    end
```

### 3.1 Option A: Free-First Intermittent Evaluation ($0.00 / Month)
- **Frontend:** Vercel Hobby Tier (`*.vercel.app`).
- **Backend:** Render Free Instance (0.1 vCPU, 512 MB RAM, 750 free hours/mo shared account quota).
- **Relational DB:** Neon Free Tier (0.5 GiB storage, auto-suspend after 5m idle).
- **Document DB:** **DEFERRED FROM CLOUD STAGING.** MongoDB Atlas cloud cluster is NOT connected because Render Free lacks a static IP and `0.0.0.0/0` is strictly forbidden. Staging document/telemetry logging is mocked or runs locally on Windows during local developer sessions.
- **Blob Storage:** Cloudflare R2 Free Tier (10 GB storage, zero egress).
- **Honest Limitations:**
  1. *Inactivity Spin-down:* Render Free suspends after 15 minutes of idle time. Cold boot takes 50–90 seconds. WebSockets drop upon spin-down.
  2. *750-Hour Quota:* Running 24/7 consumes 744 of 750 free hours. If any other free service exists on the account, the quota exhausts mid-month.
  3. *Vercel Proxy 15s Limit:* Long AI Council runs (>15s) routed through Vercel serverless proxy will timeout unless streaming is tuned or routed directly to Render.
- **Suitability:** Acceptable strictly for intermittent, manual developer smoke-testing where interruptions and cold starts are tolerated.

### 3.2 Option B: Minimum Reliable Staging (~$11.00 / Month Provisional Estimate)
- **Frontend:** Vercel Hobby Tier.
- **Backend:** Render Starter Service ($7.00/month provisional historical reference; *CURRENT PROVIDER VERIFICATION REQUIRED*). Paid always-on compute.
- **Egress Network:** Render Static Outbound IP Add-on ($4.00/month provisional historical reference; *CURRENT PROVIDER VERIFICATION REQUIRED*).
- **Relational DB:** Neon Free Tier (0.5 GiB storage, pgvector enabled).
- **Document DB:** MongoDB Atlas Shared M0 Tier with IP Access List restricted strictly to the verified single `/32` Render Static IP.
- **Blob Storage:** Cloudflare R2 Standard.
- **Operational Reality:**
  - Paid always-on compute avoids free-tier inactivity suspension. It does not guarantee uninterrupted WebSocket connections, zero restarts, or high availability. Reconnection, synchronization, and recovery mechanisms remain mandatory.
  - Platform maintenance restarts, deployments, transient network hiccups, or client disconnections will still cause connection drops.
  - Single-instance topology does not provide high availability.
- **Suitability:** Recommended whenever continuous multi-user staging availability and live Atlas document validation are required, subject to explicit monthly budget approval.

### 3.3 Option C: Hybrid Progressive Staging with Secure Deferred Services (RECOMMENDED)
- **Philosophy:** Deploy core relational, authentication, vector, and blob capabilities on potential free tiers while **strictly deferring services that cannot be operated securely without cost**:
  - **Estimated Cost:** Potential free-tier configuration — estimated cost may be $0 within applicable provider limits and eligibility, subject to current provider verification, usage, overages, taxes, and service availability.
  1. **MongoDB Atlas Deferred:** Because Render Free cannot provide a static IP without a paid plan, **MongoDB Atlas access is explicitly deferred** rather than compromised with `0.0.0.0/0`. Document metadata and audit logs use an isolated staging database only when a static IP or private proxy is provisioned; otherwise, audit traces are written to PostgreSQL or mocked.
  2. **Render Compute:** Evaluated on Render Free for initial validation, with an explicit upgrade trigger to Render Starter ($7) + Static IP ($4) as soon as continuous staging is funded.
  3. **Direct Streaming Ingress Contract:** AI Council deliberation uses `fetch`-based streaming. If deliberation runs exceed 15 seconds, the client can be configured to stream directly from the Render origin (`https://<service-name>.onrender.com`), while standard authentication and REST endpoints remain behind the Vercel same-origin proxy.
  4. **Single-Instance Enforcement:** Compute is strictly pinned to 1 replica to prevent Socket.IO memory split-brain and outbox race conditions.

---

## 4. Comprehensive Comparison Matrix

| Evaluation Dimension | Option A (Free-First Evaluation) | Option B (Minimum Reliable Staging) | Option C (Hybrid Secure Deferred - Recommended) |
| :--- | :--- | :--- | :--- |
| **Estimated Monthly Cost** | Potential free-tier configuration — estimated cost may be $0 within applicable provider limits and eligibility, subject to current provider verification, usage, overages, taxes, and service availability. | **~$11.00 / ~₹918.50** *(PROVISIONAL HISTORICAL REFERENCE — CURRENT PROVIDER VERIFICATION REQUIRED)* | Potential free-tier configuration — estimated cost may be $0 within applicable provider limits and eligibility, subject to current provider verification, usage, overages, taxes, and service availability. (Upgrades to ~$11 provisional upon Atlas activation) |
| **Cold Start Latency** | High (50–90s after 15m idle) | Low (Avoids idle sleep; restart/deploy latency applies) | High on Free / Low on Starter |
| **WebSocket / Socket.IO Uptime** | Severed on 15m idle sleep | Avoids inactivity sleep; drops on deploys/restarts | Severed on idle sleep; restored on reconnect |
| **MongoDB Atlas Security Posture** | **DEFERRED** (No insecure open firewall)| **SECURED** (Restricted to `/32` static IP)| **DEFERRED** (Firewall never opened to `0.0.0.0/0`) |
| **Local MongoDB Isolation** | Native Windows MongoDB untouched | Native Windows MongoDB untouched | Native Windows MongoDB untouched |
| **SSE Streaming Timeout** | Risk of 15s Vercel proxy timeout | Managed via direct or tuned stream | Documented direct fetch or proxy routing |
| **Compute Memory Allocation** | 512 MB RAM (OOM risk under AST)| 512 MB – 1 GB RAM (Guaranteed) | 512 MB RAM with Node memory caps |
| **PostgreSQL pgvector Support** | Supported (pgvector 0.7.0+) | Supported | Supported (Verified in Neon 16) |
| **Evidence Storage Integrity** | R2 Free + Prisma Orphan Store | R2 Standard + Prisma Orphan Store | R2 Free + PrismaDurableOrphanStore |
| **High Availability Claim** | **No (Single Instance)** | **No (Single Instance; Not High Availability)**| **No (Single Instance)** |
| **Production Realism Score** | 6.0 / 10 | 8.8 / 10 | **8.0 / 10** |

---

## 5. Core Architectural & Data Interaction Flows

### 5.1 Authentication, Session Renewal & Same-Origin Proxy Flow

Eliminates cross-site third-party cookie blocking in Safari, Chrome, and Firefox by serving all API requests from the frontend origin (`https://<project>.vercel.app/api/*`) and rewriting them server-side to Render (`https://<service>.onrender.com/api/*`).

```mermaid
sequenceDiagram
    autonumber
    actor User as User Browser
    participant VercelProxy as Next.js Same-Origin Proxy (Vercel)
    participant Backend as Express Auth Controller (Render)
    participant Postgres as Neon PostgreSQL

    %% Login Flow
    User->>VercelProxy: POST /api/auth/login { email, password }
    VercelProxy->>Backend: Forward POST /api/auth/login
    Backend->>Postgres: Verify User & Credentials (Argon2id)
    Postgres-->>Backend: User Record Valid
    Backend->>Postgres: Store Refresh Token Hash & Issue JTI
    Backend-->>VercelProxy: 200 OK + Body { accessToken: "jwt..." }<br/>Set-Cookie: refreshToken=...; HttpOnly; Secure; SameSite=Strict; Path=/api/auth
    VercelProxy-->>User: 200 OK (Cookie stored on frontend domain)

    %% Session Refresh Flow
    Note over User, VercelProxy: Access Token expires in 15 minutes
    User->>VercelProxy: POST /api/auth/refresh (Cookie automatically attached)
    VercelProxy->>Backend: Forward POST /api/auth/refresh (With Cookie & Client IP Headers)
    Backend->>Backend: Validate Cookie Signature & Check Rotation
    Backend->>Postgres: Atomically Rotate Refresh Token (In Transaction)
    Postgres-->>Backend: Token Rotated
    Backend-->>VercelProxy: 200 OK + Body { accessToken: "new-jwt..." }<br/>Set-Cookie: refreshToken=new-...; Path=/api/auth
    VercelProxy-->>User: 200 OK + Updated Session Tokens
```

### 5.2 Evidence Ingestion, Dual-Store Commit & Durable Orphan Recovery Flow

Guarantees cross-database consistency across Cloudflare R2, document storage, and PostgreSQL 16 using a crash-resilient two-phase staging protocol.

```mermaid
sequenceDiagram
    autonumber
    actor Client as Authenticated Client
    participant Controller as Evidence Controller
    participant Storage as R2FileStorageService
    participant R2 as Cloudflare R2 Bucket
    participant DocStore as Document Store (Mock / Staging DB)
    participant Postgres as Neon PostgreSQL (Relational References)
    participant OrphanStore as PrismaDurableOrphanStore

    Client->>Controller: POST /api/evidence/upload (Multipart File + Metadata)
    Controller->>Controller: Validate Magic Bytes (PDF, PNG, JPEG, JSON) & Size (<=50MB)
    Controller->>Controller: Compute SHA-256 Stream Hash

    %% Staging Phase
    Controller->>Storage: stageFile(stream, metadata)
    Storage->>R2: PUT staging/temp-[uuid].[ext] (SigV4 Signed)
    R2-->>Storage: 200 OK (ETag returned)
    Storage->>OrphanStore: recordOrphan({ bucket, key, expectedSha256, status: 'DETECTED' })
    OrphanStore->>Postgres: INSERT INTO orphan_storage_objects (...)

    %% Relational & Document Commit
    Controller->>DocStore: Insert EvidenceDocument (checksumSha256, storagePath: tempKey)
    DocStore-->>Controller: Document Created (ObjectId)
    Controller->>Postgres: Link to Decision (DecisionEvidenceRef in DB Transaction)
    Postgres-->>Controller: Reference Committed

    %% Atomic Promotion
    Controller->>Storage: promoteFile(tempKey, permanentKey)
    Storage->>R2: CopyObject(staging/temp-* -> evidence/proj-*)
    Storage->>R2: DeleteObject(staging/temp-*)
    Storage->>OrphanStore: markResolved(objectKey)
    OrphanStore->>Postgres: UPDATE orphan_storage_objects SET status = 'RESOLVED'
    Controller-->>Client: 201 Created { evidenceId, checksumSha256, downloadUrl }

    %% Crash / Failure Recovery Scenario
    Note over Storage, OrphanStore: In case of crash during commit, recovery worker reconciles:
    loop Periodic Sweep (Every 15 Minutes)
        OrphanStore->>Postgres: SELECT * FROM orphan_storage_objects WHERE status = 'DETECTED' FOR UPDATE SKIP LOCKED
        OrphanStore->>R2: Verify if corresponding Doc/Postgres record exists
        alt Record is orphaned
            OrphanStore->>R2: Delete unreferenced object from R2
            OrphanStore->>Postgres: UPDATE status = 'RESOLVED'
        else Record is valid
            OrphanStore->>Postgres: UPDATE status = 'RESOLVED'
        end
    end
```

### 5.3 Real-Time Collaboration & Transactional Outbox Relay Flow

Maintains synchronization across multi-user sessions without data loss using an atomic PostgreSQL outbox pattern.

```mermaid
sequenceDiagram
    autonumber
    actor Alice as Architect Alice
    actor Bob as Reviewer Bob
    participant NextClient as Alice Frontend
    participant SocketServer as Socket.IO (Render Backend - Single Instance)
    participant DecisionCtrl as Decision Controller
    participant Postgres as Neon PostgreSQL
    participant OutboxWorker as Outbox Relay Worker (5s interval)

    %% Join Project Room
    Alice->>SocketServer: emit('project:join', { projectId })
    Bob->>SocketServer: emit('project:join', { projectId })
    SocketServer-->>Bob: broadcast('presence:joined', { userId: Alice.id })

    %% Mutate Decision & Record Outbox
    Alice->>NextClient: Update Decision Status -> 'APPROVED'
    NextClient->>DecisionCtrl: PATCH /api/decisions/:id { status: 'APPROVED' }
    DecisionCtrl->>Postgres: BEGIN TRANSACTION
    DecisionCtrl->>Postgres: UPDATE decisions SET status = 'APPROVED'
    DecisionCtrl->>Postgres: INSERT INTO realtime_events (seq, event_type, payload, status: 'PENDING')
    DecisionCtrl->>Postgres: COMMIT TRANSACTION
    DecisionCtrl-->>NextClient: 200 OK { decision }

    %% Outbox Sweep & Broadcast
    loop Every 5 Seconds
        OutboxWorker->>Postgres: SELECT * FROM realtime_events WHERE status = 'PENDING' ORDER BY seq ASC FOR UPDATE SKIP LOCKED
        OutboxWorker->>SocketServer: emitToRoom(`project:${projectId}`, event.type, event.payload)
        SocketServer-->>Alice: emit('decision:updated', payload)
        SocketServer-->>Bob: emit('decision:updated', payload)
        OutboxWorker->>Postgres: UPDATE realtime_events SET status = 'PUBLISHED', published_at = NOW()
    end

    %% Reconnection / Recovery Flow
    Note over Bob, SocketServer: If network drops, Bob reconnects:
    Bob->>SocketServer: connect() + emit('project:join', { projectId })
    Bob->>NextClient: Trigger REST state sync (/api/projects/:id/decisions)
```

### 5.4 Gemini AI Council Multi-Agent Reasoning & `fetch`-Based Streaming Flow

Empirical source code inspection reveals that AI Council deliberation uses a client-side `fetch` request streaming the response body via `ReadableStreamDefaultReader`:

```mermaid
sequenceDiagram
    autonumber
    actor User as User Browser
    participant ApiClient as frontend/src/services/api.ts (fetch)
    participant NextProxy as Vercel Rewrite Proxy (/api/:path*)
    participant RenderBackend as Backend (aiCouncil.controller.ts)
    participant GeminiAPI as Google Gemini AI Studio API
    participant PgVector as Neon pgvector (Context Retrieval)
    participant Postgres as Neon PostgreSQL (ai_council_runs)

    User->>ApiClient: Trigger Deliberation (deliberateAICouncilStream)
    ApiClient->>ApiClient: Acquire Valid Access Token from Coordinator
    ApiClient->>NextProxy: POST /api/projects/:pId/decisions/:dId/ai-council/deliberate?stream=true<br/>Headers: Accept: text/event-stream, Authorization: Bearer <token>
    NextProxy->>RenderBackend: Forward POST with Authorization & Client IP
\
    RenderBackend->>RenderBackend: authenticate + csrfGuard + requireCapability
    RenderBackend-->>ApiClient: HTTP 200 OK (Content-Type: text/event-stream, X-Accel-Buffering: no)

    %% Stream Reader Loop
    Note over ApiClient, RenderBackend: Client reads chunks via res.body.getReader() TextDecoder

    RenderBackend->>PgVector: Query Top-K Embeddings (<=> Cosine Distance)
    PgVector-->>RenderBackend: Vector Context

    loop Multi-Agent Reasoning Rounds (Chronos, Veritas, Sentron, Athena)
        RenderBackend->>GeminiAPI: Prompt Model (gemini-3.1-flash-lite)
        GeminiAPI-->>RenderBackend: Stream Tokens
        RenderBackend-->>ApiClient: event: agent_start / event: agent_chunk\ndata: {...}\n\n
        ApiClient-->>User: Update Timeline & Agent Cards
    end

    %% Synthesis & Completion
    RenderBackend->>GeminiAPI: Prompt Synthesis Arbiter
    GeminiAPI-->>RenderBackend: Final Consensus & Confidence Score
    RenderBackend->>Postgres: Save Run in `ai_council_runs`
    RenderBackend-->>ApiClient: event: synthesis_complete / event: council_complete\ndata: {...}\n\n
    RenderBackend-->>ApiClient: Close Stream (res.end)
\
    %% Client Disconnect / Abort Scenario
    Note over User, RenderBackend: If user navigates away, controller.abort() triggers req.on('close'):
    RenderBackend->>RenderBackend: Catch disconnect -> broadcast AI_CANCELLED via Socket.IO
```

---

## 6. Component Responsibilities & Boundaries

| Component | Host / Provider | Protocol & Port | Primary Responsibilities | Data Handled |
| :--- | :--- | :--- | :--- | :--- |
| **Frontend UI** | Vercel Global CDN | HTTPS (443) | React 19 SSR, user interaction, client-side caching, rendering decision DAGs. | No secrets; transient UI state only. |
| **API Rewrite Proxy** | Vercel Edge Functions | HTTPS (443) | Rewrites `/api/*` to Render, passes `Set-Cookie` with `SameSite=Strict`, buffers small payloads. | Request/response JSON payloads, auth headers. |
| **Backend API** | Render Web Service (Single Instance) | HTTPS (443) | Node.js 22 LTS, Express routing, RBAC, business logic, transaction management, rate limiting. | Authoritative business logic, temporary buffers. |
| **Realtime Engine** | Render Web Service | WSS / HTTPS (443) | Socket.IO server, room subscriptions, presence tracking, transactional outbox publishing. | Real-time presence, state delta broadcasts. |
| **Relational DB** | Neon PostgreSQL 16 | TLS verify-full (5432)| Relational schema, referential integrity, pgvector RAG embeddings, durable orphan objects. | Users, Projects, Decisions, Relations, Payments. |
| **Document DB** | MongoDB (Restricted/Deferred)| TLS SCRAM (27017) | Unstructured evidence documents, OCR text, AI debate transcripts, forensic audit trails. | Evidence documents, telemetry logs, transcripts. |
| **Object Store** | Cloudflare R2 | HTTPS SigV4 (443) | Binary artifact storage, staging bucket, permanent evidence bucket, quarantine bucket. | Raw PDFs, PNGs, JPEGs, JSON attachments. |
| **AI Inference** | Google Gemini Studio | HTTPS (443) | Multi-agent reasoning, semantic synthesis, text embedding vector generation. | Anonymized decision context, query embeddings. |
| **Payments** | Razorpay Sandbox | HTTPS (443) | Subscription management, order creation, payment capture, webhook dispatch. | Billing transactions, plan subscriptions. |

---

## 7. Topology Decision Justification

### Selected Staging Topology: **Option C (Hybrid Staging with Secure Deferred Services)**
- **Estimated Cost:** Potential free-tier configuration — estimated cost may be $0 within applicable provider limits and eligibility, subject to current provider verification, usage, overages, taxes, and service availability.

#### Architectural Justification:
1. **Uncompromising Network Security:** In strict adherence to security rules, **`0.0.0.0/0` is completely prohibited**. MongoDB Atlas cloud connectivity is deferred until a verified static IP or private network path is provisioned.
2. **Elimination of Third-Party Cookie Vulnerabilities:** Placing the Next.js rewrite proxy on the frontend domain guarantees that cookies are always treated as same-origin by modern browsers (`SameSite=Strict`), eliminating cross-site cookie blocking.
3. **Source-Verified Streaming Compatibility:** Recognizing that AI Council deliberation uses `fetch`-based streaming with `Authorization: Bearer <token>`, the architecture supports both proxied and direct streaming ingress while respecting platform execution bounds.
4. **Guaranteed Relational & Vector Integrity:** Running PostgreSQL 16 on Neon with native `pgvector` and `PrismaDurableOrphanStore` ensures that core ADR reasoning, causal graph traversal, semantic retrieval, and storage cleanup are fully operational.
5. **Deterministic Upgrade Path:** Upgrading to continuous staging with live MongoDB Atlas requires only provisioning the Render Starter plan ($7) and Render Static Outbound IP ($4), requiring zero application code refactoring.
