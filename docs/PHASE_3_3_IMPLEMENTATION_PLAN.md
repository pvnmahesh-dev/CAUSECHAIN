# CAUSECHAIN — Phase 3.3 Staged Implementation Plan
## Authentication, JWT Rotation & Capability-Based RBAC (Hardened Review)

---

## 1. Executive Summary

This implementation plan specifies the staged engineering roadmap for **Phase 3.3: Authentication, JWT Rotation, and Capability-Based Access Control** for **CAUSECHAIN: The AI Decision Archaeologist**.

This plan incorporates all final architectural refinements:
- **Zero Web Storage Token Persistence**: Access tokens reside exclusively in module memory closures; refresh tokens reside in `HttpOnly; SameSite=Strict` cookies. Neither token is ever stored in `localStorage` or `sessionStorage`.
- **Client-Side Multi-Tab Coordination & Fallbacks**: Web Locks API (`navigator.locks`) with automatic browser crash release, supplemented by in-memory BroadcastChannel deduplication.
- **Single-Transaction Atomic CAS Rotation**: One PostgreSQL transaction atomically marks the old token revoked and inserts its child, guaranteeing that database failure or rollback leaves the old token valid and unrevoked.
- **Strict Zero-Tolerance Server-Side Reuse Detection**: Immediate family-wide revocation upon receipt of any revoked token. Zero reliance on insecure server-side grace windows.
- **Explicit Capability-Based RBAC**: Replaces simplistic linear rank assumptions with granular, orthogonal capability checks.
- **Separation of Project Ownership & Membership**: `Project.ownerId` confirmed existing in current Prisma schema; atomic ownership transfer protocol; inviolable invariant preventing removal of the final active Supervisor.
- **Mandatory Query Scoping**: Every project resource query explicitly joins `project_members` to eliminate horizontal privilege escalation.

---

## 2. Kalvium Concept Mapping to CAUSECHAIN Implementation

| Kalvium Concept | CAUSECHAIN Architectural Implementation | Concrete Target |
| :--- | :--- | :--- |
| **Password Hashing & Cryptography** | NIST SP 800-63B password policy. Argon2id (64MB RAM, 3 iterations) with Bcrypt (cost 12) fallback. Zero plaintext passwords in memory or database. | `backend/src/utils/password.ts`<br/>`backend/src/repositories/user.repository.ts` |
| **JWT Issuance & Verification** | Stateless 15-minute access tokens signed with HMAC-SHA256 (`HS256`). Cryptographic signature verification, immutable identity claims (`sub`, `email`, `globalRole`), live expiration. | `backend/src/utils/jwt.ts`<br/>`backend/src/middleware/authenticate.ts` |
| **Relational Database Concurrency (CAS)** | Single-transaction Compare-And-Swap refresh token rotation (`UPDATE ... WHERE token_hash = :hash AND revoked = false RETURNING ...`) in PostgreSQL ACID storage. Zero-Redis design. | `backend/src/repositories/refreshToken.repository.ts` |
| **Client-Side Distributed Coordination** | Web Locks API (`navigator.locks`) with BroadcastChannel deduplication across browser tabs to eliminate race conditions without server grace windows. Zero web storage tokens. | `frontend/src/lib/auth/tokenRefreshCoordinator.ts` |
| **Role-Based Access Control (RBAC)** | Granular, orthogonal capability-based authorization matrix enforcing project roles (**Supervisor**, **Dispatcher**, **Responder**, **Reporter**) evaluated live on each request. | `backend/src/middleware/authorizeProject.ts`<br/>`docs/RBAC_PERMISSION_MATRIX.md` |
| **Express Middleware Pipeline** | Composable request pipeline: Bearer token verification, live user active-state checks, cookie parsing, IP rate limiting, CSRF origin checks, and capability guards. | `backend/src/middleware/authenticate.ts`<br/>`backend/src/middleware/rateLimiter.ts`<br/>`backend/src/middleware/csrfGuard.ts` |
| **RESTful API Design & HTTP Status Codes** | Strict semantic HTTP status codes (`200 OK`, `201 Created`, `400 Bad Request`, `401 Unauthorized`, `403 Forbidden`, `404 Not Found`, `409 Conflict`, `429 Too Many Requests`). | `backend/src/controllers/auth.controller.ts`<br/>`backend/src/routes/auth.routes.ts` |
| **Data Scoping & Query Isolation** | Mandatory explicit joins on `project_members` across all resource queries (decisions, evidence, reviews) to prevent horizontal privilege escalation. | `backend/src/repositories/*.ts` |
| **Environment & Secrets Management** | Zero hardcoded credentials. `JWT_SECRET`, `JWT_EXPIRES_IN`, `REFRESH_TOKEN_EXPIRES_IN`, `CORS_ORIGIN`, and database URLs managed strictly via environment variables. | `backend/src/config/env.ts`<br/>`backend/.env.example` |
| **Automated Testing & Security Verification** | 16 comprehensive automated test cases validating authentication, token rotation, replay attacks, concurrent tabs, lost responses, and role matrix boundaries. | `backend/src/tests/verifyAuthLayer.ts` |

