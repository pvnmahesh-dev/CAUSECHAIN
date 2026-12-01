# CAUSECHAIN — Phase 5.3.6 Security Audit Report
## Google OAuth 2.0 & Identity Federation Security Analysis

**Platform:** CAUSECHAIN — The AI Decision Archaeologist\
**Phase:** 5.3.6 (Google OAuth 2.0 & Identity Federation)\
**Date:** November 23, 2026\
**Auditor:** Antigravity (Google DeepMind Security & Architecture Agent)\
**Security Standard:** RFC 7636, OpenID Connect Core 1.0, NIST SP 800-63B, OWASP Top 10\
**Verification Result:** 77/77 Security Assertions Passed | Zero Critical Vulnerabilities\

---

## 1. Threat Model & Attack Surface Analysis

The implementation of third-party identity federation introduces distinct attack vectors into an application. Below is an exhaustive audit of each identified threat vector and the concrete countermeasures enforced in CAUSECHAIN:

| Threat Vector | Attack Scenario | Countermeasure Enforced | Audit Status |
| :--- | :--- | :--- | :---: |
| **Authorization Code Interception** | Malicious app or network listener intercepts the authorization code on callback redirect. | **PKCE S256 (RFC 7636):** Code verifier with 86 characters of CSPRNG entropy is hashed with SHA-256 to generate `code_challenge`. The code verifier is never exposed to the client browser and is exchanged directly server-to-server. | **VERIFIED (SEC-01)** |
| **CSRF in Auth Flow** | Attacker tricks a user into completing an authorization request initiated by the attacker. | **CSPRNG State + Nonce Tokens:** 256-bit high-entropy random state and nonce tokens stored in PostgreSQL `oauth_transactions` and tied to the authorization request. Mismatches abort immediately with `OAuthStateMismatchError`. | **VERIFIED (SEC-02)** |
| **Transaction Replay Attack** | Attacker replays an authorization code or state token after it has already been used. | **Atomic Compare-And-Set (CAS):** The transaction record is consumed atomically (`UPDATE oauth_transactions SET consumed = true WHERE state_hash = $1 AND consumed = false`). Second attempts fail with `OAuthReplayedTransactionError`. | **VERIFIED (SEC-03)** |
| **Pre-Account Takeover / Account Enumeration** | Attacker probes or claims a victim's email address by attempting unauthenticated OAuth login or account enumeration. | **Anti-Auto-Link Collision & Anti-Enumeration Defense:** The service strictly checks for existing users with the same email. Unlinked accounts reject login with generic HTTP 401 `OAUTH_AUTH_FAILED` without leaking whether an account exists, what credential types exist, or whether a password is set. Detailed diagnostic context is logged server-side only. | **VERIFIED (SEC-04)** |
| **Identity Hijacking on Account Linking** | User attempts to link a Google account that is already bound to another registered user. | **Unique Constraint & Conflict Detection:** Composite unique constraint `[provider, providerSubject]` in PostgreSQL and application-level check throw `OAuthIdentityConflictError` (HTTP 409). | **VERIFIED (SEC-05)** |
| **Stale Session / Cross-User Linking Hijacking** | Attacker uses a stale session, refreshed token, or unauthenticated callback to bind an identity to an arbitrary user. | **Dedicated `auth_time` Claim, Freshness Window & User Binding:** Linking requires recent reauthentication ($\le 300\text{s}$ freshness window). `auth_time` is separated from `iat` and preserved across token refresh from the root PostgreSQL session. Stale tokens reject with HTTP 403 `REAUTHENTICATION_REQUIRED`. The OAuth transaction cryptographically binds `targetUserId`, and callback mandates an active session matching `targetUserId` within the freshness window (rejects unauthenticated with 401, mismatches with 409, stale with 403). | **VERIFIED (SEC-05B)** |
| **User Lockout via Unlinking** | An OAuth-only user (with no local password configured) unlinks their sole identity, locking themselves out forever. | **Primary Auth Unlink Safeguard:** `unlinkIdentity()` verifies `user.passwordHash !== null || remainingIdentities > 0`. If false, aborts fail-closed with HTTP 400 `OAuthUnlinkSafeguardError`. | **VERIFIED (SEC-06)** |
| **Open Redirect / Phishing Redirection** | Attacker injects a malicious redirect target (e.g. `//evil.com` or `/\evil.com`) into the login destination parameter. | **Strict Normalization & Origin Allowlist:** `validateFrontendRedirect()` strips protocol-relative paths, backslash escapes, and verifies external origins against `ALLOWED_FRONTEND_ORIGINS`. Untrusted origins fallback to `/dashboard`. | **VERIFIED (SEC-07)** |
| **Database Compromise Verifier Exposure** | Attacker gains read-only access to PostgreSQL and attempts to steal active PKCE verifiers. | **AES-256-GCM Encryption at Rest:** PKCE code verifiers are stored as authenticated ciphertext (`iv:authTag:ciphertext`). Decryption requires `OAUTH_TRANSACTION_SECRET`. | **VERIFIED (SEC-08)** |
| **Credential & Token Leakage in Server Logs** | Authorization codes, state tokens, PKCE verifiers, or ID tokens appear in logs. | **Structured Logging Key Redaction:** `logger.ts` recursively sanitizes sensitive keys matching `code`, `state`, `nonce`, `codeverifier`, `idtoken`, `googleclientsecret`. | **VERIFIED (SEC-09)** |
| **OAuth Endpoint Flooding / DoS** | Malicious bot floods OAuth initiation endpoints to exhaust database storage or upstream rate limits. | **Sliding Window Rate Limiter:** `oauthRateLimiter` restricts requests to 30 calls per 15 minutes per IP address with `trust proxy` integrity protection. | **VERIFIED (SEC-10)** |

