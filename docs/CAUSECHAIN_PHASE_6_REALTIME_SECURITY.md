# CAUSECHAIN — PHASE 6 REAL-TIME SECURITY REPORT
## Threat Modeling, Authentication Boundaries & Real-Time Abuse Mitigations

---

## 1. Threat Model & Security Objectives

In a collaborative decision-archaeology platform, real-time transports introduce potential attack surfaces that differ fundamentally from traditional request-response REST endpoints. Long-lived TCP connections, persistent socket state, and publish-subscribe fan-outs require defense-in-depth protections.

The Phase 6 real-time security model is designed to mitigate seven primary threat categories:

| Threat Category | Potential Attack Vector | CAUSECHAIN Mitigation Architecture |
| :--- | :--- | :--- |
| **T1: Handshake Impersonation** | Attacker connects with forged, expired, or tampered tokens, or claims unauthorized user identities. | Cryptographic HMAC-SHA256 token verification; client-supplied identity claims strictly ignored; fail-closed database active-user verification. |
| **T2: Multi-Tenant Boundary Breach** | Attacker subscribes to project rooms of other organizations to snoop on confidential decisions. | Strict project UUID format validation; live database membership check; room isolation (`project:{id}`); anti-enumeration error masking. |
| **T3: Privilege Escalation** | Low-privilege collaborator attempts to execute supervisor operations via socket messages. | Capability-based RBAC enforcement mapping verified project roles to permissions (`PROJECT_READ`, `DECISION_CREATE`). |
| **T4: Denial-of-Service & Flooding** | Attacker floods the WebSocket server with high-frequency events or large payload buffers. | 64 KB message payload ceiling; socket sliding-window rate limiting (60 events/minute per socket); graceful disconnection on abuse. |
| **T5: Credential & Secret Leakage** | Broadcast envelopes inadvertently include API keys, hash digests, or private signing secrets. | Strict payload sanitization; automatic redactor stripping `geminiApiKey`, passwords, and payment signatures from broadcast envelopes. |
| **T6: Event Tampering & Replay** | Attacker replays historical events or injects conflicting sequence numbers. | Monotonic sequence numbers enforced by PostgreSQL unique constraints on `(project_id, seq)` and `event_id`. |
| **T7: Stale / Zombie Presence** | Dropped connections leave ghost collaborators displayed in project workspaces. | Ephemeral in-memory registry with heartbeat refresh and automated 60-second background eviction sweeper. |

---

## 2. Handshake Authentication Hardening

The WebSocket handshake is the initial gate of entry for all real-time communication. CAUSECHAIN enforces strict fail-closed validation in `backend/src/realtime/socketAuth.middleware.ts`:

### 2.1 Token Extraction & Normalization
- Supports extraction from `socket.handshake.auth.token`, `socket.handshake.auth.accessToken`, or the HTTP `Authorization` header (`Bearer <token>`).
- If no token is provided, the connection is terminated immediately with error code `AUTHENTICATION_REQUIRED`.

### 2.2 Cryptographic Verification
- Evaluated via `verifyAccessToken` using HMAC-SHA256 (`HS256`).
- Prohibits algorithm substitution (`none`, RS256, asymmetric keys).
- Enforces expiration time (`exp`). Expired tokens are rejected fail-closed with `TOKEN_EXPIRED`.
- Tampered signatures throw `INVALID_TOKEN` and terminate the handshake.

### 2.3 Identity Derivation & Active Account Enforcement
- Any identity fields passed in the client query or handshake body (`userId`, `role`, `email`) are discarded.
- Identity is derived exclusively from verified JWT claims (`sub`, `email`, `name`, `globalRole`).
- The user account is queried in PostgreSQL (`prisma.user.findUnique`). If the account does not exist or has been deactivated (`isActive === false`), the socket is rejected with `USER_INACTIVE`.
- The verified identity is mounted on `socket.data.user` as immutable server context.

---

## 3. Multi-Tenant Isolation & Room Join Authorization

CAUSECHAIN organizes collaborative activities into isolated project rooms: `project:{projectId}`.

### 3.1 Input Validation & Anti-Injection
- Parameter `projectId` is checked against standard UUID regex:
  ```typescript
  const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  ```
- Non-UUID strings are rejected with `MALFORMED_PROJECT_ID` without hitting the database.