---

## 3. Database Schema Evaluation & Implementation Safety

### 3.1 Inspection of Existing Models (`backend/prisma/schema.prisma`)
1. **`User` Model**:
   - `id`: UUID (PK)
   - `email`: VarChar(255) Unique
   - `passwordHash`: VarChar(255)
   - `name`: VarChar(100)
   - `role`: `UserRole` (`ADMIN`, `ARCHITECT`, `REVIEWER`, `VIEWER`)
   - `isActive`: Boolean
2. **`RefreshToken` Model**:
   - `id`: UUID (PK)
   - `tokenHash`: VarChar(64) Unique (SHA-256 digest)
   - `userId`: UUID (FK to `User.id` with `onDelete: Cascade`)
   - `familyId`: UUID (Token lineage tracking)
   - `revoked`: Boolean
   - `replacedBy`: UUID Nullable (Pointer to child token)
   - `expiresAt`: Timestamptz
   - `createdAt`, `updatedAt`: Timestamptz
3. **`Project` Model**:
   - `id`: UUID (PK)
   - `slug`: VarChar(100) Unique
   - `name`: VarChar(150)
   - `ownerId`: UUID (FK to `User.id` with `onDelete: Restrict`) — **CONFIRMED EXISTING**
   - `status`: `ProjectStatus`
   - `healthScore`: Int
4. **`ProjectMember` Model**:
   - `id`: UUID (PK)
   - `projectId`: UUID (FK to `Project.id`)
   - `userId`: UUID (FK to `User.id`)
   - `roleTitle`: VarChar(100) default "Contributor"
   - Composite Unique: `@@unique([projectId, userId])`

### 3.2 Exact Schema Changes Required Before Implementation
- **Mandatory Changes for Phase 3.3**:
  - **NONE (0 mandatory changes)**.
  - The existing schema fully provides every column, index, and relationship required for:
    - User credential storage (`password_hash`).
    - Refresh token persistence with family lineage tracking (`family_id`, `token_hash`, `revoked`, `replaced_by`).
    - Project ownership verification (`owner_id` on `projects`).
    - Project membership and operational role assignment (`project_members`).
  - No database migrations or schema modifications are required prior to starting Phase 3.3 backend implementation.
- **Optional Future Enhancements (Phase 3.3.2)**:
  - Add strongly-typed `enum ProjectRole { SUPERVISOR, DISPATCHER, RESPONDER, REPORTER }`.
  - Add `role ProjectRole @default(RESPONDER)` to `ProjectMember`.
  - Add composite index `@@index([projectId, role])`.
  - This enhancement adds database-level constraint enforcement, but is not blocking for authentication functionality.

---

## 4. Staged Implementation Roadmap (8 Milestones)

```mermaid
flowchart TD
    M1["Milestone 1:<br/>Crypto & Password Utilities"] --> M2["Milestone 2:<br/>Single-Tx CAS Token Repo"]
    M2 --> M3["Milestone 3:<br/>Client Single-Flight Coord"]
    M3 --> M4["Milestone 4:<br/>Express Auth Middleware"]
    M4 --> M5["Milestone 5:<br/>Capability RBAC Guards"]
    M5 --> M6["Milestone 6:<br/>Auth Controllers & Routes"]
    M6 --> M7["Milestone 7:<br/>Service Route Integration"]
    M7 --> M8["Milestone 8:<br/>Automated Test Harness"]
```

---

### Milestone 1: Cryptographic Foundation & NIST Password Hashing
- **Goal**: Implement secure password hashing and JWT issuance utilities.
- **Tasks**:
  1. Install production dependencies in `backend`:
     - `jsonwebtoken`, `@types/jsonwebtoken`
     - `bcrypt`, `@types/bcrypt` (with optional `argon2`)
     - `cookie-parser`, `@types/cookie-parser`
     - `express-rate-limit`
  2. Implement `backend/src/utils/password.ts`:
     - NIST SP 800-63B validation (length 12-128 chars, passphrase support, banned words check).
     - `hashPassword(plainText: string): Promise<string>` using Argon2id with Bcrypt fallback.
     - `verifyPassword(hash: string, plainText: string): Promise<boolean>`.
  3. Implement `backend/src/utils/jwt.ts`:
     - `signAccessToken(payload: IdentityPayload): string` (15m expiration, immutable identity claims).
     - `verifyAccessToken(token: string): IdentityPayload`.
     - `generateRefreshToken(): { rawToken: string, tokenHash: string }`.
  4. Update `backend/src/config/env.ts` to include `jwtSecret`, `jwtExpiresIn`, `refreshTokenExpiresIn`, `corsOrigin`.

