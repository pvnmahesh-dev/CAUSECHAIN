# CAUSECHAIN — Phase 5.3.7 Architecture Documentation
## Remaining Kalvium Concepts Completion & Staging Deployment Readiness

**Platform:** CAUSECHAIN — The AI Decision Archaeologist\
**Phase:** 5.3.7\
**Date:** November 23, 2026\
**Auditing Standard:** Strict Source-Code & Test Evidence Audit\

---

## 1. Executive Architecture Overview

Phase 5.3.7 completes the core functional and deployment requirements of CAUSECHAIN, addressing:
1. **Kalvium Concept #17 (JS Hoisting):** Complete technical and educational demonstration module with deterministic test suite proving all ECMAScript creation vs execution mechanics.
2. **Kalvium Concept #35 (Payment Gateway Integration):** Production-quality subscription billing subsystem with provider abstraction (`IPaymentProvider`), Razorpay test mode integration, constant-time HMAC-SHA256 signature verification, server-authoritative pricing, PostgreSQL row-level locking CAS mutual exclusion, idempotent webhook ingestion, and archaeological UI.
3. **Workstreams 3 & 4 (Staging Deployment Readiness):** Multi-stage Docker configurations, non-root execution boundaries, health and readiness probes, container networking to existing database services via `host.docker.internal`, and dedicated `docker-compose.staging.yml`.

---

## 2. Workstream 1: JavaScript Hoisting Architecture

### 2.1 Execution Model & Lifecycle Phases

JavaScript evaluation separates into two discrete phases:
1. **Creation Phase (Lexical Environment Allocation):**
   - **Function Declarations:** The entire function body is bound to its identifier in the variable environment. It can be invoked syntactically before its definition line.
   - **`var` Declarations:** Identifiers are allocated in the function environment and bound to the initial value `undefined`.
   - **`let` and `const` Declarations:** Identifiers are registered in the lexical environment but remain uninitialized in the **Temporal Dead Zone (TDZ)**. Any read or write before the declaration statement throws a runtime `ReferenceError`.
2. **Execution Phase (Linear Code Evaluation):**
   - Variable assignments evaluate expressions and bind concrete values to identifiers.
   - Function expressions and arrow functions assigned to `var` produce `TypeError: ... is not a function` when called before assignment (since the variable evaluates to `undefined`). When assigned to `const`/`let`, calling before assignment throws `ReferenceError` due to TDZ.

### 2.2 Microtask Queue & Asynchronous Hoisting Semantics

In Node.js backend asynchronous execution, hoisted lexical variables mutated synchronously within a function body are observed in their mutated state by microtasks (`Promise.resolve().then(...)`), because the synchronous function body completely drains before the microtask queue evaluates within the event loop tick.

---

## 3. Workstream 2: Payment Subsystem Architecture

### 3.1 Architectural Decoupling: Provider Pattern

The payment subsystem decouples business logic from merchant gateway APIs via the `IPaymentProvider` abstraction:
```
┌─────────────────────────────────────────────────────────────┐
│                    BillingController                        │
└──────────────────────────────┬──────────────────────────────┘
                               │
┌──────────────────────────────▼──────────────────────────────┐
│                      PaymentService                         │
│  (Authoritative Pricing, Row Locks, State Transitions)       │
└──────────────────────────────┬──────────────────────────────┘
                               │
            ┌──────────────────┴──────────────────┐
            ▼                                     ▼
┌─────────────────────────┐           ┌───────────────────────┐
│ RazorpayPaymentProvider │           │  MockPaymentProvider  │
│  (Live / Test Gateway)  │           │ (Automated CI Tests)  │
└─────────────────────────┘           └───────────────────────┘
```

### 3.2 Server-Authoritative Price Enforcement

Clients never supply prices. Client checkout requests supply only the requested tier:
```json
POST /api/billing/order
{
  "plan": "PRO"
}
```
`PaymentService` strictly resolves amounts from the immutable server-side configuration:
- `FREE`: ₹0 (0 paise) — checkout prohibited.
- `PRO`: ₹2,499 / month (249,900 paise).
- `TEAM`: ₹7,999 / month (799,900 paise).
Any attempt to pass arbitrary amounts or tampered values is strictly ignored.

### 3.3 Cryptographic Signature Verification

1. **Checkout Return Verification:**
   ```
   expectedSignature = HMAC-SHA256(orderId + "|" + paymentId, keySecret)
   verified = crypto.timingSafeEqual(signatureBuffer, expectedBuffer)
   ```
2. **Webhook Verification:**
   ```
   expectedSignature = HMAC-SHA256(rawBodyBuffer, webhookSecret)
   verified = crypto.timingSafeEqual(signatureBuffer, expectedBuffer)
   ```
All comparisons utilize constant-time equality checks (`crypto.timingSafeEqual`) to mitigate timing attacks.

### 3.4 Concurrency Control: PostgreSQL Row-Lock CAS

Payment order processing uses pessimistic locking:
```sql
SELECT id, user_id, order_id, plan, amount, currency, status
FROM payment_orders
WHERE order_id = $1
FOR UPDATE;
```
This ensures:
1. Only one concurrent execution can transition an order from `CREATED` to `PAID`.
2. Double crediting and replay attempts are rejected immediately with `PaymentOrderAlreadyProcessedError`.
3. If verification fails, the order status transitions to `FAILED` in PostgreSQL and creates a `BillingAuditLog` record.

### 3.5 Webhook Idempotency

Every webhook delivery is deduplicated via the `webhook_events` table:
```prisma
model WebhookEvent {
  id          String   @id @default(uuid())
  eventId     String   @unique @map("event_id")
  eventType   String   @map("event_type")
  provider    String
  payloadHash String   @map("payload_hash")
  status      String
  createdAt   DateTime @default(now()) @map("created_at")
}
```
Duplicate deliveries result in a unique constraint violation on `event_id`, caught safely to return HTTP 200 `{ status: "already_processed" }` without re-executing state transitions.

---

## 4. Workstreams 3 & 4: Staging Deployment Architecture

### 4.1 Topology & Gateway Networking

Rather than spawning duplicate database containers that consume host memory and conflict with existing database ports, the staging deployment bridges to the host's existing `causechain-postgres` container and MongoDB service:
- **Docker Host Mapping:** `extra_hosts: ["host.docker.internal:host-gateway"]` maps the Docker bridge to the host gateway.
- **PostgreSQL Database:** Connects to `postgresql://causechain:causechain_dev_pass@host.docker.internal:5432/causechain_staging`.
- **MongoDB Database:** Connects to `mongodb://host.docker.internal:27017/causechain_staging`.
- **Port Mapping:**
  - Backend Staging: Host port `5001` $\rightarrow$ Container port `5000`.
  - Frontend Staging: Host port `3001` $\rightarrow$ Container port `3000`.
- **Volumes:** `causechain-staging-evidence-data` and `causechain-staging-backup-data`.

### 4.2 Non-Root Execution Security Boundary

1. **Backend Runner (`backend/Dockerfile`):**
   - Base image: `node:22-bookworm-slim`.
   - Dedicated unprivileged system user: `USER node` (UID 1000).
   - Storage directories (`/app/storage`, `/app/backups`) owned by `node:node`.
2. **Frontend Runner (`frontend/Dockerfile`):**
   - Base image: `node:22-bookworm-slim`.
   - Dedicated unprivileged system user: `USER nextjs` (UID 1001, GID 1001).
   - Prerendered static assets owned by `nextjs:nodejs`.
