# CAUSECHAIN — Phase 5.3.6 Architecture Specification
## Google OAuth 2.0 & Identity Federation Subsystem

**Platform:** CAUSECHAIN — The AI Decision Archaeologist\
**Phase:** 5.3.6 (Google OAuth 2.0 & Identity Federation)\
**Date:** November 23, 2026\
**Auditor / Engineer:** Antigravity (Google DeepMind Agent)\
**Security Standard:** RFC 7636 (PKCE S256), OpenID Connect Core 1.0, NIST SP 800-63B\

---

## 1. Architectural Overview & Design Philosophy

CAUSECHAIN Phase 5.3.6 extends the existing enterprise authentication architecture with modern **Google OAuth 2.0 and OpenID Connect (OIDC) identity federation**, maintaining strict adherence to enterprise security invariants, cryptographic data protection, and Zero Trust access control.

Rather than implementing a disjoint secondary authentication system or relying on heavy third-party authentication abstractions that obscure token flow, Phase 5.3.6 integrates directly into CAUSECHAIN's existing session architecture:
1. **Stateless Authorization Code Flow with PKCE (RFC 7636):** Mandates `code_challenge_method=S256` for all transactions to neutralize authorization code interception attacks.
2. **PostgreSQL-Persisted OAuth Transaction Lifecycle:** Short-lived authorization states, nonces, and encrypted PKCE code verifiers are stored in a dedicated PostgreSQL table (`oauth_transactions`), completely eliminating any requirement for Redis or sticky sessions.
3. **AES-256-GCM Encryption at Rest:** PKCE code verifiers are encrypted at rest using AES-256-GCM before database insertion and decrypted only at token exchange time.
4. **Subject Identifier (`sub`) Federation:** Identity federation binds accounts strictly to Google's immutable, unique subject identifier (`sub`), never relying on mutable email addresses for identity resolution.
5. **Anti-Auto-Link Collision & Zero Enumeration Defense:** Prevents pre-account takeover attacks. If an incoming verified Google email matches an existing local password user, silent automatic linking is strictly prohibited; the service returns generic HTTP 401 `OAUTH_AUTH_FAILED` with zero account enumeration leakage (preventing attackers from discovering whether an account or password exists), while server logs capture full diagnostic context. The legitimate user must authenticate with their primary credentials and link Google explicitly in Settings.
6. **Primary Authentication Unlinking Safeguards:** A user is prevented from unlinking their Google identity if they have no configured password and no other active authentication credentials, preventing account lockout.
7. **Unified Token Issuance:** Upon successful identity verification, the subsystem mints standard CAUSECHAIN short-lived in-memory access tokens (15m, signed with HMAC-SHA256) and sets a cryptographically secure HttpOnly, `SameSite=Strict` refresh token cookie handled by existing compare-and-set (CAS) token rotation.

---

## 2. Cryptographic Protocols & Security Invariants

### 2.1 PKCE S256 (RFC 7636)
- **Code Verifier:** Generated using a cryptographically secure pseudorandom number generator (`crypto.randomBytes(64)`), base64url-encoded to produce an 86-character high-entropy string strictly compliant with RFC 7636 section 4.1 ($43 \le \text{length} \le 128$).
- **Code Challenge:** Calculated as `BASE64URL(SHA256(ASCII(code_verifier)))`.
- **Code Challenge Method:** Strictly enforced as `S256`. Plain PKCE (`method=plain`) is completely rejected.

### 2.2 State & Nonce Generation
- **State Token:** 256-bit CSPRNG hex string (`crypto.randomBytes(32).toString('hex')`).
- **State Indexing:** The state token sent to Google is indexed in PostgreSQL by its SHA-256 hex digest (`hashOAuthState`), ensuring fast unique lookups without storing raw unhashed state values in query paths.
- **Nonce:** 256-bit CSPRNG hex string bound to the authorization transaction and verified against the `nonce` claim in Google's returned ID token to prevent replay and cross-session injection attacks.
- **Mandatory Non-Nullable Nonce Invariant:** In `schema.prisma` (`nonce String @db.VarChar(128)`), `migration.sql` (`"nonce" VARCHAR(128) NOT NULL`), and the live PostgreSQL catalog (`is_nullable = NO`), `nonce` is strictly non-nullable. Nonces are mandatory for all transactions.
- **Mandatory Fail-Closed Nonce Validation:** Nonces are strictly mandatory for all authorization transactions. Across both login and account-linking flows:
  - Missing expected transaction nonce fails closed (`OAuthInvalidTokenError`).
  - Missing ID token nonce claim fails closed (`OAuthInvalidTokenError`).
  - Mismatched nonce fails closed (`OAuthInvalidTokenError`).
  - Verification succeeds exclusively when `idToken.nonce === transaction.nonce`.

