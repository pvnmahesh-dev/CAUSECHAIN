# CAUSECHAIN — PHASE 6 ARCHITECTURE SPECIFICATION
## Real-Time Decision Intelligence & Live Collaboration Architecture

---

## 1. Executive Overview & System Purpose

CAUSECHAIN is an AI Decision Archaeologist and collaborative decision-governance platform. In complex organizations, critical architectural, technical, and strategic decisions are frequently debated, revised, and evaluated concurrently by distributed teams and autonomous AI agents.

Prior to Phase 6, CAUSECHAIN provided unidirectional Server-Sent Events (SSE) for streaming AI Decision Council deliberations, while collaborative state changes (decisions, relationships, evidence, and scenarios) required polling or manual client page reloads.

**Phase 6 introduces a production-quality, low-latency, bidirectional real-time collaboration and event-delivery architecture** using WebSockets (powered by Socket.IO v4). It enables:
1. **Live Decision Collaboration:** Instant multi-user notification and synchronization when decisions are created, updated, revised, or deleted, and when causal graph edges or what-if scenarios are modified.
2. **Synchronized Evidence Workflows:** Real-time feedback as documents and evidence references are uploaded, linked, and verified.
3. **Live AI Council Deliberation Feed:** Real-time broadcasting of multi-agent deliberation events (Chronos, Veritas, Sentron, Athena) alongside legacy SSE streaming.
4. **Collaborator Presence & Awareness:** Ephemeral tracking of active collaborators within project workspaces, displaying live activity states, roles, and avatar piles with automatic stale eviction.
5. **Reliable Event Delivery & Recovery:** A PostgreSQL-backed transactional outbox pattern enforcing monotonic sequence ordering (`seq`), idempotent delivery, and recovery of missed events during disconnects.

```mermaid
flowchart TD
    Client[Next.js Client Browser] <-->|WSS / Socket.IO v4| SharedServer[Node.js HTTP Server]
    SharedServer <--> ExpressApp[Express REST API]
    SharedServer <--> RealtimeService[RealtimeService / Socket.IO]
    RealtimeService <--> SocketAuth[SocketAuth Middleware]
    RealtimeService <--> PresenceService[Ephemeral Presence Service]
    RealtimeService <--> DB[(PostgreSQL 16\nAuthoritative Data & Outbox)]
    RealtimeService <--> Mongo[(MongoDB 8.0\nTelemetry & Forensics)]
    Controllers[REST Controllers:\nDecisions / Evidence / AI Council] -->|recordAndBroadcast| RealtimeService
```

---

## 2. Unified Transport Architecture

### 2.1 Shared HTTP / WebSocket Server Binding
To eliminate port fragmentation and adhere to production deployment standards, Socket.IO is attached directly to the existing Node.js HTTP server instance in `backend/src/server.ts`:
- Express application `app` is wrapped in `http.createServer(app)`.
- Socket.IO server `io` is initialized with the shared HTTP server.
- The same TCP port (default `5000`, staging `5001`) serves REST requests, Server-Sent Events, and WebSocket upgrades (`/socket.io/`).

### 2.2 Security Configuration & CORS Policy
The Socket.IO server reuses the application's strict CORS allowlist configuration:
- Allowed origins are resolved via `getAllowedOrigins(effectiveEnv, effectiveCorsOrigin)` matching Express Helmet and CORS policies.
- Client credentials (`credentials: true`) are enabled for secure cross-origin WebSocket handshakes.
- Transport protocols supported: `['websocket', 'polling']` with automatic upgrade from HTTP long-polling to native WebSockets.
- Maximum payload size is enforced at **64 KB** (`maxHttpBufferSize: 65536`) to mitigate buffer exhaustion attacks.

---

## 3. Connection Lifecycle & Handshake Authentication

### 3.1 Authentication Workflow
Every WebSocket connection must establish identity during the initial handshake before any socket events or room subscriptions are permitted.