### 3.2 Live Database Membership Verification
- Before a socket is added to room `project:{projectId}`, `validateProjectMembership(userId, projectId)` executes against PostgreSQL:
  ```typescript
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: { members: { where: { userId } } },
  });
  ```
- **Access Decision Matrix:**
  - Project does not exist: returns `FORBIDDEN_PROJECT_ACCESS` (anti-enumeration masking).
  - User is project owner (`project.ownerId === userId`): admitted with `Supervisor` privileges.
  - User is active member (`project.members.length > 0`): admitted with configured project role.
  - User is not a member: rejected with `FORBIDDEN_PROJECT_ACCESS`. Socket is never joined to the room.

### 3.3 Cross-Project Isolation
- Room broadcasts are strictly scoped via `io.to(roomName).emit(...)`.
- Empirically verified in Suite 31: A client connected to Project B receives zero events, presence updates, or AI notifications broadcast to Project A.

---

## 4. Capability-Based RBAC on Real-Time Operations

Real-time operations adhere to the same 14-permission capability matrix defined in `docs/RBAC_PERMISSION_MATRIX.md`:

| Real-Time Operation | Required Capability | Permitted Project Roles |
| :--- | :--- | :--- |
| Join Project Room (`project:join`) | `PROJECT_READ` | Supervisor, Dispatcher, Responder, Reporter |
| Broadcast Activity (`presence:heartbeat`) | `PROJECT_READ` | Supervisor, Dispatcher, Responder, Reporter |
| Replay Missed Events (`events:sync`) | `PROJECT_READ` | Supervisor, Dispatcher, Responder, Reporter |
| REST Event Sync (`GET /events`) | `PROJECT_READ` | Supervisor, Dispatcher, Responder, Reporter |
| Broadcast Decision Creation | `DECISION_CREATE` | Supervisor, Dispatcher |
| Broadcast Decision Revision | `DECISION_UPDATE` | Supervisor, Dispatcher |
| Broadcast Decision Deletion | `DECISION_DELETE` | Supervisor |
| Broadcast Evidence Link | `EVIDENCE_LINK` | Supervisor, Dispatcher, Responder |

---

## 5. Denial-of-Service & Abuse Mitigations

### 5.1 Maximum Payload Size (Buffer Guard)
- Enforced at the engine level: `maxHttpBufferSize: 65536` (64 KB).
- Oversized packets are dropped immediately before parsing, preventing memory exhaustion or buffer overflow exploits.

### 5.2 Socket Sliding-Window Rate Limiting
- Every connected socket has an ephemeral sliding-window counter tracking event timestamps.
- **Limit:** Maximum 60 messages per 60-second window per socket connection.
- If a socket exceeds 60 messages in 60 seconds, incoming messages are dropped and an `ERROR` event with code `RATE_LIMIT_EXCEEDED` is returned.
- Empirically verified in Suite 31 (Section 14): Rapid event bursts are cleanly intercepted and throttled.

### 5.3 Graceful Connection Draining & Disconnect Handling
- On socket disconnect (`disconnecting` / `disconnect`), all room memberships are cleared.
- Presence registry entries associated with the socket ID are pruned.
- If the disconnecting socket was the user's only active session in the project, `presence:left` is broadcast to room members.

---

## 6. Payload Sanitization & Credential Redaction

Real-time broadcast events fan out to all subscribed collaborators in a room. To prevent accidental credential leakage, all broadcast payloads pass through sanitization:

1. **Structured Sensitive Field Redaction:**
   Payloads are scrubbed for known sensitive keys before emission:
   - `geminiApiKey` $\rightarrow$ `[REDACTED]`
   - `password` / `passwordHash` $\rightarrow$ `[REDACTED]`
   - `razorpay_signature` / `signature` $\rightarrow$ `[REDACTED]`
   - `rawToken` / `refreshToken` $\rightarrow$ `[REDACTED]`
2. **Minimalist Domain Payloads:**
   Controllers emit only essential identifiers and metadata (e.g. `id`, `code`, `title`, `status`, `authorId`, `updatedAt`). Raw file binary buffers, cryptographic seeds, and private audit trails are never broadcast over WebSockets.
3. **Verified in Suite 31 (Section 15):** Explicit tests confirm that sensitive keys are redacted from real-time broadcast envelopes.