### 2.3 AES-256-GCM Encryption at Rest
- To prevent database read compromise from exposing active PKCE code verifiers, verifiers are encrypted before persistence in PostgreSQL.
- **Cipher:** `aes-256-gcm`
- **Key Derivation:** SHA-256 hash of `OAUTH_TRANSACTION_SECRET` (derived 32-byte key).
- **IV:** Unique 96-bit (12-byte) random initialization vector per transaction.
- **Authentication Tag:** 128-bit (16-byte) GCM authentication tag appended to the ciphertext (`iv:tag:ciphertext`). Any modification to the ciphertext or IV causes decryption to fail closed.

### 2.4 Open-Redirect Defenses
- The `appRedirectUrl` parameter accepts the user's intended post-login destination (e.g., `/settings`, `/decisions/uuid`).
- **Strict Normalization:**
  - Protocol-relative URLs (e.g., `//attacker.com`) and backslash evasion attempts (e.g., `/\\attacker.com`) are immediately neutralized and defaulted to `/dashboard`.
  - Absolute URLs are validated against `ALLOWED_FRONTEND_ORIGINS`. If the origin matches, the pathname and search query are safely extracted. If the origin is unapproved or untrusted, it is rejected and safely defaulted to `/dashboard`.
  - Relative paths without leading forward slashes or invalid URL syntax safely fallback to `/dashboard`.

---

## 3. Database Schema Extensions

The relational schema is extended via an idempotent Prisma migration (`20261123100000_add_google_oauth_federated_identity`):

```prisma
// Modified User Model
model User {
  id                  String              @id @default(uuid()) @db.Uuid
  email               String              @unique
  name                String
  passwordHash        String?             @map("password_hash") // Nullable for OAuth-only users
  role                UserRole            @default(VIEWER)
  isActive            Boolean             @default(true) @map("is_active")
  createdAt           DateTime            @default(now()) @map("created_at")
  updatedAt           DateTime            @updatedAt @map("updated_at")

  // Relations
  refreshTokens       RefreshToken[]
  projectMembers      ProjectMember[]
  auditLogs           AuditLog[]
  federatedIdentities FederatedIdentity[] // 1:N Federated Identities

  @@map("users")
}

// Federated Identity Mapping Table
model FederatedIdentity {
  id              String            @id @default(uuid()) @db.Uuid
  userId          String            @map("user_id") @db.Uuid
  provider        AuthProvider      @default(GOOGLE)
  providerSubject String            @map("provider_subject") // Google's immutable 'sub' claim
  providerEmail   String            @map("provider_email")
  emailVerified   Boolean           @default(false) @map("email_verified")
  createdAt       DateTime          @default(now()) @map("created_at")
  updatedAt       DateTime          @updatedAt @map("updated_at")

  user            User              @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([provider, providerSubject])
  @@index([userId])
  @@index([provider, providerEmail])
  @@map("federated_identities")
}

// Ephemeral OAuth Transaction Table
model OAuthTransaction {
  id                    String            @id @default(uuid()) @db.Uuid
  stateHash             String            @unique @map("state_hash") // Deterministic SHA-256 for fast indexing
  nonce                 String
  codeVerifierEncrypted String            @map("code_verifier_encrypted") // AES-256-GCM ciphertext
  provider              AuthProvider      @default(GOOGLE)
  targetUserId          String?           @map("target_user_id") @db.Uuid // Non-null only for authenticated linking
  redirectUri           String            @map("redirect_uri") // OAuth callback URI
  appRedirectUrl        String?           @map("app_redirect_url") // Post-auth client destination
  consumed              Boolean           @default(false)
  expiresAt             DateTime          @map("expires_at")
  createdAt             DateTime          @default(now()) @map("created_at")
  updatedAt             DateTime          @updatedAt @map("updated_at")

  @@index([expiresAt])
  @@map("oauth_transactions")
}
```

---

## 4. End-to-End Authentication & Linking Workflows