```mermaid
sequenceDiagram
    autonumber
    actor User as Client Browser
    participant WSS as Socket.IO Server
    participant Auth as SocketAuth Middleware
    participant JWT as JWT Utility (HS256)
    participant DB as PostgreSQL User Table

    User->>WSS: Connect with handshake auth token (JWT)
    WSS->>Auth: Pass socket handshake to middleware
    Auth->>Auth: Extract token from auth.token or Authorization header
    alt Token Missing
        Auth-->>User: Disconnect (AUTHENTICATION_REQUIRED)
    else Token Expired / Tampered
        Auth->>JWT: verifyAccessToken(token)
        JWT-->>Auth: Throw TokenVerificationError
        Auth-->>User: Disconnect (INVALID_TOKEN / TOKEN_EXPIRED)
    else Token Structurally Valid
        Auth->>JWT: verifyAccessToken(token)
        JWT-->>Auth: Return verified claims (sub, email, globalRole)
        Auth->>DB: Query User by sub (check isActive)
        alt User Not Found or Inactive
            Auth-->>User: Disconnect (USER_INACTIVE / ACCOUNT_SUSPENDED)
        else User Active
            Auth->>Auth: Attach req.user identity to socket.data
            Auth-->>WSS: Call next() - Connection Accepted
            WSS-->>User: Connection Established
        end
    end
```

### 3.2 Security Invariants Enforced at Handshake
1. **Cryptographic Verification:** Access tokens are verified using HMAC-SHA256 with minimum 256-bit secret keys.
2. **Client-Supplied Identity Rejection:** The server strictly ignores any identity, email, or role claims provided directly by the client payload; identity is extracted exclusively from the cryptographically verified JWT claims (`sub`, `email`, `name`, `globalRole`).
3. **Fail-Closed Active User Verification:** Even with a cryptographically valid unexpired JWT, the user is checked against PostgreSQL (`prisma.user.findUnique`). Deactivated or deleted accounts (`isActive === false`) are immediately rejected with `USER_INACTIVE`.
4. **Token Refresh Synchronization:** When an access token expires in the client's memory, the client re-authenticates via the REST refresh-token rotation endpoint and updates `socket.auth.token` during automated reconnection.

---

## 4. Project Room Boundaries & RBAC Enforcement

CAUSECHAIN enforces multi-tenant boundary isolation. Collaborators interact within specific project contexts.

### 4.1 Room Architecture (`project:{projectId}`)
- Socket connections do not receive global broadcast spam.
- Real-time events are published exclusively to project-scoped rooms: `project:${projectId}`.
- Room join operations (`project:join`) require explicit authorization.

### 4.2 Dynamic Membership & Capability Verification
When a client requests `project:join`:
1. **UUID Format Validation:** The `projectId` parameter is validated against standard UUID regex to prevent parameter injection.
2. **Live Database Authorization:** `validateProjectMembership(userId, projectId)` queries PostgreSQL for project existence and user membership.
3. **Owner & Member Resolution:** Project owners and members assigned to the project are admitted; users who are not active members receive `FORBIDDEN_PROJECT_ACCESS` and are blocked from the room.
4. **Cross-Project Isolation:** A client connected to `project:A` receives zero events broadcast to `project:B`.

---

## 5. Decision & Evidence Collaboration Event Flow

### 5.1 Transactional Decoupling
To maintain database consistency as the single source of truth, real-time events are broadcast **only after the authoritative database transaction has successfully committed**:

```mermaid
sequenceDiagram
    autonumber
    actor Architect as Collaborator
    participant Controller as Decision Controller
    participant DB as PostgreSQL (Prisma)
    participant RTS as RealtimeService
    participant Outbox as PostgreSQL realtime_events
    participant Room as Socket Room (project:id)

    Architect->>Controller: POST /api/projects/:id/decisions (Create Decision)
    Controller->>DB: prisma.$transaction(create decision, assumptions, alternatives)
    DB-->>Controller: Commit OK (Decision Created)
    Controller->>RTS: recordAndBroadcast(projectId, "decision:created", payload, userId)
    RTS->>Outbox: INSERT INTO realtime_events (seq = max(seq)+1, event_id, payload)
    Outbox-->>RTS: Persisted (seq = 104)
    RTS->>Room: io.to("project:id").emit("decision:created", broadcastEnvelope)
    Room-->>Architect: Instant UI state update
```

### 5.2 Broadcast Event Catalog
| Event Identifier | Triggering Action | Payload Contents |
| :--- | :--- | :--- |
| `decision:created` | New decision created | `id`, `code`, `title`, `status`, `priority`, `authorId`, `createdAt` |
| `decision:updated` | Decision metadata modified | `id`, `code`, `title`, `status`, `priority`, `updatedAt` |
| `decision:revision_created` | New immutable revision committed | `id`, `decisionId`, `version`, `reason`, `authorId` |
| `decision:deleted` | Decision removed | `id`, `code`, `projectId` |
| `decision:relationship_created` | Causal graph edge linked | `id`, `sourceId`, `targetId`, `type`, `description` |
| `decision:relationship_deleted` | Causal graph edge removed | `id`, `sourceId`, `targetId` |
| `evidence:uploaded` | Document staged in quarantine | `id`, `filename`, `fileSize`, `mimeType`, `status` |
| `evidence:linked` | Evidence attached to decision | `evidenceId`, `decisionId`, `projectId` |
| `evidence:status_changed` | Evidence verified or promoted | `evidenceId`, `status`, `verified` |
| `scenario:created` | What-if scenario branched | `id`, `name`, `type`, `status` |
| `scenario:updated` | Scenario parameters altered | `id`, `name`, `status` |
| `scenario:deleted` | Scenario removed | `id`, `projectId` |

