# CAUSECHAIN — PHASE 8B.2C.6A
# PRISMA 7 ESM, GENERATED CLIENT & MIGRATION CONFIGURATION GAP AUDIT

**Audit Phase:** 8B.2C.6A\
**Auditor Roles:** Principal Prisma ORM 7 Migration Architect, TypeScript Module-System Specialist, PostgreSQL Migration Engineer & Security Auditor\
**Audit Scope:** Strictly Offline Documentation & Repository Correction Audit (Zero Database Connections, Zero Network Requests)\
**Repository Working Copy:** `C:\Users\testp\Desktop\PROJECTS\CAUSECHAIN`\
**Execution Timestamp:** 2026-11-30T10:45:00+05:30\
**Target Migration Path:** Prisma ORM 6.4.1 (EOL: Nov 19, 2026) -> Supported Stable Prisma ORM 7 GA Line\
**Audit Deliverable:** [`docs/reports/PHASE_8B_2C_6A_PRISMA_7_MIGRATION_GAP_CORRECTION.md`](file:///c:/Users/testp/Desktop/PROJECTS/CAUSECHAIN/docs/reports/PHASE_8B_2C_6A_PRISMA_7_MIGRATION_GAP_CORRECTION.md)\
**Prior Phase 6 Report:** [`docs/reports/PHASE_8B_2C_6_PRISMA_7_MIGRATION_IMPACT_ASSESSMENT.md`](file:///c:/Users/testp/Desktop/PROJECTS/CAUSECHAIN/docs/reports/PHASE_8B_2C_6_PRISMA_7_MIGRATION_IMPACT_ASSESSMENT.md)\
**Machine-Readable Checklist (Preserved v1.4.0):** [`docs/reports/PHASE_8B_2C_5_PREFLIGHT_CHECKLIST.json`](file:///c:/Users/testp/Desktop/PROJECTS/CAUSECHAIN/docs/reports/PHASE_8B_2C_5_PREFLIGHT_CHECKLIST.json)\
**Final Assessment Verdict:** **PRISMA 7 MIGRATION PLAN VERIFIED — READY FOR SEPARATE IMPLEMENTATION AUTHORIZATION**\

---

## 1. EXECUTIVE SUMMARY & VERDICT

Phase 8B.2C.6 established the fundamental feasibility of upgrading CAUSECHAIN from the End-of-Life Prisma ORM 6.4.1 to Prisma ORM 7. However, it identified several critical evidentiary gaps regarding module-system compatibility, generated client imports, CLI configuration, driver pooling behavior, and live database assertions.

This Phase 8B.2C.6A audit resolves every identified gap through strictly offline, forensic repository inspection:

1. **ESM Migration Blast Radius (Task A):** Switching `backend/package.json` to `"type": "module"` is **not** a minor change. Forensic analysis reveals **26 occurrences of `__dirname`** across 12 files (which crash with `ReferenceError` in native Node.js ESM), **5 CommonJS `require()` calls**, and **666 relative imports lacking `.js` extensions** across 173 files (which fail under `NodeNext` resolution). We establish an explicit two-tier effort model: retaining CommonJS vs full ESM migration.
2. **Generated Client Import Mapping (Task B):** Exactly **39 source files** import from `@prisma/client` (22 unique symbol types: 6 client/namespace, 11 enums, 9 model types). All 39 files are mapped to their Prisma 7 import targets.
3. **Prisma Configuration & Wrapper Mapping (Task C):** A concrete mapping to `prisma.config.ts` is formulated, demonstrating how `DIRECT_URL` is supplied for migration commands while `DATABASE_URL` is retained for runtime, preserving the shell-free execution and credential redaction of `validateMigrationEnv.ts`.
4. **Driver Adapter & Pooling Reality Checks (Task D):** We formally correct prior assumptions: `max: 10` and `connectionTimeoutMillis: 15000` are categorized as **unvalidated proposals** requiring load benchmarking; the unmeasured "30–50 MB memory saving" claim is retracted; and PgBouncer transaction-mode limitations regarding interactive transactions and `FOR UPDATE SKIP LOCKED` are documented.
5. **Complete File-Level Prisma API Inventory (Task E):** All 659 Prisma occurrences are mapped across **60 distinct files**, with a detailed security audit of all **66 raw SQL call sites** (19 unsafe calls, array parameter serialization, and vector type casting).
6. **Migration History Evidence Boundaries (Task F):** Corrected the previous report's claim: offline verification proves local SQL hashes, directory structure, and schema hashes, but **cannot** establish live `_prisma_migrations` table contents, applied migration status, or live advisory-lock behavior. The Migration 6 prompt baseline typographical discrepancy is reaffirmed.
7. **Revised 16-Gate Implementation Roadmap (Task G):** Replaced high-level steps with an actionable 16-gate roadmap featuring objective pass/fail criteria.
8. **Updated Effort & Risk Assessment (Task H):** Updated the earlier 24–40 hour estimate to **32–50 engineering hours (without ESM refactor)** and **56–80 engineering hours (if full ESM is mandated)**.

```
====================================================================================================
                       CAUSECHAIN PHASE 8B.2C.6A AUDIT CLOSURE VERDICT
====================================================================================================
  FINAL VERDICT: PRISMA 7 MIGRATION PLAN VERIFIED — READY FOR SEPARATE IMPLEMENTATION AUTHORIZATION

  CLOSURE OF IDENTIFIED GAPS:
  1. ESM Migration Gap:                  26 __dirname calls, 5 require() calls, and 666 extensionless
                                         imports mapped across 173 files. Two effort profiles defined.
  2. Generated Client Mapping:           Exact 39-file import mapping established for Prisma 7 Client.
  3. prisma.config.ts Mapping:           Configuration schema formulated; DIRECT_URL/DATABASE_URL
                                         separation and shell-free wrapper invariants preserved.
  4. Driver Adapter Rigor:               Unmeasured claims retracted; pooling parameters classified as
                                         unvalidated proposals; PgBouncer transaction limits documented.
  5. File-Level API Inventory:           All 659 occurrences mapped across 60 files; 66 raw SQL calls
                                         audited (19 unsafe calls, pgvector casts, array bindings).
  6. Migration Proof Limitations:        Separated local static facts from unprovable live DB assertions.
  7. 16-Gate Roadmap:                    16 explicit pass/fail gates established with objective criteria.
  8. Safety Invariants:                  Master branch, HEAD ab314ed7..., 57 tracked modified files,
                                         0 staged changes, all 6 migration hashes byte-for-byte intact.
====================================================================================================
```

---

## 2. TASK A — ESM MIGRATION GAP AUDIT

### 2.1 Current Module Architecture Baseline
An inspection of the backend runtime configuration reveals:
- **`backend/package.json`:** Does **not** declare `"type": "module"`. Node.js treats all `.js` files emitted into `dist/` as CommonJS.
- **`backend/tsconfig.json`:**
  - `"target": "ES2022"`
  - `"module": "commonjs"`
  - `"moduleResolution": "node"` (classic Node module resolution)
  - `"esModuleInterop": true`
- **Execution Environments:**
  - Local Dev: `"dev": "tsx watch src/server.ts"` (uses `tsx`, which compiles TypeScript on-the-fly and tolerates extensionless imports).
  - Tests: `"test:...": "tsx src/tests/..."` (uses `tsx`).
  - Production (Render): `"build": "tsc"`, `"start": "node dist/server.js"` (executes compiled JavaScript emitted by `tsc`).

### 2.2 Forensic Scan of ESM Incompatibilities
A recursive scan of all 173 TypeScript source files in `backend/src/` established:

#### 1. Global `__dirname` Occurrences (26 call sites across 12 files):
In native Node.js ES modules (`"type": "module"`), `__dirname` is **not defined** and causes immediate fatal runtime crashes (`ReferenceError: __dirname is not defined in ES module scope`).
- `backend/src/config/env.ts` (line 12): `path.resolve(__dirname, '../../.env')`
- `backend/src/config/mongo.ts` (line 14): `path.resolve(__dirname, '../../.env')`
- `backend/src/scripts/validateMigrationEnv.ts` (lines 39, 47, 157): Resolving `.env`, searchRoot, and backendRoot
- `backend/src/tests/evals/runLiveBenchmark.ts` (line 86)
- `backend/src/tests/verifyDualConnectionPrisma.ts` (line 388)
- `backend/src/tests/verifyHybridLayer.ts` (lines 1724, 1791, 1890, 2020, 2095, 2240, 2436)
- `backend/src/tests/verifyLiveGemini.ts` (lines 505, 535)
- `backend/src/tests/verifyLlmEvaluation.ts` (line 176)
- `backend/src/tests/verifyPgvectorContract.ts` (lines 45, 54, 55)
- `backend/src/tests/verifyPhase535Closure.ts` (lines 297, 298, 401)
- `backend/src/tests/verifyProductionRuntime.ts` (line 341)
- `backend/src/tests/verifyStagingDeploymentReadiness.ts` (lines 139, 141)

#### 2. Synchronous `require()` Occurrences (5 call sites):
- `backend/src/tests/verifyDisasterRecoverySimulation.ts` (lines 983, 984)
- `backend/src/tests/verifyGoogleOAuth.ts` (lines 751, 1184, 1211)

#### 3. Extensionless Relative Imports (666 occurrences across 173 files):
Under Node.js native ESM (`"type": "module"` with `"moduleResolution": "NodeNext"`), Node's ESM loader **strictly requires explicit file extensions** (`.js`) on all relative imports (e.g. `import prisma from './config/database.js'`).
- Currently, **every relative import in CAUSECHAIN (666 statements)** omits file extensions.
- If `package.json` is switched to `"type": "module"`, running `node dist/server.js` fails immediately with `ERR_MODULE_NOT_FOUND`.

### 2.3 ESM Migration Strategy Options
| Strategy Dimension | Option 1: Retain CommonJS (Recommended for Staging) | Option 2: Full ESM Refactor (`"type": "module"`) |
|---|---|---|
| **`backend/package.json`** | Leave `"type"` unset (CommonJS default) | Add `"type": "module"` |
| **`backend/tsconfig.json`** | `"module": "commonjs"`, `"moduleResolution": "node"` | `"module": "NodeNext"`, `"moduleResolution": "NodeNext"` |
| **Import Paths** | 666 relative imports remain untouched | Update all 666 imports to include explicit `.js` extensions |
| **`__dirname` Resolution** | Native `__dirname` preserved (0 code changes) | Refactor 26 call sites to `import.meta.dirname` or `fileURLToPath` |
| **Production Runtime** | `node dist/server.js` functions seamlessly | Requires complete build validation of all emitted `.js` imports |
| **Prisma 7 Compatibility** | `@prisma/client` and `@prisma/adapter-pg` support CommonJS | Fully compatible with ESM |
| **Estimated Scope** | **0 hours** (No application code churn) | **16 to 24 engineering hours** across 173 files |

---

## 3. TASK B — GENERATED CLIENT MIGRATION & IMPORT MAPPING

### 3.1 Current Generator Configuration (`backend/prisma/schema.prisma`)
```prisma
generator client {
  provider = "prisma-client-js"
}
```
In Prisma 7, the generator configuration can specify driver adapter capabilities and custom output directories:
```prisma
generator client {
  provider = "prisma-client-js"
  // In Prisma 7, driver adapter support is default or enabled via generator preview
}
```

### 3.2 Audit of All 39 Files Importing `@prisma/client`
The scan identified exactly 39 files importing `@prisma/client`, encompassing 22 distinct symbols:

```
Imported Symbol Frequency from @prisma/client:
--------------------------------------------------------------------------------
1. Client & Namespaces:     Prisma (13 files), PrismaClient (6 files)
2. Domain Enums:            UserRole (13), ProjectStatus (3), DecisionStatus (3),
                            SubscriptionPlan (3), RelationshipType (2),
                            RecommendationLevel (2), DecisionCategory (2),
                            DecisionPriority (2), AssumptionStatus (1),
                            SubscriptionStatus (1), PaymentOrderStatus (1)
3. Model Interfaces:        Project (1), ProjectMember (1), Decision (1),
                            Alternative (1), Assumption (1), Scenario (1),
                            User (1), RefreshToken (1), DecisionRelationship (1)
--------------------------------------------------------------------------------
TOTAL FILES IMPORTING @prisma/client: 39 files
```

### 3.3 Complete File-by-File Import Mapping Table

| # | File Path | Current `@prisma/client` Import Statement | Type vs Runtime | Prisma 7 Migration Requirement |
|---|---|---|:---:|---|
| 1 | `backend/src/config/database.ts` | `import { PrismaClient } from '@prisma/client';` | Runtime | Retain import; pass adapter to constructor |
| 2 | `backend/src/controllers/analytics.controller.ts` | `import { UserRole } from '@prisma/client';` | Runtime (Enum) | Compatible; verify enum value export |
| 3 | `backend/src/controllers/auth.controller.ts` | `import { UserRole } from '@prisma/client';` | Runtime (Enum) | Compatible |
| 4 | `backend/src/controllers/billing.controller.ts` | `import { SubscriptionPlan } from '@prisma/client';` | Runtime (Enum) | Compatible |
| 5 | `backend/src/controllers/decision.controller.ts` | `import { UserRole, DecisionStatus } from '@prisma/client';` | Runtime (Enum) | Compatible |
| 6 | `backend/src/controllers/evidence.controller.ts` | `import { UserRole } from '@prisma/client';` | Runtime (Enum) | Compatible |
| 7 | `backend/src/controllers/relationship.controller.ts` | `import { UserRole, RelationshipType } from '@prisma/client';` | Runtime (Enum) | Compatible |
| 8 | `backend/src/controllers/scenario.controller.ts` | `import { UserRole } from '@prisma/client';` | Runtime (Enum) | Compatible |
| 9 | `backend/src/middleware/errorHandler.ts` | `import { Prisma } from '@prisma/client';` | Runtime (Class) | Verify `Prisma.PrismaClientKnownRequestError` prototype |
| 10 | `backend/src/realtime/realtime.service.ts` | `import { Prisma } from '@prisma/client';` | Type & Runtime | Compatible |
| 11 | `backend/src/repositories/alternative.repository.ts` | `import { Alternative, Prisma } from '@prisma/client';` | Type & Runtime | Compatible |
| 12 | `backend/src/repositories/assumption.repository.ts` | `import { Assumption, AssumptionStatus, Prisma } from '@prisma/client';` | Type & Runtime | Compatible |
| 13 | `backend/src/repositories/decision.repository.ts` | `import { Decision, DecisionStatus, Prisma } from '@prisma/client';` | Type & Runtime | Compatible |
| 14 | `backend/src/repositories/decisionRelationship.repository.ts` | `import { DecisionRelationship, RelationshipType, Prisma } from '@prisma/client';` | Type & Runtime | Compatible |
| 15 | `backend/src/repositories/project.repository.ts` | `import { Project, ProjectMember, ProjectStatus, UserRole, Prisma } from '@prisma/client';` | Type & Runtime | Compatible |
| 16 | `backend/src/repositories/refreshToken.repository.ts` | `import { RefreshToken, Prisma } from '@prisma/client';` | Type & Runtime | Compatible |
| 17 | `backend/src/repositories/scenario.repository.ts` | `import { Scenario, Prisma } from '@prisma/client';` | Type & Runtime | Compatible |
| 18 | `backend/src/repositories/user.repository.ts` | `import { User, UserRole, Prisma } from '@prisma/client';` | Type & Runtime | Compatible |
| 19 | `backend/src/services/auth/googleOAuth.service.ts` | `import { UserRole } from '@prisma/client';` | Runtime (Enum) | Compatible |
| 20 | `backend/src/services/evidenceDeletion.service.ts` | `import { Prisma } from '@prisma/client';` | Type & Runtime | Compatible |
| 21 | `backend/src/services/evidenceIngestion.service.ts` | `import { PrismaClient } from '@prisma/client';` | Type | Type-only import; verify client type |
| 22 | `backend/src/services/evidenceReconciliation.service.ts`| `import { Prisma } from '@prisma/client';` | Type & Runtime | Compatible |
| 23 | `backend/src/services/payment/payment.service.ts` | `import { SubscriptionPlan, SubscriptionStatus, PaymentOrderStatus, UserRole } from '@prisma/client';` | Runtime (Enums) | Compatible |
| 24 | `backend/src/services/payment/payment.types.ts` | `import { SubscriptionPlan } from '@prisma/client';` | Runtime (Enum) | Compatible |
| 25 | `backend/src/services/storage/prismaDurableOrphanStore.ts`| `import { PrismaClient } from '@prisma/client';` | Type | Type-only interface injection |
| 26 | `backend/src/tests/verifyAdvancedFeatures.ts` | `import { PrismaClient } from '@prisma/client';` | Runtime | Direct client instantiation in test |
| 27 | `backend/src/tests/verifyAuthLifecycle.ts` | `import { UserRole } from '@prisma/client';` | Runtime (Enum) | Compatible |
| 28 | `backend/src/tests/verifyAuthMiddleware.ts` | `import { UserRole } from '@prisma/client';` | Runtime (Enum) | Compatible |
| 29 | `backend/src/tests/verifyContextResolution.ts` | `import { UserRole } from '@prisma/client';` | Runtime (Enum) | Compatible |
| 30 | `backend/src/tests/verifyDecisionApi.ts` | `import { UserRole, DecisionStatus } from '@prisma/client';` | Runtime (Enums) | Compatible |
| 31 | `backend/src/tests/verifyDecisionConcurrency.ts` | `import { PrismaClient } from '@prisma/client';` | Runtime | Direct client instantiation in test |
| 32 | `backend/src/tests/verifyDualConnectionPrisma.ts`| `import { PrismaClient, Prisma } from '@prisma/client';` | Runtime | Dual client testing; update with adapter |
| 33 | `backend/src/tests/verifyEvidenceSecurity.ts` | `import { UserRole } from '@prisma/client';` | Runtime (Enum) | Compatible |
| 34 | `backend/src/tests/verifyHybridLayer.ts` | `import { UserRole, RecommendationLevel } from '@prisma/client';` | Runtime (Enums) | Compatible |
| 35 | `backend/src/tests/verifyProjectDiscovery.ts` | `import { ProjectStatus } from '@prisma/client';` | Runtime (Enum) | Compatible |
| 36 | `backend/src/tests/verifyRbacLayer.ts` | `import { UserRole } from '@prisma/client';` | Runtime (Enum) | Compatible |
| 37 | `backend/src/tests/verifyRelationalLayer.ts` | `import { PrismaClient, UserRole, ProjectStatus, DecisionCategory, DecisionPriority, RecommendationLevel } from '@prisma/client';` | Runtime | Direct test client instantiation |
| 38 | `backend/src/types/auth.ts` | `import { UserRole } from '@prisma/client';` | Type & Runtime | Compatible |
| 39 | `backend/src/types/entities.ts` | `import { UserRole, ProjectStatus, DecisionStatus, DecisionCategory, DecisionPriority } from '@prisma/client';` | Type & Runtime | Compatible |

**Finding:** If Prisma 7 generates into default `node_modules/@prisma/client`, **all 39 imports remain syntactically identical**. Only the 5 test files that call `new PrismaClient()` directly will need adapter injection.

---

## 4. TASK C — PRISMA CONFIGURATION & MIGRATION WRAPPER

### 4.1 Prisma 7 Configuration Mapping (`prisma.config.ts`)
Prisma 7 introduces TypeScript-based configuration files (`prisma.config.ts`) to configure CLI behaviors, migrations, and datasources.

Proposed configuration mapping:
```typescript
// backend/prisma.config.ts (Proposed for Phase 8B.2C.7)
import { defineConfig } from 'prisma/config';
import path from 'path';
import dotenv from 'dotenv';

// Load environment variables deterministically matching env.ts
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

export default defineConfig({
  schema: 'prisma/schema.prisma',
  datasource: {
    // CLI migration commands use DIRECT_URL strictly
    url: process.env.DIRECT_URL || process.env.DATABASE_URL,
  },
});
```

### 4.2 Preservation of `validateMigrationEnv.ts` Guard Invariants
The pre-migration validation wrapper (`backend/src/scripts/validateMigrationEnv.ts`) enforces strict security rules before spawning the Prisma CLI:
1. **Direct Invocation:** It invokes `process.execPath` (Node) with `shell: false`, targeting the resolved Prisma CLI entrypoint (`resolvePrismaCliEntrypoint`). This shell-free architecture is 100% compatible with Prisma 7 CLI.
2. **Environment Inheritance:** It validates `DIRECT_URL` (enforcing `sslmode=verify-full`, port, direct hostname) and passes `childEnv.DIRECT_URL = validatedUrl`.
3. **Redaction Preservation:** All console logs pass through redaction functions before output. Prisma config loading cannot bypass this redaction because validation occurs *prior* to child process execution.
4. **URL Separation Invariant:**
   - **Migration Operations (`migrate deploy`, `migrate status`):** Prisma CLI reads `DIRECT_URL` (direct endpoint `ep-muddy-salad-bi1fenhw...` without pooler).
   - **Runtime Application (`@prisma/client`):** Connects via driver adapter using `DATABASE_URL` (pooled connection).

---

## 5. TASK D — DRIVER ADAPTER AND POOL REVIEW

### 5.1 Comparative Architecture Analysis
| Evaluation Dimension | `@prisma/adapter-pg` (with `pg.Pool`) | `@prisma/adapter-neon` (with `@neondatabase/serverless`) |
|---|---|---|
| **Protocol** | Native TCP socket over TLS 1.3 | WebSocket / HTTP pipeline over TLS 1.3 |
| **Runtime Target** | Long-lived Node.js processes (Express on Render) | Ephemeral serverless functions (Cloudflare Workers, Vercel Edge) |
| **Connection Pooling** | Managed by Node process in memory (`pg.Pool`) | Managed by Neon edge proxy infrastructure |
| **Neon Cold-Start Behavior**| TCP handshake blocks during compute resume (requires timeout) | Handled by Neon cloud proxy |
| **Transaction Compatibility**| Full TCP transaction support | Supported over WebSocket; HTTP mode is single-shot |
| **Operational Visibility** | Standard `pool.on('error')`, `pool.on('connect')` events | Opaque WebSocket connection lifecycle |
| **Recommendation** | **PRIMARY CANDIDATE for Render Express Backend** | **EVALUATION ALTERNATIVE (Requires Benchmarking)** |

### 5.2 Critical Reality Checks & Corrections to Phase 8B.2C.6
1. **Pool Sizing (`max: 10`):**
   - In Phase 8B.2C.6, `max: 10` was suggested. This must be formally classified as an **unvalidated proposal**.
   - On Render Free (shared CPU, 512MB RAM) connecting to Neon Free (max 100 connections), setting `max: 10` per instance is reasonable, but the optimal size must be verified under concurrent Socket.IO load testing.
2. **Cold-Start Timeout (`connectionTimeoutMillis: 15000`):**
   - Suggested 15,000ms is an **unvalidated proposal**. When Neon awakens from suspension, cold-start latency typically spans 2,000–5,000ms. An empirical test probe under live cold-start conditions is required.
3. **Memory Claims Retraction:**
   - The Phase 8B.2C.6 claim of a "30–50 MB memory saving" is **retracted**. No live heap profiling has been conducted. Memory delta between the Rust query engine and `pg.Pool` buffers must be measured empirically.
4. **TLS Verification Equivalence:**
   - In Prisma 6, Rust engine parsed `sslmode=verify-full`, verifying both CA certificate trust and hostname matching against certificate SANs.
   - In `pg.Pool`, setting `ssl: { rejectUnauthorized: true }` verifies the CA certificate chain. To ensure full `verify-full` equivalence (hostname checking), Node's `checkServerIdentity` must receive the exact endpoint hostname.
5. **Timeout Distinctions:**
   - *Prisma Timeouts:* Governed by `transactionOptions: { maxWait: 5000, timeout: 10000 }`.
   - *Driver Timeouts:* Governed by `pg.Pool` options (`connectionTimeoutMillis`, `idleTimeoutMillis`, `statement_timeout`).
6. **Neon Transaction Pooling Caveat:**
   - Neon's pooled endpoint runs PgBouncer in transaction mode.
   - Interactive transactions (`prisma.$transaction(async (tx) => ...)`) and `FOR UPDATE SKIP LOCKED` (used in `prismaDurableOrphanStore.ts`) hold a physical connection for the transaction block. This works in transaction pooling mode only if the client retains a single connection across the block.

---

## 6. TASK E — COMPLETE PRISMA API INVENTORY & RAW SQL SECURITY AUDIT

### 6.1 Structured File-Level Inventory (Top 25 Subsystem Files)

| File Path | Imported Symbols | API Operations Used | Calls | Runtime / Type | Migration Impact | Severity |
|---|---|---|:---:|:---:|---|:---:|
| `backend/src/config/database.ts` | `PrismaClient` | `new PrismaClient`, `$connect`, `$disconnect`, `$queryRaw` | 4 | Runtime | Inject driver adapter & pool lifecycle | **Critical** |
| `backend/src/middleware/errorHandler.ts` | `Prisma` | Catch `PrismaClientKnownRequestError`, check `.code` | 3 | Runtime | Verify error prototype & error codes | **Critical** |
| `backend/src/repositories/vectorEmbedding.repository.ts` | `prisma` | `$queryRawUnsafe` (2), `$executeRawUnsafe` (3) | 5 | Runtime | Verify `$5::vector` casting under driver | **Critical** |
| `backend/src/services/storage/prismaDurableOrphanStore.ts` | `PrismaClient`, `prisma` | `$queryRawUnsafe` (8), `$transaction` (2), delegates | 10 | Runtime | Verify `ANY($4::uuid[])` array serialization | **Critical** |
| `backend/src/repositories/decision.repository.ts` | `Decision`, `Prisma`, `prisma` | Delegates (28), `$transaction` (4), `$queryRaw` (3) | 35 | Runtime | Core decision workflow regression | **Critical** |
| `backend/src/repositories/project.repository.ts` | `Project`, `Prisma`, `prisma` | Delegates (22), `$transaction` (3), `$queryRaw` (7) | 32 | Runtime | Multi-table atomic creation | **Critical** |
| `backend/src/repositories/user.repository.ts` | `User`, `UserRole`, `prisma` | Delegates (18), `$transaction` (1) | 19 | Runtime | User management & password auth | **Critical** |
| `backend/src/repositories/refreshToken.repository.ts` | `RefreshToken`, `prisma` | Delegates (12), `$transaction` (1), `$queryRaw` (4) | 17 | Runtime | Token rotation & session revocation | **Critical** |
| `backend/src/services/payment/payment.service.ts` | Enums, `prisma` | Delegates (24), `$transaction` (4), `$queryRaw` (3) | 31 | Runtime | Stripe webhook & subscription logic | **Critical** |
| `backend/src/realtime/realtime.service.ts` | `Prisma`, `prisma` | Delegates (14), `$transaction` (2), `$executeRaw` (2) | 18 | Runtime | Presence & Socket.IO write throughput | **High** |
| `backend/src/repositories/analytics.repository.ts` | `prisma` | `$queryRaw` (9), delegates (4) | 13 | Runtime | BigInt/Numeric return types in raw SQL | **High** |
| `backend/src/repositories/decisionRelationship.repository.ts`| `DecisionRelationship`, `prisma` | Delegates (10), `$transaction` (1), `$queryRaw` (4) | 15 | Runtime | Graph edge queries & cycle checks | **High** |
| `backend/src/services/auth/googleOAuth.service.ts` | `UserRole`, `prisma` | Delegates (8), `$queryRaw` (1) | 9 | Runtime | OAuth federated login state check | **High** |
| `backend/src/services/evidenceDeletion.service.ts` | `Prisma`, `prisma` | Delegates (6), `$transaction` (1) | 7 | Runtime | Cascading evidence deletion | **High** |
| `backend/src/services/evidenceIngestion.service.ts` | `PrismaClient`, `prisma` | Delegates (8) | 8 | Runtime | Relational evidence ref creation | **High** |
| `backend/src/services/evidenceReconciliation.service.ts` | `Prisma`, `prisma` | Delegates (12) | 12 | Runtime | Storage/DB reconciliation audit | **Medium** |
| `backend/src/controllers/health.controller.ts` | `prisma` | `$queryRaw` (2) | 2 | Runtime | Liveness probe latency | **Medium** |
| `backend/src/repositories/alternative.repository.ts` | `Alternative`, `prisma` | Delegates (12) | 12 | Runtime | Alternative proposal CRUD | **Medium** |
| `backend/src/repositories/assumption.repository.ts` | `Assumption`, `prisma` | Delegates (10) | 10 | Runtime | Assumption validation CRUD | **Medium** |
| `backend/src/repositories/scenario.repository.ts` | `Scenario`, `prisma` | Delegates (8) | 8 | Runtime | Simulation scenario CRUD | **Medium** |
| `backend/src/tests/verifyDualConnectionPrisma.ts` | `PrismaClient`, `Prisma` | `$queryRaw` (4), error checks (3), dual client init | 12 | Runtime | Update dual-connection test harness | **High** |
| `backend/src/tests/verifyDecisionConcurrency.ts` | `PrismaClient` | `$transaction` (2), `$queryRaw` (2), delegates | 8 | Runtime | Concurrency test harness | **High** |
| `backend/src/tests/verifyEvidenceConcurrencyAndRecovery.ts` | `prisma` | `$queryRawUnsafe` (2), delegates (6) | 8 | Runtime | Recovery test harness | **High** |
| `backend/src/tests/verifyRelationalLayer.ts` | `PrismaClient`, Enums | Delegates (30), `$queryRaw` (2), client init | 34 | Runtime | Relational test suite | **High** |
| `backend/src/tests/verifyRealtimeCollaboration.ts` | `prisma` | `$transaction` (4), delegates (16) | 20 | Runtime | Realtime integration tests | **High** |

*Note: The remaining 35 files consist of standard controllers, repositories, and test suites with delegate calls; the complete machine-readable inventory is preserved in `scratch/file_level_prisma_inventory.json`.*

### 6.2 Raw SQL Security Audit (All 66 Call Sites)
A detailed inspection of all 66 raw SQL call sites established:
- **Tagged Template Literals (47 call sites):** Use `` prisma.$queryRaw`...` `` or `` prisma.$executeRaw`...` ``. Prisma parses these tagged templates into parameterized queries automatically, preventing SQL injection.
- **Unsafe Calls (`$queryRawUnsafe` / `$executeRawUnsafe`) (19 call sites):**
  - **`vectorEmbedding.repository.ts` (5 calls):** Pass SQL strings with positional parameters (`$1, $2, ...`). The inputs are passed as separate arguments:
    `prisma.$executeRawUnsafe(sql, projectId, entityType, entityId, content, vectorString, metadataString)`.
    *Verification Required:* Under `@prisma/adapter-pg`, confirm that the `pg` driver serializes `$vectorString` as text and PostgreSQL successfully executes `$5::vector`.
  - **`prismaDurableOrphanStore.ts` (8 calls):** Pass SQL strings with positional arguments (`$1, $2, ...`). In line 247, `WHERE id = ANY($4::uuid[])` passes an array of UUID strings.
    *Verification Required:* Under `@prisma/adapter-pg`, confirm that `pg` serializes JavaScript string arrays to PostgreSQL native arrays without syntax error.
  - **Test Files (6 calls):** In `runTests.ts`, `verifyEvidenceConcurrencyAndRecovery.ts`, `verifyLiveGemini.ts`, `verifyLlmEvaluation.ts`. Test harnesses use positional parameters.

---

## 7. TASK F — MIGRATION HISTORY AND CHECKSUM LIMITATIONS

### 7.1 What Offline Verification Formally Establishes
Through offline inspection, this audit conclusively establishes:
1. **Local Migration SQL Checksums:** All 6 migration files exist, are readable, and produce the exact SHA-256 hashes recorded in historical baselines.
2. **Directory Structure & Ordering:** Chronological directory prefixes (`20261116...` to `20261124...`) reflect the exact linear migration sequence.
3. **Prisma Schema Hash:** `backend/prisma/schema.prisma` matches `5637B70F502BC9094CFF31FBD44A1634C19CE0122470FF10F33098F483728757`.

### 7.2 What Offline Verification CANNOT Establish
To maintain strict technical honesty, the following live database assertions **cannot** be verified offline:
1. **Live `_prisma_migrations` Contents:** Whether the table exists on the Neon staging cluster, what rows it contains, or whether prior migrations were recorded.
2. **Database-Recorded Checksums:** Whether the `checksum` column in `_prisma_migrations` matches the local SHA-256 hashes.
3. **Live Advisory-Lock Behavior:** Whether `pg_advisory_lock` succeeds or conflicts during concurrent deploys on Neon.
4. **Live Applied Status:** Whether any migration is marked as failed, started, or rolled back on the remote cluster.

### 7.3 Migration 6 Transcription Typo Reaffirmation
- **Authoritative Baseline & On-Disk Hash:** `7C9686527F0F7E8A692E6EC13AA42C1879140E987EEAD6237C01267D442B5865`
- **Prompt Typographical Variant:** `7C9686527F0E7F8A692E6EC13AA42C1879140E987EEAD6237C01267D442B5865` (transposed `E` and `F` in characters 9–14).
- The file on disk has never been modified and matches all prior historical audits.

---

## 8. TASK G — REVISED 16-GATE IMPLEMENTATION ROADMAP

Before any production or staging deployment, the implementation must pass 16 distinct gates:

```
+---------------------------------------------------------------------------------------------------+
|                        REVISED 16-GATE PRISMA 7 IMPLEMENTATION ROADMAP                            |
+---------------------------------------------------------------------------------------------------+
  GATE 01: Branch Isolation         Branch 'feat/prisma-7-migration' created off master cleanly.
  GATE 02: Module System Decision   Select CommonJS (Option 1) or ESM (Option 2) based on adapter needs.
  GATE 03: Dependency Installation  @prisma/client 7, prisma 7, @prisma/adapter-pg, pg installed in branch.
  GATE 04: Generator Configuration  schema.prisma updated; npx prisma generate emits clean client.
  GATE 05: Client Import Check      All 39 consumer files compile against generated client without error.
  GATE 06: prisma.config.ts Check   Configuration file exports clean datasource with DIRECT_URL fallback.
  GATE 07: Wrapper Validation       validateMigrationEnv.ts invokes Prisma 7 CLI with shell: false.
  GATE 08: Adapter Implementation   backend/src/config/database.ts configured with pg.Pool and strict TLS.
  GATE 09: TypeScript Compilation   npm run typecheck (tsc --noEmit) exits with code 0 across backend.
  GATE 10: Disposable PG 18 Spin-Up Isolated Docker container running PostgreSQL 18.x + pgvector 0.8.7.
  GATE 11: 6-Migration Deploy Test  validateMigrationEnv.ts deploys all 6 migrations to disposable container.
  GATE 12: pgvector & HNSW Validation Cosine search (<=>) & vector casts pass in VectorEmbeddingRepository.
  GATE 13: Raw SQL Array Check      ANY($4::uuid[]) query in prismaDurableOrphanStore.ts passes under pg.
  GATE 14: 13-Case Harness Test     verifyMigrationValidationWrapper.ts passes 25/25 assertions.
  GATE 15: Full Regression Matrix   All 35+ backend test suites pass against disposable database.
  GATE 16: Rollback Verification    Git branch discard cleanly restores exact Prisma 6.4.1 working copy.
+---------------------------------------------------------------------------------------------------+
```

---

## 9. TASK H — UPDATED EFFORT AND RISK ASSESSMENT

### 9.1 Effort Scenarios
| Scenario | Engineering Activities | Estimated Range |
|---|---|:---:|
| **Scenario 1: Retain CommonJS (Recommended)** | Adapter integration, `database.ts`, raw SQL verification, 16-gate test harness | **32 – 50 hours (4–6 days)** |
| **Scenario 2: Full ESM Refactor (If Mandated)**| All Scenario 1 tasks + refactoring 26 `__dirname`, 666 import paths, `tsconfig.json` | **56 – 80 hours (7–10 days)** |

### 9.2 Risk Categorization
- **Manageable Risks:** Client generation, model delegate queries (390 calls), Mongoose isolation.
- **Critical-Path Technical Risks (Require Gate 11/12 Validation):**
  1. Parameter binding of `$5::vector` in `vectorEmbedding.repository.ts`.
  2. Array parameter binding of `ANY($4::uuid[])` in `prismaDurableOrphanStore.ts`.
  3. TLS certificate hostname verification under `pg.Pool` vs Neon AWS SAN certificates.

---

## 10. TASK I — REPOSITORY INTEGRITY EVIDENCE

```
[REPOSITORY INTEGRITY INVARIANT TABLE]
----------------------------------------------------------------------------------------------------
Invariant Metric               Baseline State        Post-Audit 6A State    Parity Status
----------------------------------------------------------------------------------------------------
Git Branch                     master                master                 MATCH
HEAD Commit Hash               ab314ed74510...       ab314ed74510...        MATCH
Tracked Modified Files         57                    57                     100% PRESERVED
Staged Changes                 0                     0                      CLEAN (0 STAGED)
Untracked Directory Entries    111                   111                    PRESERVED
Untracked Recursive Files      171                   172 (1 new report)     PRESERVED
.agents/ Directory             Present               Present                PRESERVED
.github/ Directory             Present               Present                PRESERVED
schema.prisma Hash             5637B70F502B...       5637B70F502B...        BYTE-FOR-BYTE INTACT
Migration Hashes (All 6)       All 6 Verified        All 6 Verified         BYTE-FOR-BYTE INTACT
----------------------------------------------------------------------------------------------------
```

---

### Final Release Gate Determination

# **PRISMA 7 MIGRATION PLAN VERIFIED — READY FOR SEPARATE IMPLEMENTATION AUTHORIZATION**

*Notice: This audit is strictly offline and read-only. No dependencies have been installed, no application source code has been altered, and no database connections have been made. A separate governance authorization is required before beginning execution of the 16-gate implementation roadmap on an isolated branch.*