---

### Milestone 2: Single-Transaction Refresh Token Repository & CAS Rotation
- **Goal**: Implement database-backed token management with atomic single-transaction CAS rotation and strict reuse detection.
- **Tasks**:
  1. Create `backend/src/repositories/refreshToken.repository.ts`:
     - `create(data: CreateTokenData, tx?: Prisma.TransactionClient): Promise<RefreshToken>`
     - `findByHash(tokenHash: string): Promise<RefreshToken | null>`
     - `rotateTokenAtomic(incomingHash: string, newChildHash: string, expiresAt: Date): Promise<CASResult>`
     - `revokeFamily(familyId: string, tx?: Prisma.TransactionClient): Promise<number>`
     - `revokeToken(tokenHash: string): Promise<boolean>`
     - `revokeAllUserTokens(userId: string): Promise<number>`
  2. Execute CAS rotation inside a **single atomic PostgreSQL transaction**:
     ```sql
     BEGIN;
     UPDATE refresh_tokens SET revoked = true, replaced_by = :newChildId, updated_at = NOW()
     WHERE token_hash = :incomingHash AND revoked = false AND expires_at > NOW()
     RETURNING id, family_id, user_id, created_at;
     -- If rowCount === 1: check 30d ceiling, insert child token, COMMIT
     -- If rowCount === 0: investigate reuse, if revoked=true execute revokeFamily, COMMIT
     ```
  3. Verify that database failure or insert exception rolls back the transaction, leaving old token active and valid.

---

### Milestone 3: Client-Side Single-Flight Coordination Protocol & Fallbacks
- **Goal**: Implement multi-tab coordination to prevent multiple simultaneous refresh calls without web storage.
- **Tasks**:
  1. Author `frontend/src/lib/auth/tokenRefreshCoordinator.ts`:
     - In-memory closure token storage (`memoryAccessToken`).
     - Primary: Web Locks API (`navigator.locks.request('causechain_auth_refresh')`).
     - Fallback: In-memory promise mutex with BroadcastChannel message validation.
     - Zero tokens in `localStorage` or `sessionStorage`.
  2. Configure single-flight request interceptor in frontend API client.
  3. Handle `SESSION_TERMINATED` broadcast to redirect all open tabs to `/login`.

---

### Milestone 4: Express Authentication Middleware & Session Lifecycle
- **Goal**: Build request-level authentication, rate limiting, and CSRF protection.
- **Tasks**:
  1. Implement `backend/src/middleware/authenticate.ts`:
     - Extracts Bearer token from `Authorization` header.
     - Verifies JWT signature and claims.
     - Checks user active status (`SELECT is_active FROM users WHERE id = :userId`).
     - Attaches `req.user` (`id`, `email`, `name`, `globalRole`) to request context.
     - Returns `401 Unauthorized` on missing, expired, or deactivated tokens.
  2. Implement `backend/src/middleware/rateLimiter.ts`:
     - Enforces 5 failed attempts per 15 minutes per IP on `/api/auth/login`.
  3. Implement `backend/src/middleware/csrfGuard.ts`:
     - Validates `Origin` and `Referer` headers against `CORS_ORIGIN` for `/api/auth/refresh` and `/api/auth/logout`.
  4. Register `cookie-parser` in `backend/src/server.ts`.

---

### Milestone 5: Capability-Based RBAC Middleware & Governance Invariants
- **Goal**: Enforce project authorization live on each request with zero stale token caching.
- **Tasks**:
  1. Implement `backend/src/middleware/authorizeProject.ts`:
     - `requireCapability(capability: ProjectCapability)`.
     - Queries `project_members WHERE project_id = :projectId AND user_id = :userId`.
     - Checks project ownership via `project.ownerId`.
     - Enforces non-linear capability model.
  2. Implement governance invariants:
     - Enforce minimum-1 Supervisor rule on member removal and role demotion (`CANNOT_REMOVE_LAST_SUPERVISOR`).
     - Block removal of `project.ownerId` from `project_members`.
  3. Implement horizontal escalation defense:
     - Mandatory join/scoping standards for repository queries:
       `prisma.decision.findFirst({ where: { id, project: { members: { some: { userId } } } } })`.