---

## 7. Transactional Integrity, Outbox Pattern & Monotonic Sequence Numbering

CAUSECHAIN avoids race conditions, dropped events, and duplicate delivery via database-level transactional guarantees:

1. **Transactional Outbox (`realtime_events`):**
   - Events are staged with `status: 'PENDING'` inside the exact same database transaction as the business mutation (`stageOutboxEvent`).
   - If the business mutation rolls back, the outbox event rolls back atomically.
   - If the business mutation commits, `publishStagedEvent` broadcasts over Socket.IO and updates status to `PUBLISHED` with `published_at = CURRENT_TIMESTAMP`.
2. **Process Interruption & Crash Recovery:**
   - If the Node.js process crashes immediately after commit but before Socket.IO emits:
     - The business record and outbox event are safely persisted in PostgreSQL.
     - Clients recovering via `events:sync` or REST sync retrieve the pending/published events.
     - The background worker relay `processPendingOutbox()` scans pending events on startup and on a 5-second interval, delivers them to Socket.IO, and transitions them to `PUBLISHED`.
3. **Sequence Concurrency Serialization:**
   - Advisory locking via `SELECT pg_advisory_xact_lock(hashtext(${projectId}))` serializes sequence assignment per project.
   - Multi-agent parallel deliberations cannot collide on sequence numbers under high concurrency.
4. **Unique Constraints as Storage Invariants:**
   - `UNIQUE ("event_id")`: Guarantees idempotency. Duplicate event IDs are rejected with PostgreSQL unique violation (P2002).
   - `UNIQUE ("project_id", "seq")`: Guarantees monotonic sequence integrity. Out-of-order or duplicate sequence numbers are blocked at the database storage engine.
5. **Audited in Suite 31 (Sections 10, 12, 18):** Direct attempts to insert duplicate event IDs, duplicate sequence numbers, and process crash recovery simulations pass with 100% success.

---

## 8. Connected Socket Session Revocation (Active Socket Severance)

Restricting invalidation only to new handshakes leaves already-connected sockets open to unauthorized activity. CAUSECHAIN implements active TCP socket severance:

1. **Live Connection Registry:**
   - `realtimeService` maintains `userSockets: Map<string, Set<string>>` indexing every connected socket ID for each active user.
2. **Immediate Socket Severance (`revokeUserSessions`):**
   - Triggered on user logout (`/api/auth/logout`), global logout (`/api/auth/logout-all`), refresh token family revocation, and administrative deactivation (`user.isActive = false`).
   - Sends an `auth:revoked` notification event to the live socket (`{ reason, timestamp }`).
   - Forcibly closes the TCP connection immediately via `socket.disconnect(true)`.
3. **In-Flight Token Freshness Validation:**
   - Sockets store token expiration timestamp in `socket.data.tokenExpiresAt`.
   - On incoming socket events, `validateTokenFreshness()` checks token expiration; if expired, emits `TOKEN_EXPIRED` and forcibly severs the socket.
4. **Audited in Suite 31 (Sections 13, 19):** Active sockets are severed immediately upon revocation, receive `auth:revoked`, and subsequent reconnection attempts fail closed with `USER_INACTIVE`.

---

## 9. Presence Privacy & Anti-Harvesting Protections

Real-time collaborator rosters broadcast active users in a project room. To protect user privacy and prevent email harvesting:

1. **Email Omission from Public Presence:**
   - The public presence contract (`PublicCollaboratorPresence`) strictly omits email addresses:
     ```typescript
     export interface PublicCollaboratorPresence {
       userId: string;
       name: string;
       role: string;
       joinedAt: string;
       lastSeenAt: string;
       activeComponent?: string;
       activeDecisionId?: string;
     }
     ```
2. **Activity String Sanitization:**
   - User-supplied activity strings are scrubbed via `sanitizeActivity`:
     - Email addresses are masked to `[REDACTED_EMAIL]`.
     - Sensitive token / secret strings are stripped.
3. **Multi-Device / Multi-Tab Synchronization:**
   - A single user opening multiple tabs or devices is deduplicated into exactly 1 presence record in the public roster.
   - Disconnecting one tab does not evict the collaborator if another tab is still connected (`wasLastSocketForUser`).