---

## 6. Live AI Decision Council Event Streaming

CAUSECHAIN's AI Decision Council orchestrates 4 autonomous agents (Chronos, Veritas, Sentron, Athena) followed by weighted consensus synthesis.

### 6.1 Dual-Channel Transport (SSE + WebSocket)
To preserve backward compatibility with existing Server-Sent Events clients while empowering rich collaborative multi-user sessions:
- The backend's `aiCouncil.controller.ts` emits SSE chunks directly to the initiator.
- In parallel, `realtimeService.publishAiCouncilEvent(projectId, sseEvent, sessionId)` broadcasts deliberation milestones to all project collaborators over WebSockets:

| AI Event Identifier | Milestone Description |
| :--- | :--- |
| `ai:started` | Deliberation initiated, agent session registered |
| `ai:agent_started` | Individual agent begins reasoning (Chronos/Veritas/Sentron/Athena) |
| `ai:agent_progress` | Progress indicators and token chunk metrics |
| `ai:agent_completed` | Agent completes individual assessment |
| `ai:agent_failed` | Agent encounters model error or rate-limit retry |
| `ai:consensus_ready` | Multi-agent synthesis finalized, consensus decision reached |
| `ai:cancelled` | Run explicitly terminated by supervisor |

---

## 7. Collaborator Presence & Ephemeral Awareness

### 7.1 Ephemeral Registry Architecture & Privacy Controls
Presence is managed via `presenceService` in memory (with a clean Redis-adapter abstraction path for horizontal scaling):
- **Presence Privacy Enforcement:** Public collaborator rosters strictly omit email addresses to prevent directory harvesting. The public contract (`PublicCollaboratorPresence`) exposes only: `userId`, `name`, `role`, `joinedAt`, `lastSeenAt`, `activeComponent`, `activeDecisionId`.
- **Activity Sanitization:** User activity strings pass through `sanitizeActivity`, scrubbing inadvertent email addresses to `[REDACTED_EMAIL]` and sensitive token strings before broadcast.
- **Multi-Device / Multi-Tab Synchronization:** When a user opens multiple browser tabs or devices, sockets are mapped per user (`userSockets: Map<string, Set<string>>`). Public rosters deduplicate collaborator presence to exactly one record per unique user. Disconnecting one tab does not evict the user from the roster as long as another tab remains open (`wasLastSocketForUser`).
- **Events:** On connection/room join: Server registers presence and emits `presence:sync` (full project roster) and broadcasts `presence:joined` to existing members. On heartbeat: Client emits `presence:heartbeat` with active context (e.g. viewing decision `DEC-101`), which is updated in the registry and broadcast via `presence:updated`. On disconnect/leave: Server evicts the socket and broadcasts `presence:left` only when the last socket for that user disconnects.

### 7.2 Automated Stale Eviction Sweeper
To eliminate zombie avatars resulting from ungraceful browser crashes or network loss:
- A background sweeper runs every 60 seconds.
- Any presence record with `lastSeenAt` older than 60 seconds without a heartbeat is evicted and broadcast as `presence:left`.
- When a server shuts down gracefully, all active presences are drained and wiped.

---

## 8. Reliable Monotonic Event Sequencing, Outbox & Recovery

### 8.1 Transactional Outbox Pattern (`realtime_events`)
To guarantee event ordering and recoverability across network disconnections and process interruptions, domain events follow the Transactional Outbox pattern:

```sql
CREATE TABLE "realtime_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "event_id" VARCHAR(64) NOT NULL,
    "project_id" UUID NOT NULL,
    "seq" INTEGER NOT NULL,
    "type" VARCHAR(64) NOT NULL,
    "payload" JSONB NOT NULL,
    "actor_id" UUID,
    "status" VARCHAR(32) NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "published_at" TIMESTAMP(3),
    CONSTRAINT "realtime_events_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "realtime_events_event_id_key" UNIQUE ("event_id"),
    CONSTRAINT "realtime_events_project_id_seq_key" UNIQUE ("project_id", "seq")
);
```