---

### Milestone 6: Authentication & Session Controllers and API Routes
- **Goal**: Expose production `/api/auth` and `/api/projects/:id/transfer-ownership` endpoints.
- **Tasks**:
  1. Create `backend/src/controllers/auth.controller.ts`:
     - `register`: Validates NIST password, creates user, issues access token & HttpOnly cookie.
     - `login`: Verifies credentials, enforces rate limits, issues tokens.
     - `refresh`: Executes single-transaction CAS, returns new access token & cookie.
     - `logout`: Revokes current token, clears cookie (`Max-Age=0`).
     - `logoutAll`: Revokes all tokens for user across all devices, clears cookie.
     - `changePassword`: Verifies current password, updates hash, revokes existing sessions.
     - `me`: Returns authenticated profile, global role, and active project memberships.
  2. Implement ownership transfer in `backend/src/controllers/project.controller.ts`:
     - `transferOwnership`: Single ACID transaction updating `ownerId` and ensuring target has `Supervisor` role.
  3. Create `backend/src/routes/auth.routes.ts` and mount at `/api/auth` in `backend/src/routes/index.ts`.

---

### Milestone 7: Service Route Integration & Schema Review
- **Goal**: Connect authenticated identity to existing backend services.
- **Tasks**:
  1. Update `backend/src/routes/evidence.routes.ts` and `evidence.controller.ts`:
     - Replace mock user context with `req.user`.
     - Enforce `requireCapability('EVIDENCE_UPLOAD')` on evidence upload and linking.
  2. Update decision and project routes with capability checks.
  3. Document final schema review and prepare Phase 3.3.2 migration scripts.

---

### Milestone 8: Comprehensive Automated Verification Suite
- **Goal**: Validate the entire authentication, CAS rotation, and capability matrix under deterministic automated tests.
- **Tasks**:
  1. Create `backend/src/tests/verifyAuthLayer.ts`.
  2. Execute all 16 acceptance test cases.
  3. Integrate into unified `npm run test:db` runner (preserving all 81 existing passing tests).

---

## 5. Detailed Acceptance Test Cases (16 Required Scenarios)

The test suite in `backend/src/tests/verifyAuthLayer.ts` must execute and pass the following 16 test cases:

```typescript
/**
 * Phase 3.3 Acceptance Test Suite Matrix
 */
```

### Test 1: NIST-Compliant Registration & Password Hashing
- **Scenario**: Register a user with a 14-character passphrase (`"correct horse battery staple"`).
- **Verification**: User record is created in PostgreSQL; `password_hash` is an Argon2id/Bcrypt digest (never plaintext); passwords shorter than 12 characters are rejected with `400 Bad Request`.

### Test 2: Successful Login & Credential Issuance
- **Scenario**: Send valid credentials to `POST /api/auth/login`.
- **Verification**: Returns `200 OK` with JSON `{ accessToken }` (JWT valid for 15m) and `Set-Cookie` with `refreshToken` (`HttpOnly`, `SameSite=Strict`, `Path=/api/auth`).

### Test 3: Credential Rejection & Brute-Force Rate Limiting
- **Scenario**: Send 5 consecutive requests with invalid passwords to `/api/auth/login`, followed by a 6th request.
- **Verification**: First 5 requests return `401 Unauthorized`; the 6th request returns `429 Too Many Requests` without touching PostgreSQL.

### Test 4: Stateless Protected Route Access & Token Verification
- **Scenario**: Access a protected endpoint (`GET /api/auth/me`) with (a) valid Bearer token, (b) missing Bearer token, (c) expired Bearer token, and (d) forged Bearer token.
- **Verification**: Valid token returns `200 OK` with user profile; invalid/expired/missing tokens return `401 Unauthorized`.

### Test 5: Atomic Single-Transaction CAS Rotation
- **Scenario**: Call `POST /api/auth/refresh` with a valid `refreshToken` cookie.
- **Verification**: Database updates old token to `revoked = true` and `replaced_by = childId`; new child token is created in PostgreSQL with same `family_id` inside the same transaction; client receives fresh access token and updated cookie.

### Test 6: Single-Transaction Rollback on Database Failure
- **Scenario**: Simulate database failure or constraint error during the child token insert inside the rotation transaction.
- **Verification**: Transaction rolls back cleanly; old token remains `revoked = false`; subsequent retry with old token succeeds without triggering false-positive reuse detection.

