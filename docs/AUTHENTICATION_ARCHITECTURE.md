# CAUSECHAIN — Authentication & Session Management Architecture
## Phase 3.3 Architecture Specification (Hardened Production Review)

---

## 1. Executive Summary

This document specifies the production authentication, session management, and credential lifecycle architecture for **CAUSECHAIN: The AI Decision Archaeologist**.

The design enforces:
1. **Stateless Short-Lived Access Tokens**: 15-minute JSON Web Tokens (JWT) signed with HMAC-SHA256 (`HS256`), containing strictly immutable identity claims.
2. **Cryptographically Secure Refresh Tokens**: 256-bit entropy random tokens stored in PostgreSQL exclusively as SHA-256 digests (`token_hash`).
3. **Single-Transaction Atomic CAS Rotation**: One atomic PostgreSQL transaction that conditionally consumes the old refresh token and creates its replacement, guaranteeing that database failure or rollback leaves the old token valid and unrevoked.
4. **Client-Side Multi-Tab Coordination & Fallbacks**: Cross-tab refresh deduplication via standard Web Locks API (`navigator.locks`) with automatic crash reclamation, supported by in-memory BroadcastChannel coordination fallback.
5. **Zero Web Storage Token Persistence**: Access tokens are held **strictly in-memory** (module closure). Refresh tokens exist **strictly in HttpOnly cookies**. Neither token type is ever stored in `localStorage` or `sessionStorage`.
6. **Strict Zero-Tolerance Server-Side Reuse Detection**: Immediate family-wide revocation upon receipt of any revoked token. Zero reliance on insecure server-side grace windows.
7. **Dual Session Expiration Model**: 7-day sliding inactivity expiration coupled with an absolute 30-day session ceiling from initial creation.
8. **NIST SP 800-63B Password Policy**: Length-based (12-128 chars), full Unicode/passphrase support, breached password checks, zero arbitrary composition rules.
9. **Origin-Validated Cookie Security & CSRF Defense**: `HttpOnly`, `SameSite=Strict`, `Path=/api/auth`, with strict `Origin`/`Referer` header validation against `CORS_ORIGIN`.
10. **Zero-Redis Architecture**: Full session state and token lineage maintained in PostgreSQL 16 ACID storage.

---

## 2. Browser Refresh Coordination Architecture

### 2.1 Multi-Tab Coordination Protocol

When a user opens CAUSECHAIN across multiple browser tabs (e.g. Dashboard, ADR Causal Graph, AI Council), access token expiration must not trigger concurrent server requests.

```mermaid
sequenceDiagram
    autonumber
    actor Tab1 as Browser Tab 1 (Coordinator)
    actor Tab2 as Browser Tab 2 (Awaiting)
    participant LockManager as Web Locks API ('causechain_auth_refresh')
    participant BC as BroadcastChannel ('causechain_auth')
    participant Server as Express Auth Server (/api/auth/refresh)

    Note over Tab1,Tab2: Access Token Expired (15m elapsed)
    par Tab 1 requests lock
        Tab1->>LockManager: request('causechain_auth_refresh') -> ACQUIRED
    and Tab 2 requests lock
        Tab2->>LockManager: request('causechain_auth_refresh') -> QUEUED (Waiting)
    end

    Tab1->>Server: POST /api/auth/refresh (Cookie: refreshToken=T0)
    Note over Server: Atomic Single-Transaction CAS Rotation (T0 -> T1)
    Server-->>Tab1: 200 OK { accessToken: A1 }<br/>Set-Cookie: refreshToken=T1
    Note over Tab1: In-Memory Token Updated (memoryAccessToken = A1)
    Tab1->>BC: postMessage({ type: 'REFRESH_SUCCESS', accessToken: A1, timestamp: Date.now() })
    Tab1->>LockManager: Release lock

    Note over Tab2: Tab 2 wakes up from Lock queue / receives BC message
    BC-->>Tab2: onmessage({ type: 'REFRESH_SUCCESS', accessToken: A1 })
    Note over Tab2: Tab 2 validates message & updates memoryAccessToken = A1<br/>SKIPS HTTP CALL TO /api/auth/refresh!
```

---

### 2.2 Web Locks API Fallback Implementation

Where the Web Locks API is unavailable (legacy browsers or constrained environments), the coordinator falls back to an **In-Memory Promise Mutex + BroadcastChannel Leader Negotiation**:

```typescript
/**
 * Location: frontend/src/lib/auth/tokenRefreshCoordinator.ts
 * In-Memory Access Token Storage & Multi-Tab Refresh Coordinator
 */

// Access token is held ONLY in private module memory (never in localStorage or sessionStorage)
let memoryAccessToken: string | null = null;
let inFlightRefreshPromise: Promise<string> | null = null;

const authChannel = typeof window !== 'undefined' && typeof BroadcastChannel !== 'undefined'
  ? new BroadcastChannel('causechain_auth')
  : null;

// Validate incoming BroadcastChannel messages strictly
if (authChannel) {
  authChannel.onmessage = (event: MessageEvent) => {
    const data = event.data;
    if (!data || typeof data !== 'object') return;

    if (data.type === 'REFRESH_SUCCESS') {
      // Validate schema and token format
      if (
        typeof data.accessToken === 'string' &&
        data.accessToken.split('.').length === 3 &&
        typeof data.timestamp === 'number' &&
        Math.abs(Date.now() - data.timestamp) < 10000 // Reject stale broadcasts (>10s)
      ) {
        memoryAccessToken = data.accessToken;
      }
    } else if (data.type === 'SESSION_TERMINATED') {
      memoryAccessToken = null;
      window.location.href = '/login?reason=session_expired';
    }
  };
}

export async function getValidAccessToken(): Promise<string> {
  if (memoryAccessToken && !isTokenExpired(memoryAccessToken)) {
    return memoryAccessToken;
  }

  // Deduplicate within the same browser tab
  if (inFlightRefreshPromise) {
    return inFlightRefreshPromise;
  }

  // 1. Primary Strategy: Web Locks API (Chrome 69+, Firefox 96+, Safari 15.4+)
  if (typeof navigator !== 'undefined' && 'locks' in navigator) {
    inFlightRefreshPromise = navigator.locks.request('causechain_auth_refresh', async () => {
      // Re-verify after acquiring lock (another tab may have refreshed while we waited)
      if (memoryAccessToken && !isTokenExpired(memoryAccessToken)) {
        return memoryAccessToken;
      }
      return executeRefreshHttp();
    }).finally(() => {
      inFlightRefreshPromise = null;
    });
    return inFlightRefreshPromise;
  }

  // 2. Secondary Fallback: In-Memory Single-Flight with BroadcastChannel synchronization
  inFlightRefreshPromise = executeRefreshHttp().finally(() => {
    inFlightRefreshPromise = null;
  });
  return inFlightRefreshPromise;
}

async function executeRefreshHttp(): Promise<string> {
  const response = await fetch('/api/auth/refresh', {
    method: 'POST',
    credentials: 'include', // Includes HttpOnly refreshToken cookie
    headers: {
      'X-Requested-With': 'XMLHttpRequest',
      'Accept': 'application/json',
    },
  });

  if (!response.ok) {
    memoryAccessToken = null;
    authChannel?.postMessage({
      type: 'SESSION_TERMINATED',
      reason: 'REFRESH_FAILED',
      timestamp: Date.now(),
    });
    throw new Error('AUTH_SESSION_EXPIRED');
  }

  const payload = await response.json();
  memoryAccessToken = payload.accessToken;

  // Broadcast to all other open tabs on the same origin
  authChannel?.postMessage({
    type: 'REFRESH_SUCCESS',
    accessToken: payload.accessToken,
    timestamp: Date.now(),
  });

  return payload.accessToken;
}

function isTokenExpired(token: string): boolean {
  try {
    const [, base64Payload] = token.split('.');
    const decoded = JSON.parse(atob(base64Payload));
    // Buffer expiration by 30 seconds to refresh proactively
    return Date.now() >= (decoded.exp * 1000) - 30000;
  } catch {
    return true;
  }
}
```

---

### 2.3 Strict Memory Storage Guarantee
- **Zero Web Storage Usage**: Neither `localStorage` nor `sessionStorage` is ever touched for tokens.
  - Putting access tokens in `localStorage` or `sessionStorage` exposes credentials to any script executing in the document (Cross-Site Scripting / XSS).
  - Putting refresh tokens in web storage removes the protection of the browser's native `HttpOnly` flag.
- **In-Memory Holding**: Access tokens reside exclusively in the JavaScript closure (`memoryAccessToken`). If the user closes or reloads the tab, the in-memory variable is destroyed, and the tab silently re-authenticates via the `HttpOnly` cookie on load.

---

### 2.4 Browser-Tab Limitations & Tab Crash Handling

1. **Tab Crash or Force-Quit While Holding Web Lock**:
   - The browser engine manages Web Locks at the operating system process level.
   - If Tab 1 is killed, terminated by the OS, or closed abruptly while holding `'causechain_auth_refresh'`, the browser engine **automatically and immediately releases the lock**.
   - Tab 2 acquires the lock without deadlock.