```mermaid
sequenceDiagram
    autonumber
    actor User as Client Browser
    participant FE as Frontend (/login or /settings)
    participant BE as Backend (/api/auth)
    participant DB as PostgreSQL
    participant Google as Google Identity Services

    Note over User,Google: Phase 1: Authorization Initiation (PKCE S256)
    User->>FE: Click "Continue with Google"
    FE->>BE: GET /api/auth/google?redirect=/dashboard
    BE->>BE: Generate PKCE (verifier, S256 challenge)
    BE->>BE: Generate state (32B) & nonce (32B)
    BE->>BE: Encrypt verifier with AES-256-GCM
    BE->>DB: INSERT into oauth_transactions (stateHash, nonce, encryptedVerifier, expiresAt: 10m)
    BE-->>FE: Return { authUrl: "https://accounts.google.com/o/oauth2/v2/auth?..." }
    FE->>Google: Redirect browser to Google Consent Screen

    Note over User,Google: Phase 2: Callback & ID Token Verification
    Google->>User: User consents & authenticates
    Google-->>FE: Redirect /auth/callback?code=AUTH_CODE&state=STATE
    FE->>BE: GET /api/auth/google/callback?code=AUTH_CODE&state=STATE
    BE->>DB: Atomic CAS: SELECT & UPDATE oauth_transactions SET consumed=true WHERE stateHash=SHA256(state) AND consumed=false
    alt Transaction Invalid or Already Consumed
        BE-->>FE: Reject 400 (OAuthExpiredTransactionError / OAuthReplayedTransactionError)
    end
    BE->>BE: Decrypt code_verifier with AES-256-GCM
    BE->>Google: Exchange authorization code + code_verifier for tokens
    Google-->>BE: Return { id_token, access_token }
    BE->>BE: Verify ID token cryptographic signature & claims (iss, aud, exp, nonce, email_verified)
\
    Note over BE,DB: Phase 3: Identity Resolution & Anti-Collision Defense
    BE->>DB: SELECT * FROM federated_identities WHERE provider='GOOGLE' AND provider_subject=sub
    alt Identity Already Linked
        BE->>DB: Fetch associated User
    else New Federated Identity
        BE->>DB: SELECT * FROM users WHERE email=googleEmail
        alt Email matches existing user with password
            BE-->>FE: Reject 401 (OAuthAccountLinkRequiredError: Generic auth failure, zero enumeration)
        else No existing user
            BE->>DB: INSERT into users (email, name, role='VIEWER', passwordHash=null)
            BE->>DB: INSERT into federated_identities (userId, provider='GOOGLE', providerSubject=sub, emailVerified=true)
        end
    end

    Note over BE,FE: Phase 4: Session Issuance
    BE->>BE: Mint JWT access token (15m, in-memory)
    BE->>DB: Create RefreshToken family & record
    BE-->>FE: Set-Cookie: refresh_token=... (HttpOnly, SameSite=Strict); Return { accessToken, user }
    FE->>User: Redirect to validated appRedirectUrl (/dashboard)
```

---

## 5. Account Linking and Unlinking Mechanics

### 5.1 Authenticated Account Linking
1. An existing user logged in with password or another provider navigates to `/settings`.
2. The user initiates account linking via `POST /api/auth/google/link` (protected by `authenticate`, `csrfGuard`, and `oauthRateLimiter`).
   - **Dedicated `auth_time` Claim Architecture:**
     - To ensure that access-token refresh cannot falsely masquerade as recent user reauthentication, the system distinguishes token issuance time (`iat`) from the user authentication event timestamp (`auth_time`).
     - `auth_time` is set only upon initial login or registration. During token refresh and refresh-token family rotation, the minted access token receives a fresh `iat` (current wall-clock timestamp) while preserving the immutable `auth_time` derived from the PostgreSQL refresh token family root's creation timestamp.
     - **Fail-Closed Freshness Verification:** `initiateGoogleLink` verifies that `auth_time` is a valid numeric Unix timestamp, is not in the future beyond acceptable clock skew ($\le 60\text{s}$), and is within the 5-minute freshness window ($\le 300\text{s}$). If `auth_time` is missing, null, NaN, future, or $> 300\text{s}$ old, the request fails closed with HTTP 403 `REAUTHENTICATION_REQUIRED`.