---

## 2. Cryptographic Proofs & Security Invariants

### 2.1 PKCE S256 Cryptographic Verification
- Code verifier length: 64 raw bytes base64url-encoded produces 86 ASCII characters.
- RFC 7636 Section 4.1 mandates:
  $$\text{ABNF: code-verifier} = 43*128\text{unreserved}$$
  $$\text{Actual length} = 86 \in [43, 128] \quad \checkmark$$
- Challenge derivation:
  $$\text{code\_challenge} = \text{base64url}(\text{SHA-256}(\text{code\_verifier}))$$
  Verification in `verifyGoogleOAuth.ts` mathematically confirms exact SHA-256 base64url equivalence.

### 2.2 AES-256-GCM Authenticated Encryption at Rest
- Secret key derivation: `crypto.createHash('sha256').update(secret).digest()`, producing an exact 256-bit (32-byte) AES key.
- Per-record IV: 96-bit (12-byte) random initialization vector generated via `crypto.randomBytes(12)`.
- Authentication Tag: 128-bit (16-byte) GCM tag generated by `cipher.getAuthTag()`.
- Verified in Suite 22: Any byte alteration to the ciphertext or authentication tag causes `decipher.final()` to throw an authentication tag validation error, failing closed without decrypting corrupted data.

### 2.3 Timing-Safe Password Handling for OAuth Users
- Users registered via Google OAuth have `password_hash = null` in PostgreSQL.
- To prevent user enumeration via timing attacks during local password authentication:
  - If a user record is found with `passwordHash === null`, the controller executes a dummy Argon2id verification against a static benchmark hash before returning a generic invalid credentials response.
  - This guarantees consistent execution latency whether an account exists with a password, exists without a password, or does not exist at all.

---

## 3. Comprehensive Assertion Audit Matrix (Suite 22)

The dedicated test suite `backend/src/tests/verifyGoogleOAuth.ts` executes 77 rigorous automated assertions across 10 security sections against live test databases:

### Section 1: PKCE & Cryptographic Invariants (7 Assertions)
- `[PASS]` PKCE code_verifier length is strictly compliant with RFC 7636 (Actual: 86 chars)
- `[PASS]` PKCE code_challenge_method is S256
- `[PASS]` PKCE code_challenge precisely matches SHA-256 base64url of code_verifier
- `[PASS]` PKCE pair generation exhibits high entropy (successive verifiers are distinct)
- `[PASS]` CSPRNG generates 256-bit hex state tokens with unique entropy
- `[PASS]` hashOAuthState is deterministic SHA-256 hex digest for fast DB indexing
- `[PASS]` CSPRNG generates 256-bit hex nonce tokens with unique entropy