### 8.2 Two-Phase Outbox Lifecycle & Crash Recovery
1. **Atomic Outbox Staging (`stageOutboxEvent`):**
   - The event is inserted with status `'PENDING'` inside the exact same database transaction as the business mutation (e.g. `repo.createWithRelations`).
   - If the business mutation rolls back, the outbox event rolls back atomically.
2. **Post-Commit Publication (`publishStagedEvent`):**
   - Immediately following transaction commit, `realtimeService.publishStagedEvent` emits the event over Socket.IO and updates the row status to `'PUBLISHED'` with `published_at = CURRENT_TIMESTAMP`.
3. **Crash Recovery Relay (`processPendingOutbox`):**
   - If the Node.js server process crashes or is killed between the database commit and the Socket.IO emit:
     - The business data and the `PENDING` event are already safely committed in PostgreSQL.
     - Clients reconnecting can recover the missing event immediately via `events:sync` or REST sync.
     - The background worker relay `processPendingOutbox()` scans un-published pending events on startup and every 5 seconds, broadcasting them and transitioning their status to `'PUBLISHED'`.
4. **Advisory Locking for Concurrent Sequence Serialization:**
   - Sequence determination executes `SELECT pg_advisory_xact_lock(hashtext(${projectId}))` inside the transaction.
   - This serializes sequence generation per project, preventing race collisions and unique constraint errors under high-concurrency multi-agent execution.

### 8.3 Incremental Sync & Reconnection Protocol
When a client reconnects after temporary offline status:
1. Client emits `events:sync` with `{ projectId, lastSeq: 42 }`.
2. Server queries `realtime_events` where `project_id = projectId` and `seq > 42` ordered by `seq ASC`.
3. **Cursor Bounds & Protection:**
   - Future cursors (`sinceSeq > latestSeq`) safely return `{ events: [], requiresFullSync: false }` rather than crashing.
   - Negative cursors (`sinceSeq < 0`) are normalized to 0.
   - Gaps exceeding retention limits (default 500 events) return `{ requiresFullSync: true }`, prompting the client to refresh the dataset via REST.
4. Otherwise, missed events are replayed sequentially in ascending order, restoring state without full page reloads.
5. REST recovery endpoint is also provided: `GET /api/projects/:projectId/events?sinceSeq=42`.

---

## 9. Frontend Real-Time Architecture

The frontend integrates real-time collaboration through a dedicated client library in `frontend/src/lib/realtime/`:

```mermaid
flowchart TD
    AppLayout[Root Layout: app/layout.tsx] --> SocketProvider[SocketProvider: SocketContext.tsx]
    SocketProvider --> TopNavbar[TopNavbar Component]
    TopNavbar --> Badge[ConnectionStatusBadge]
    TopNavbar --> Pile[CollaboratorPresencePile]
    TopNavbar --> Drawer[LiveActivityFeed Drawer]
    SocketProvider --> CustomHook[useSocket Hook]
    CustomHook --> DecisionPages[Decisions / Evidence / AI Council Views]
```

### 9.1 Connection State Management
The `SocketContext` maintains a state machine with 5 discrete statuses:
- **`connected`**: Socket connected, live bi-directional sync active.
- **`syncing`**: Connected, syncing missed events after reconnect.
- **`reconnecting`**: Connection lost, automated exponential backoff active.
- **`disconnected`**: No active socket connection.
- **`sync_error`**: Monotonic gap detected, requiring full REST refresh.

### 9.2 UI Components
1. **`ConnectionStatusBadge`**: Forensic indicator showing connection health, ping latency, and live state with tooltip diagnostic data.
2. **`CollaboratorPresencePile`**: Overlapping avatar pile showing active project collaborators, colored role badges (`Supervisor`, `Dispatcher`, etc.), and hover tooltips showing what each user is currently working on.
3. **`LiveActivityFeed`**: Sliding slide-out drawer providing a timestamped forensic feed of all recent decision, evidence, and AI Council events with one-click navigation to affected entities.

---

## 10. Connected Socket Session Revocation (Active Socket Severance)

To ensure that session invalidation in the REST authentication layer takes effect immediately on established real-time connections:
1. **User Socket Registry (`userSockets`):**
   - The server maintains an internal in-memory index `Map<string, Set<string>>` mapping each active `userId` to their set of connected socket IDs.
2. **Severance Triggers:**
   - User logout (`POST /api/auth/logout`).
   - Global logout / revoke all sessions (`POST /api/auth/logout-all`).
   - Refresh token reuse / family revocation.
   - Administrative account deactivation (`isActive === false`).