4. **Audited in Suite 31 (Sections 8, 20):** Public roster omits emails, activity sanitization masks addresses, and multi-device presences deduplicate cleanly.

---

## 10. AI Council Sensitive-Data Defense Architecture

Multi-agent deliberation generates analytical reasoning, prompts, and tool calls. CAUSECHAIN strictly gates real-time broadcasts:

1. **Safe Metadata Contract (`SafeAiCouncilPayload`):**
   - Real-time broadcasts over WebSockets project only approved high-level lifecycle fields:
     - `sessionId`, `stage`, `agent`, `agentRole`, `status`, `durationMs`, `consensusScore`, `timestamp`.
2. **Strict Exclusions:**
   - System prompts and prompt templates are strictly omitted.
   - Chain-of-thought and internal scratchpads are never broadcast over WebSockets.
   - Raw evidence text contents and uploaded document binaries are strictly excluded.
   - Google Gemini API credentials and secrets are scrubbed via `redactSensitiveData`.
3. **Project Room Boundaries:**
   - AI Council events are emitted strictly to `project:${projectId}` room. Non-members cannot intercept telemetry.
4. **Audited in Suite 31 (Sections 7, 21):** Verified that prompts, API keys, and raw evidence are strictly absent from WebSocket broadcasts while lifecycle milestones are delivered in real time.

---

## 11. Event Cursor Bounds, Retention Recovery & Sync Invariants

When clients reconnect and request missed events via `events:sync`:
1. **Future Cursors (`sinceSeq > latestSeq`):**
   - Handled safely by returning `{ events: [], requiresFullSync: false }` rather than crashing or returning arbitrary data.
2. **Negative Cursors (`sinceSeq < 0`):**
   - Normalized safely to 0 without database query errors; if history has been pruned, flags `requiresFullSync: true`.
3. **Retention Boundary Detection (`sinceSeq + 1 < earliestSeq`):**
   - When a client reconnects with `sinceSeq = 100` and the earliest retained event is `seq = 200`, the server detects that intermediate events (101..199) were pruned.
   - Strictly returns `requiresFullSync: true`, preventing clients from silently treating incomplete history as complete.
   - Cursors immediately before earliest retained sequence (`sinceSeq = 199`) or equal (`sinceSeq = 200`) correctly return contiguous history with `requiresFullSync: false`.
4. **Sequence Gap Detection During Sync:**
   - Detects gaps between `sinceSeq` and `events[0]` or internal jumps in the sequence list, returning `requiresFullSync: true` to prevent incomplete ingestion.
5. **Large Gaps ($> 500$ events):**
   - Deterministically triggers `{ requiresFullSync: true }` prompting a full dataset refresh.
6. **Audited in Suite 31 (Sections 11, 21):** Invalid, future, negative, predating, and boundary cursors pass deterministic recovery contracts.

---

## 12. Deployment Topology Security Bounds & At-Least-Once Delivery

### 12.1 Process-Local Security Boundaries
- **Single-Instance Invariant:** Active socket severance (`revokeUserSessions`) and ephemeral presence registries (`PresenceService`) execute strictly within the local Node.js process memory.
- **Limitation:** In a multi-process or clustered deployment, revoking a session on Instance A does not sever sockets connected to Instance B without a distributed message bus. Multi-instance deployment requires `@socket.io/redis-adapter` and sticky load balancing.

### 12.2 Durable At-Least-Once Delivery Contract
- **No False Claims of Exactly-Once Network Delivery:** The transactional outbox guarantees durable at-least-once publication. If a server process terminates after emitting to Socket.IO but before marking the event `PUBLISHED` in PostgreSQL, the background worker relay will re-publish the event upon recovery.
- **Client Idempotency Requirement:** Frontends and API consumers MUST deduplicate events using the stable, unique `eventId` provided in every broadcast envelope.
- **Worker Coordination via Row Locks:** Concurrent relay workers coordinate consumption using `SELECT ... FOR UPDATE SKIP LOCKED` in PostgreSQL, preventing double-processing under parallel execution.
- **Bounded Retries with Observable Alarms:** Failed relay attempts are bounded to 5 retries. On the 5th failure, the event is marked `FAILED_RELAY` and logs an observable alert (`[Realtime:Outbox:Alarm]`), preventing infinite error loops.