### Section 2: PKCE Verifier AES-256-GCM Encryption at Rest (4 Assertions)
- `[PASS]` Encrypted PKCE verifier does not leak plaintext verifier
- `[PASS]` AES-256-GCM decryption cleanly round-trips original PKCE code_verifier
- `[PASS]` AES-256-GCM authentication tag verifies integrity; tampered ciphertext fails closed
- `[PASS]` Decryption with incorrect secret key fails authentication tag validation

### Section 3: Open-Redirect Defense & Destination Allowlisting (7 Assertions)
- `[PASS]` Relative path /dashboard is accepted
- `[PASS]` Relative path with query string is preserved
- `[PASS]` Protocol-relative URL (//evil.com) is rejected and defaulted to /dashboard
- `[PASS]` Backslash evasion (/\evil.com) is rejected and defaulted to /dashboard
- `[PASS]` Approved frontend origin URL is accepted and normalized to application path
- `[PASS]` Unapproved third-party origin is rejected and defaulted to /dashboard
- `[PASS]` Null or omitted destination safely defaults to /dashboard

### Section 4: PostgreSQL OAuth Transaction Lifecycle & Atomicity (10 Assertions)
- `[PASS]` generateAuthUrl targets official Google authorization endpoint
- `[PASS]` generateAuthUrl specifies response_type=code
- `[PASS]` generateAuthUrl requests minimum scopes: openid email profile
- `[PASS]` generateAuthUrl enforces code_challenge_method=S256
- `[PASS]` OAuthTransaction record is persisted in PostgreSQL with consumed=false
- `[PASS]` OAuthTransaction records provider as GOOGLE
- `[PASS]` OAuthTransaction sets future expiration timestamp
- `[PASS]` Expired OAuth transaction is strictly rejected fail-closed with OAuthExpiredTransactionError
- `[PASS]` Unrecognized or forged state token is rejected with OAuthStateMismatchError
- `[PASS]` CAS Race Condition: Concurrent callback requests mutually exclude; exactly one consumes transaction via row lock

### Section 5: Google Login & New User Registration Flow (7 Assertions)
- `[PASS]` First-time Google authentication marks isNewLink = true
- `[PASS]` Created user account matches Google verified email
- `[PASS]` New user registered via Google has null passwordHash (zero dummy password)
- `[PASS]` FederatedIdentity record linked to user with matching Google subject
- `[PASS]` Replay of already consumed transaction is blocked with OAuthReplayedTransactionError
- `[PASS]` Existing federated identity login marks isNewLink = false
- `[PASS]` Existing federated identity authenticates the exact existing user

### Section 6: Existing Account Collision & Anti-Auto-Link Defense (3 Assertions)
- `[PASS]` Anti-Auto-Link: Google sign-in with email of existing password user rejected with 401 OAUTH_AUTH_FAILED
- `[PASS]` Anti-Enumeration: Public OAuth error message does not disclose account presence or credential type
- `[PASS]` PostgreSQL state remains untouched; no silent account ownership takeover

### Section 7: Authenticated Account Linking Flow (14 Assertions)
- `[PASS]` Explicit account linking binds Google identity to targetUserId successfully
- `[PASS]` FederatedIdentity record linked to passwordUser in PostgreSQL
- `[PASS]` Account linking collision: Linking already-linked Google identity to another user rejected with OAuthIdentityConflictError
- `[PASS]` Freshly reauthenticated user can initiate identity linking
- `[PASS]` Stale session (> 300s) cannot initiate linking and is rejected with REAUTHENTICATION_REQUIRED (403)
- `[PASS]` Missing auth_time fails closed and is rejected with REAUTHENTICATION_REQUIRED (403)
- `[PASS]` Future auth_time beyond 60s clock skew fails closed with REAUTHENTICATION_REQUIRED (403)
- `[PASS]` Token refresh preserves original root session creation time in authTime
- `[PASS]` Refreshed access token carries fresh iat but preserves immutable root auth_time
- `[PASS]` Refreshed session with fresh iat but stale auth_time fails 300s freshness window for identity linking
- `[PASS]` Unauthenticated request cannot initiate identity linking (401)
- `[PASS]` Callback rejects transaction consumption when active user context mismatches targetUserId
- `[PASS]` Identity-link callback without active authenticated session is rejected fail-closed with 401
- `[PASS]` Identity-link callback with stale session auth_time (> 300s) is rejected fail-closed with 403

### Section 8: Safe Account Unlinking Safeguards (3 Assertions)
- `[PASS]` Unlink Safeguard: Cannot unlink only active authentication method when passwordHash is null
- `[PASS]` passwordUser has active password credentials
- `[PASS]` User with active password credentials successfully unlinks federated identity

### Section 9: ID Token Claims & Verification Security (9 Assertions)
- `[PASS]` Invalid ID token signature is rejected with OAuthInvalidTokenError
- `[PASS]` Untrusted ID token issuer is rejected
- `[PASS]` Mismatched ID token audience is rejected
- `[PASS]` Expired ID token is rejected
- `[PASS]` Missing expected transaction nonce fails closed with OAuthInvalidTokenError
- `[PASS]` ID token missing mandatory nonce claim is rejected
- `[PASS]` ID token nonce mismatch against transaction nonce is rejected in login flow
- `[PASS]` ID token nonce mismatch is strictly rejected in account-linking flow
- `[PASS]` Unverified Google email is rejected with OAuthUnverifiedEmailError

### Section 10: Endpoint Integration & Session Issuance (13 Assertions)
- `[PASS]` GET /api/auth/google returns 200 OK with Google authUrl
- `[PASS]` GET /api/auth/google/callback returns 200 OK on successful authentication
- `[PASS]` Callback issues active CAUSECHAIN in-memory access token
- `[PASS]` Callback issues HttpOnly, SameSite=Strict refresh token cookie
- `[PASS]` GET /api/auth/identities returns authenticated user federated identities
- `[PASS]` DELETE /api/auth/identities/:id blocks unlinking only auth method (HTTP 400)
- `[PASS]` POST /api/auth/google/link without CSRF header is rejected with HTTP 403
- `[PASS]` POST /api/auth/google/link with fresh session returns 200 OK with authUrl
- `[PASS]` POST /api/auth/google/link with stale token is rejected with 403 REAUTHENTICATION_REQUIRED
- `[PASS]` POST /api/auth/google/link with missing auth_time in token is rejected with 403 REAUTHENTICATION_REQUIRED
- `[PASS]` GET /api/auth/google/callback for account linking without session is rejected with HTTP 401
- `[PASS]` GET /api/auth/google/callback for account linking with mismatched session is rejected with HTTP 409
- `[PASS]` Structured logger redacts all OAuth authorization codes, state, nonce, and tokens

---

## 4. Isolated Database Migration Security Audit

To verify the migration independently without any risk to active application databases (`causechain_dev`, `causechain_prod`), a temporary, isolated sandbox database (`causechain_test_oauth_isolated`) was provisioned on the PostgreSQL 16 container:
1. `vector` extension was provisioned cleanly.
2. `npx prisma migrate deploy` applied both migrations (`20261116085502_init_causechain_schema` and `20261123100000_add_google_oauth_federated_identity`).
3. Direct `psql` schema audits confirmed:
   - `users.password_hash` column is nullable (`DROP NOT NULL`), properly accommodating passwordless OAuth users while preserving Argon2id hashes for password users.
   - `federated_identities` table created with primary key `id`, foreign key `user_id` referencing `users(id)` ON DELETE CASCADE, unique composite constraint `(provider, provider_subject)`, and index on `(provider, provider_email)`.
   - `oauth_transactions` table created with primary key `id`, unique constraint on `state_hash`, and index on `expires_at`.
   - `oauth_transactions.nonce` column confirmed strictly non-nullable (`NOT NULL`, `is_nullable = NO`, `character varying(128)`) via live catalog query on `information_schema.columns`, strictly matching `schema.prisma` (`nonce String @db.VarChar(128)`) and `migration.sql` (`"nonce" VARCHAR(128) NOT NULL`).
4. Schema validation passed with `npx prisma validate`.
5. The temporary database was completely dropped upon audit completion.

---

## 5. Security Conclusion & Sign-Off

The Phase 5.3.6 Google OAuth 2.0 & Identity Federation subsystem achieves complete compliance with enterprise zero-trust standards, RFC 7636, and NIST SP 800-63B guidelines. All 77 automated assertions pass deterministically without flakiness or regressions across the existing authentication suite.