3. The server generates an `OAuthTransaction` with `targetUserId = req.user.id`.
4. **Strict Authenticated Callback Binding:**
   - The callback endpoint handles both new user login and account linking, but the security models are strictly bifurcated.
   - For an identity-linking transaction (`targetUserId !== null`):
     - An active authenticated session is strictly required (`!currentUserId` fails closed with HTTP 401 `AUTHENTICATION_REQUIRED`).
     - The active session user must strictly match `targetUserId` bound to the transaction (`currentUserId !== tx.targetUserId` fails closed with HTTP 409 `OAuthIdentityConflictError`).
     - The active session must satisfy recent reauthentication freshness (`nowSec - currentUserAuthTime <= 300s`, otherwise failing closed with HTTP 403 `REAUTHENTICATION_REQUIRED`).
     - If the Google `sub` is already linked to another account, linking is blocked with HTTP 409 `OAuthIdentityConflictError`.
   - For standard login transactions (`targetUserId === null`):
     - Remains completely open and accessible to unauthenticated visitors, creating or logging into the account anchored by Google's `sub` claim.
   - If unlinked and verified, the callback atomically links the `FederatedIdentity` record referencing `targetUserId`.

### 5.2 Safe Account Unlinking Safeguards
To eliminate catastrophic user lockout:
1. When a user requests identity removal (`DELETE /api/auth/identities/:identityId`):
2. The service queries the user's current credentials:
   - Does `user.passwordHash` exist and is it non-null?
   - How many active `FederatedIdentity` records belong to this user?
3. If `user.passwordHash === null` and remaining federated identities count equals zero:
   - The operation is aborted fail-closed with `OAuthUnlinkSafeguardError` (HTTP 400).
   - "Cannot unlink your only active authentication method. Please configure a password or secondary identity first."
4. If a password exists or alternative identities remain, the target identity is safely deleted from PostgreSQL.

---

## 6. Frontend Integration

1. **`authContext.tsx`:** Exposes `initiateGoogleLogin(redirectUrl?: string)` and `restoreSession(): Promise<boolean>`.
2. **`frontend/src/services/api.ts`:**
   - Typed `FederatedIdentity` interface (`id`, `provider`, `providerEmail`, `emailVerified`, `createdAt`).
   - `fetchLinkedIdentities()`: Queries `GET /api/auth/identities`.
   - `unlinkFederatedIdentity(identityId)`: Calls `DELETE /api/auth/identities/:identityId`.
   - `initiateGoogleLink()`: Calls `POST /api/auth/google/link`.
3. **`/auth/callback/page.tsx`:**
   - Dedicated client route handling OAuth code and state parameters.
   - Restores session automatically via HttpOnly refresh cookie exchange, updates reactive auth context, and routes to destination.
4. **`/login/page.tsx`:**
   - Displays prominent Google sign-in button with SVG iconography.
   - Renders descriptive error notices when the backend reports `ACCOUNT_LINK_REQUIRED` or configuration errors.
5. **`/settings/page.tsx`:**
   - Dedicated `[ 04 FEDERATED IDENTITIES ]` tab.
   - Shows active linked accounts with verified email badges and linkage timestamps.
   - Interactive unlink action with confirmation modal and feedback on lockout prevention rules.

---

## 7. Live Google Staging Boundary & Mock Distinction

### 7.1 Pluggable Verification Architecture (`IGoogleTokenVerifier`)
To ensure reliable, deterministic, and network-independent automated testing, `GoogleOAuthService` implements the `IGoogleTokenVerifier` interface:
- **Production Implementation (`ProductionGoogleTokenVerifier`):**
  Uses official `google-auth-library` (`OAuth2Client`). Performs live cryptographic signature verification of Google ID tokens against Google's public JWKS certificates, validating issuer (`accounts.google.com` / `https://accounts.google.com`), audience (`GOOGLE_CLIENT_ID`), expiration, nonce, and email verification status.
- **Test Implementation (`MockGoogleTokenVerifier`):**
  Used during automated regression runs and CI/CD pipelines. Simulates token exchange and verifies all cryptographic edge cases (expired tokens, signature failure, audience mismatch, issuer forgery, unverified email) deterministically without external internet access or live credentials.

### 7.2 Configuration Placeholders for Staging & Production
The following environment variables configure the live Google OIDC integration in staging and production:
- `GOOGLE_CLIENT_ID`: Public client identifier issued by Google Cloud Console.
- `GOOGLE_CLIENT_SECRET`: Confidential client secret used for server-to-server token exchange.
- `GOOGLE_REDIRECT_URI`: Exact authorized redirect URI registered in Google Cloud Console (e.g., `https://api.causechain.org/api/auth/google/callback`). Must match byte-for-byte.
- `ALLOWED_FRONTEND_ORIGINS`: Comma-separated list of trusted frontend origins permitted for post-auth destination redirects.
- `OAUTH_TRANSACTION_SECRET`: High-entropy 32+ character key used to derive the AES-256-GCM encryption key for PKCE code verifiers stored in PostgreSQL.