3. **Severance Execution (`revokeUserSessions`):**
   - Looks up all live socket IDs for the target user.
   - Dispatches a final `auth:revoked` event payload to each connected socket (`{ reason, timestamp }`).
   - Forcibly closes the TCP connection using `socket.disconnect(true)`.
   - Clears socket mappings and prunes presence registry entries.
4. **Token Expiration Invariant (`validateTokenFreshness`):**
   - Socket handshake records the JWT expiry timestamp on `socket.data.tokenExpiresAt`.
   - On incoming client events, `validateTokenFreshness()` verifies that the token has not expired.
   - If expired, emits `TOKEN_EXPIRED` and forcibly severs the socket.

---

## 11. AI Council Sensitive-Data Defense Architecture

To protect proprietary prompts, system instructions, and sensitive source evidence during multi-agent deliberations:
1. **Approved Metadata Contract (`SafeAiCouncilPayload`):**
   - Real-time broadcasts over WebSockets strictly project approved lifecycle fields:
     - `sessionId`: Deliberation session identifier.
     - `stage`: Milestone stage (`council_init`, `agent_start`, `agent_complete`, `synthesis_complete`).
     - `agent`: Agent identifier (`chronos`, `veritas`, `sentron`, `athena`).
     - `agentRole`: Analytical role title.
     - `status`: Execution state (`started`, `running`, `completed`, `failed`).
     - `durationMs`: Agent execution duration in milliseconds.
     - `consensusScore`: Final weighted consensus metric.
     - `timestamp`: UTC ISO timestamp.
2. **Zero-Leakage Enforcement:**
   - Raw system prompt instructions and chain-of-thought traces are never emitted over WebSockets.
   - Raw evidence text content and uploaded binary payloads are strictly excluded.
   - Google Gemini API credentials and secrets are stripped via `redactSensitiveData`.
3. **Multi-Tenant Room Isolation:**
   - Deliberation events are broadcast strictly to the project room `project:${projectId}` to which the decision belongs.
   - Non-members and clients subscribed to different project rooms cannot intercept AI Council telemetry.

---

## 12. Deployment Topology Assumptions & Scalability Limits

To avoid misleading claims regarding horizontal scalability, the deployment topology boundaries are documented explicitly:

### 12.1 Single-Instance Process Architecture (Current Production State)
- **Supported Topology:** The current real-time subsystem operates as a **single backend process** attached to the Express HTTP server.
- **Process-Local State:**
  - Collaborator presence registries (`PresenceService.projects: Map<string, Map<string, CollaboratorPresence>>`).
  - Active socket connection indexes (`RealtimeService.userSockets: Map<string, Set<string>>`).
  - Socket.IO connection handles and rate-limiting buckets.
  - All presence state and socket-severance operations execute within the local Node.js heap.

### 12.2 Multi-Process & Clustered Topologies (Unsupported Without Redis Adapter)
- Running multiple Node.js worker processes (e.g. Node `cluster` module or PM2 cluster mode) on a single host is **not supported** in the current release. Sockets connected to Worker Process 1 will not receive events emitted by Worker Process 2, and presence rosters will diverge.

### 12.3 Multi-Instance Topologies Behind a Load Balancer (Unsupported Without Shared Infrastructure)
- Deploying multiple containerized backend replicas behind an Application Load Balancer (ALB) or Nginx reverse proxy is **unsupported** without three specific architectural components:
  1. **Socket.IO Redis Adapter (`@socket.io/redis-adapter`):** Required to broadcast events across independent server instances via Redis Pub/Sub or Redis Streams.
  2. **Distributed Presence Store:** Presence maps must be backed by Redis hashes with TTLs or a PostgreSQL presence table to provide a unified cross-instance roster.
  3. **Load-Balancer Sticky Sessions:** Cookie-based session affinity is mandatory if HTTP long-polling transport is permitted, ensuring handshake packets route to the same instance.

### 12.4 Transactional Outbox Decentralization & Worker Mutex
- Unlike presence and socket registries, the **Transactional Outbox (`realtime_events`)** is stored authoritatively in PostgreSQL.
- Pending event relays coordinate safely across processes using `SELECT ... FOR UPDATE SKIP LOCKED`.
- **Delivery Guarantee:** The outbox provides **durable at-least-once publication**. In the event of a crash between socket emission and database status update, an event may be emitted more than once upon worker recovery. Clients guarantee idempotency by deduplicating against the unique, stable `eventId`.