2. **Tab Crash During In-Flight HTTP Request**:
   - If Tab 1 crashes *after* the PostgreSQL transaction commits on the server ($T_0 \to T_1$), but *before* the response reaches Tab 1:
     - The browser cookie jar never received the new $T_1$ cookie; it still holds $T_0$.
     - When Tab 2 acquires the released lock, it sends $T_0$ to `/api/auth/refresh`.
     - The server identifies that $T_0$ was already consumed (`revoked = true`).
     - **Fail-Closed Security**: The server cannot distinguish between a dropped connection/crashed tab and an attacker replaying an intercepted token. The server immediately revokes the token family and returns `401 Unauthorized`.
     - All tabs receive `SESSION_TERMINATED` and redirect cleanly to `/login`.
     - This fail-closed behavior ensures that compromised tokens cannot be silently replayed under the guise of crash recovery.
3. **BroadcastChannel Scope & Limitations**:
   - `BroadcastChannel` is strictly scoped to the same origin (`protocol://domain:port`). Cross-origin frames or external sites cannot eavesdrop or inject messages.
   - Broadcast messages are fire-and-forget. If a background tab is throttled or suspended by the OS, it will simply miss the broadcast. Upon waking up, the suspended tab inspects its local in-memory token, detects expiration, acquires the lock, and executes a fresh rotation cleanly.

---

## 3. Atomic Single-Transaction Token Rotation

### 3.1 Single PostgreSQL Transaction Specification

Token rotation is executed within a **single atomic PostgreSQL transaction** using Compare-And-Swap (CAS):

```sql
BEGIN TRANSACTION ISOLATION LEVEL READ COMMITTED;

-- Step 1: Atomic CAS Conditional Consumption
UPDATE refresh_tokens
SET revoked = true, 
    replaced_by = :newChildId, 
    updated_at = NOW()
WHERE token_hash = :incomingHash 
  AND revoked = false 
  AND expires_at > NOW()
RETURNING id, family_id, user_id, created_at;

-- Evaluation in Application Logic:
-- CASE A: rowCount === 1 (Rotation Succeeded)
-- 1. Check absolute session ceiling:
--    IF NOW() > created_at + INTERVAL '30 days' THEN
--        UPDATE refresh_tokens SET revoked = true WHERE family_id = :familyId;
--        COMMIT;
--        RETURN { status: 'SESSION_MAX_CEILING_REACHED' };
--    END IF;
-- 2. Insert newly minted child token:
INSERT INTO refresh_tokens (
  id, token_hash, user_id, family_id, expires_at, created_at, updated_at, revoked
) VALUES (
  :newChildId, :newChildHash, :userId, :familyId, NOW() + INTERVAL '7 days', NOW(), NOW(), false
);
COMMIT;
-- RETURN { status: 'ROTATED', userId, familyId };

-- CASE B: rowCount === 0 (Contender or Replay Attack)
-- Step 2: Immediate Reuse / Expiry Investigation
SELECT id, family_id, user_id, revoked, expires_at 
FROM refresh_tokens 
WHERE token_hash = :incomingHash;

-- IF record exists AND revoked = true THEN
--    REPLAY ATTACK DETECTED!
UPDATE refresh_tokens 
SET revoked = true, updated_at = NOW() 
WHERE family_id = :familyId;
COMMIT;
--    EMIT SECURITY_ALERT_REFRESH_TOKEN_REUSE_DETECTED
--    RETURN { status: 'REUSE_DETECTED' };
-- ELSE
COMMIT;
--    RETURN { status: 'INVALID_OR_EXPIRED' };
-- END IF;
```

---

### 3.2 Concurrency & Row-Level Locking Behavior

Under PostgreSQL's default `READ COMMITTED` isolation level:
1. When two concurrent requests (Request A and Request B) present the same valid token hash `:incomingHash`:
   - Both execute `UPDATE refresh_tokens SET ... WHERE token_hash = :incomingHash AND revoked = false`.
   - PostgreSQL places an **exclusive row lock** on the matching row for Request A.
   - Request B blocks at the database level awaiting Request A's transaction resolution.
2. When Request A commits:
   - Request A's update successfully modifies the row (`rowCount = 1`) and inserts child token $T_1$.
   - The row lock is released.
3. Request B unblocks and re-evaluates its `WHERE` clause:
   - Because Request A set `revoked = true`, the condition `revoked = false` is now FALSE.
   - Request B's update modifies 0 rows (`rowCount = 0`).