### Test 7: Client-Side Single-Flight Coordination Across Tabs
- **Scenario**: Simulate 5 concurrent browser tabs simultaneously requesting token refresh via the single-flight coordinator.
- **Verification**: Exactly 1 HTTP request is sent to `POST /api/auth/refresh`; the remaining 4 tabs receive the new access token via `BroadcastChannel`; zero concurrent server collisions occur.

### Test 8: Web Locks API Fallback Execution & Zero Storage Verification
- **Scenario**: Simulate environment lacking `navigator.locks` and assert storage state.
- **Verification**: Coordinator cleanly falls back to in-memory promise mutex and BroadcastChannel; assert `localStorage` and `sessionStorage` contain zero tokens.

### Test 9: Strict Server-Side Replay Detection & Family Revocation
- **Scenario**: Perform valid rotation ($T_0 \to T_1$). Then, present already-revoked token $T_0$ to `POST /api/auth/refresh`.
- **Verification**: Server immediately detects reuse, executes `UPDATE refresh_tokens SET revoked = true WHERE family_id = :familyId`, emits security alert, clears cookie, and returns `401 Unauthorized`. Subsequent attempts with $T_1$ fail because the entire family is revoked.

### Test 10: Tab Crash & Lost Rotation Response Fail-Closed Recovery
- **Scenario**: Tab crashes or disconnects after server commits rotation ($T_0 \to T_1$); tab reopens holding $T_0$ and attempts refresh.
- **Verification**: Server fails closed: does NOT disclose $T_1$; revokes token family; client cleanly redirects to `/login` for primary credential re-entry.

### Test 11: Dual Expiration Enforcement (Sliding Inactivity vs Absolute Ceiling)
- **Scenario**: (a) Rotate token after 8 days of inactivity (sliding expiry exceeded). (b) Rotate token whose family root was created 31 days ago (absolute ceiling exceeded).
- **Verification**: Both scenarios return `401 Unauthorized`, reject rotation, and require primary credential login.

### Test 12: Explicit Non-Linear Capability Enforcement
- **Scenario**:
  (a) Supervisor attempts to approve an ADR review without being in `decision_reviewers`: rejected with `403 Forbidden`.
  (b) Dispatcher attempts to add a member to the project: rejected with `403 Forbidden`.
  (c) Responder attempts to dispatch AI Council deliberation: rejected with `403 Forbidden`.
- **Verification**: Permissions follow explicit capability requirements rather than naive linear inheritance.

### Test 13: Inviolable Protection of Final Project Supervisor
- **Scenario**: Project has only 1 active Supervisor.
  (a) Attempt to remove the Supervisor via `DELETE /api/projects/:id/members/:userId`.
  (b) Attempt to demote the Supervisor to Responder via `PUT /api/projects/:id/members/:userId/role`.
- **Verification**: Both operations are aborted with `409 Conflict (CANNOT_REMOVE_LAST_SUPERVISOR)`. After adding a 2nd Supervisor, removal of the 1st succeeds cleanly.

### Test 14: Atomic Project Ownership Transfer
- **Scenario**: Current owner invokes `POST /api/projects/:id/transfer-ownership` specifying a project Responder as the new owner.
- **Verification**: Single ACID transaction updates `project.ownerId = newOwnerId` and elevates the new owner's role to `Supervisor`; former owner remains a project member; non-owners attempting transfer receive `403 Forbidden`.

### Test 15: Mandatory Query Scoping & Horizontal Escalation Defense
- **Scenario**: User A (member of Project 1 only) attempts to fetch decision details belonging to Project 2 via `GET /api/decisions/:id`.
- **Verification**: Database query scoping (`project.members.some.userId`) finds no match; returns `403 Forbidden` / `404 Not Found`. Cross-project data leak is blocked.

### Test 16: Immediate Permission Revocation & Session Lifecycles
- **Scenario**:
  (a) Remove member from project: next project query immediately returns `403 Forbidden`.
  (b) Call `POST /api/auth/logout`: single session revoked.
  (c) Call `POST /api/auth/logout-all`: all sessions across all devices revoked.
  (d) Change password: all previous sessions revoked, new session issued.
- **Verification**: All revocation events take effect immediately on the very next HTTP request without delay.

---

## 6. Execution Safeguards & Approval Gate

Prior to executing implementation code in Phase 3.3.2:
1. **Explicit User Approval**: No implementation code, dependencies, or database migrations will be executed until the user explicitly reviews and approves this revised plan.
2. **Preservation of Existing State**: All 81 passing database and hybrid storage tests (`npm run test:db`) and root `npm run dev` orchestration must remain 100% operational throughout Phase 3.3.2.