4. Request B proceeds to Step 2, detects that the token was already consumed (`revoked === true`), immediately triggers family-wide revocation, and logs a security alert.
5. This row-level lock serialization eliminates race conditions **without distributed locks or external caching systems (Zero-Redis)**.

---

### 3.3 Transaction Rollback & Database Failure Safety

A major failure risk in multi-step token rotation is an orphaned state (where an old token is marked revoked, but database connection drops before the replacement is saved).

CAUSECHAIN's single-transaction pattern eliminates this risk:
- **Atomicity Guarantee**: If PostgreSQL crashes, the database host fails, or the insert of `:newChildId` fails (e.g. constraint violation):
  - The transaction is **rolled back entirely**.
  - The old token $T_0$ remains `revoked = false`!
  - No child token is created.
  - The client receives an HTTP 500 error.
  - On a subsequent retry by the client, $T_0$ is still completely valid. The retry succeeds without triggering a false-positive replay alert.

---

### 3.4 Token-Family Lineage & Revocation Scenarios

```mermaid
flowchart LR
    Root["T0 (Root Token)<br/>family_id: F1<br/>created_at: Day 0"] -->|Rotated| T1["T1 (Child Token)<br/>family_id: F1<br/>replaced_by: T2"]
    T1 -->|Rotated| T2["T2 (Active Token)<br/>family_id: F1<br/>revoked: false"]
    
    Replay["Adversary Replays T0"] -.->|Reuse Alert!| RevokeAll["UPDATE refresh_tokens<br/>SET revoked = true<br/>WHERE family_id = F1"]
    RevokeAll --> Terminate["T0, T1, T2 All Inactive<br/>All Sessions Terminated"]
```

#### Revocation Scenarios:
1. **Single Session Logout (`POST /api/auth/logout`)**:
   - The client presents its current refresh token.
   - The server marks the token and its direct replacement chain as `revoked = true`.
   - Clears cookie (`Max-Age=0`). Other active devices (e.g., mobile session on family $F_2$) are completely unaffected.
2. **All-Sessions Logout (`POST /api/auth/logout-all`)**:
   - Atomically executes:
     `UPDATE refresh_tokens SET revoked = true, updated_at = NOW() WHERE user_id = :userId AND revoked = false;`
   - Revokes all token families for that user across all devices.
3. **Password Change (`POST /api/auth/change-password`)**:
   - Verifies existing password, hashes new password via Argon2id.
   - Atomically updates password and revokes all refresh tokens:
     ```sql
     UPDATE refresh_tokens SET revoked = true WHERE user_id = :userId;
     ```
   - Issues a fresh session exclusively to the client making the change.

---

## 4. NIST SP 800-63B Password Specification

- **Length Requirement**: Minimum 12 characters, maximum 128 characters.
- **Passphrase Friendly**: Full UTF-8 support; spaces and multi-word phrases explicitly encouraged.
- **Composition Rules Abolished**: No mandatory uppercase, lowercase, numbers, or special symbols.
- **Breached Passwords**: Checked against a blacklist of common dictionary words and exposed breached passwords.
- **Hashing**: **Argon2id** (64MB memory cost, 3 iterations, 4 parallelism) with **Bcrypt** (cost factor 12) fallback.

---

## 5. Security Acceptance Scenarios & Test Coverage

1. **Client-Side Single-Flight Deduplication**: 5 simultaneous tab refresh calls trigger exactly 1 HTTP call to `/api/auth/refresh`; 4 tabs receive access token via BroadcastChannel.
2. **Web Locks Fallback Execution**: When `navigator.locks` is null, coordinator falls back cleanly to in-memory promise mutex and BroadcastChannel without error.
3. **Zero Storage Inspection**: Assert `localStorage` and `sessionStorage` contain zero authentication tokens or session keys at all times.
4. **Concurrent Server CAS Collision**: Two simultaneous HTTP refresh requests with the same token execute on server; exactly one succeeds (`ROTATED`), the second triggers reuse detection (`REUSE_DETECTED`) and invalidates the family.
5. **Atomic Transaction Rollback**: Simulated DB failure during child token insert cleanly rolls back CAS update; old token remains active and unrevoked.
6. **Tab Crash Fail-Closed Recovery**: Tab crashes mid-flight after server commits rotation; subsequent presentation of old token fails closed with 401, requiring clean re-login.
7. **Absolute Session Ceiling**: After 30 days of continuous rotation, the next rotation request is rejected, forcing primary credential re-entry.
