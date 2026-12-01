# CAUSECHAIN — PHASE 8B.2C.6B
## FILE-LEVEL IMPLEMENTATION INVENTORY & BLAST RADIUS

> **Audit Standard**: Forensic offline static assessment. Zero modifications performed during audit.
> **Target Modernization**: Prisma ORM 7 upgrade with PostgreSQL driver adapter.

### SUMMARY METRICS

| Category | Count | Primary Impact |
| :--- | :--- | :--- |
| **Total Unique Files in Blast Radius** | **68** | Direct/indirect impact of Prisma ORM 7 modernization |
| **Files Importing @prisma/client** | **39** | Specifier retention (Legacy prisma-client-js) or aliasing |
| **PrismaClient Instantiation Sites** | **5** | Driver adapter ({ adapter: new PrismaPg(pool) }) injection |
| **Files with Prisma Model/Query Calls** | **60** | API call compatibility and query behavior |
| **Files Using Interactive Transactions** | **14** | PgBouncer transaction mode connection pinning check |
| **Raw SQL Call Sites** | **66** | Parameter binding ($5::vector, ANY($4::uuid[])) |
| **Configuration & Deployment Files** | **5** | Schema, config, wrapper, Docker, package manifests |

---

### SECTION 1: PRISMACLIENT INSTANTIATION SITES (CRITICAL IMPACT)

These 5 files instantiate `new PrismaClient()` and MUST be modified to initialize and inject the `@prisma/adapter-pg` driver adapter with connection pooling.

| Relative Path | Current Instantiation | Required Change | Risk | Verification Test |
| :--- | :--- | :--- | :--- | :--- |
| `backend/src/models/index.ts` | Direct `new PrismaClient()` | Inject `{ adapter: new PrismaPg(pool) }` | **Medium** | Unit & integration runtime tests; connection verification |
| `backend/src/tests/verifyDualConnectionPrisma.ts` | Direct `new PrismaClient()` | Inject `{ adapter: new PrismaPg(pool) }` | **Medium** | Unit & integration runtime tests; connection verification |
| `backend/src/tests/verifyPhase8B2B2Runtime.ts` | Direct `new PrismaClient()` | Inject `{ adapter: new PrismaPg(pool) }` | **Medium** | Unit & integration runtime tests; connection verification |
| `backend/src/tests/verifyProductionRuntime.ts` | Direct `new PrismaClient()` | Inject `{ adapter: new PrismaPg(pool) }` | **Medium** | Unit & integration runtime tests; connection verification |
| `backend/src/tests/verifyStagingDeploymentReadiness.ts` | Direct `new PrismaClient()` | Inject `{ adapter: new PrismaPg(pool) }` | **Medium** | Unit & integration runtime tests; connection verification |

---

### SECTION 2: CONFIGURATION, SCHEMA & DEPLOYMENT FILES

| Relative Path | Category | Current Behavior | Required Modification | Risk |
| :--- | :--- | :--- | :--- | :--- |
| `backend/prisma/schema.prisma` | schema | Defines datasource db with provider, url, directUrl; generator client { provider = "prisma-client-js" } | Remove url and directUrl from datasource db block; optionally retain provider = "prisma-client-js" or switch to "prisma-client" with output | **Medium** |
| `backend/prisma.config.ts` | configuration | File currently does not exist (new file) | Create new prisma.config.ts defining defineConfig({ schema, datasource: { url: env("DIRECT_URL") || env("DATABASE_URL") } }) | **Low** |
| `backend/src/scripts/validateMigrationEnv.ts` | migration-wrapper | Validates DIRECT_URL / DATABASE_URL TLS and credentials; executes child process with prisma migrate deploy | Ensure childEnv.DIRECT_URL is explicitly forwarded; verify compatibility with Prisma 7 CLI loadConfigFromFile | **Medium** |
| `backend/Dockerfile` | deployment | Multi-stage Docker build executing npm run build and starting node dist/server.js | Ensure npx prisma generate runs during build stage; ensure prisma.config.ts is copied or compiled | **Low** |
| `backend/package.json` | package-manifest | Dependencies include prisma ^6.4.1 and @prisma/client ^6.4.1; CommonJS mode | Update prisma and @prisma/client to ~7.10.x; add @prisma/adapter-pg and pg (@types/pg) | **Medium** |

---

### SECTION 3: COMPLETE FILE-BY-FILE AUDIT INVENTORY (68 FILES)

| # | Relative File Path | Category | Imports @prisma/client | Prisma Calls | Raw SQL Sites | Transactions | Required Modification |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `backend/Dockerfile` | deployment | No | 0 | 0 | No | **Configuration Update** |
| 2 | `backend/package.json` | package-manifest | No | 0 | 0 | No | **Configuration Update** |
| 3 | `backend/prisma.config.ts` | configuration | No | 0 | 0 | No | **Configuration Update** |
| 4 | `backend/prisma/schema.prisma` | schema | No | 0 | 0 | No | **Configuration Update** |
| 5 | `backend/src/config/database.ts` | model/config | Yes (0 symbols) | 5 | 1 | No | None (Preserve imports via legacy generator) |
| 6 | `backend/src/controllers/analytics.controller.ts` | controller | Yes (0 symbols) | 5 | 0 | No | None (Preserve imports via legacy generator) |
| 7 | `backend/src/controllers/auth.controller.ts` | controller | Yes (0 symbols) | 8 | 0 | No | None (Preserve imports via legacy generator) |
| 8 | `backend/src/controllers/billing.controller.ts` | controller | Yes (0 symbols) | 1 | 0 | No | None (Preserve imports via legacy generator) |
| 9 | `backend/src/controllers/decision.controller.ts` | controller | Yes (0 symbols) | 12 | 0 | Yes (1 tx) | None (Preserve imports via legacy generator) |
| 10 | `backend/src/controllers/evidence.controller.ts` | controller | Yes (0 symbols) | 2 | 0 | Yes (1 tx) | None (Preserve imports via legacy generator) |
| 11 | `backend/src/controllers/health.controller.ts` | source | No | 2 | 2 | No | None (Preserve imports via legacy generator) |
| 12 | `backend/src/controllers/relationship.controller.ts` | controller | Yes (0 symbols) | 4 | 0 | No | None (Preserve imports via legacy generator) |
| 13 | `backend/src/controllers/scenario.controller.ts` | controller | Yes (0 symbols) | 4 | 0 | No | None (Preserve imports via legacy generator) |
| 14 | `backend/src/middleware/errorHandler.ts` | model/config | Yes (0 symbols) | 7 | 0 | No | None (Preserve imports via legacy generator) |
| 15 | `backend/src/models/index.ts` | source | No | 0 | 0 | No | **Update Instantiation (Adapter)** |
| 16 | `backend/src/realtime/realtime.service.ts` | model/config | Yes (0 symbols) | 16 | 2 | Yes (2 tx) | None (Preserve imports via legacy generator) |
| 17 | `backend/src/repositories/alternative.repository.ts` | repository | Yes (0 symbols) | 8 | 0 | No | None (Preserve imports via legacy generator) |
| 18 | `backend/src/repositories/analytics.repository.ts` | source | No | 15 | 9 | No | None (Preserve imports via legacy generator) |
| 19 | `backend/src/repositories/assumption.repository.ts` | repository | Yes (0 symbols) | 8 | 0 | No | None (Preserve imports via legacy generator) |
| 20 | `backend/src/repositories/decision.repository.ts` | repository | Yes (0 symbols) | 30 | 3 | Yes (4 tx) | None (Preserve imports via legacy generator) |
| 21 | `backend/src/repositories/decisionRelationship.repository.ts` | repository | Yes (0 symbols) | 20 | 4 | Yes (1 tx) | None (Preserve imports via legacy generator) |
| 22 | `backend/src/repositories/project.repository.ts` | repository | Yes (0 symbols) | 32 | 7 | Yes (3 tx) | None (Preserve imports via legacy generator) |
| 23 | `backend/src/repositories/refreshToken.repository.ts` | repository | Yes (0 symbols) | 14 | 4 | Yes (1 tx) | None (Preserve imports via legacy generator) |
| 24 | `backend/src/repositories/scenario.repository.ts` | repository | Yes (0 symbols) | 7 | 0 | No | None (Preserve imports via legacy generator) |
| 25 | `backend/src/repositories/user.repository.ts` | repository | Yes (0 symbols) | 9 | 0 | No | None (Preserve imports via legacy generator) |
| 26 | `backend/src/repositories/vectorEmbedding.repository.ts` | source | No | 5 | 5 | No | None (Preserve imports via legacy generator) |
| 27 | `backend/src/scripts/validateMigrationEnv.ts` | migration-wrapper | No | 0 | 0 | No | **Configuration Update** |
| 28 | `backend/src/services/auth/googleOAuth.service.ts` | service | Yes (0 symbols) | 17 | 1 | No | None (Preserve imports via legacy generator) |
| 29 | `backend/src/services/backup/crossDbReconciliation.service.ts` | source | No | 1 | 0 | No | None (Preserve imports via legacy generator) |
| 30 | `backend/src/services/backup/postgresBackup.service.ts` | source | No | 1 | 1 | No | None (Preserve imports via legacy generator) |
| 31 | `backend/src/services/evidenceDeletion.service.ts` | service | Yes (0 symbols) | 2 | 0 | Yes (1 tx) | None (Preserve imports via legacy generator) |
| 32 | `backend/src/services/evidenceIngestion.service.ts` | service | Yes (0 symbols) | 1 | 0 | No | None (Preserve imports via legacy generator) |
| 33 | `backend/src/services/evidenceReconciliation.service.ts` | service | Yes (0 symbols) | 1 | 0 | No | None (Preserve imports via legacy generator) |
| 34 | `backend/src/services/gemini/orchestrator.service.ts` | source | No | 3 | 0 | No | None (Preserve imports via legacy generator) |
| 35 | `backend/src/services/gemini/rag/ragPipeline.service.ts` | source | No | 2 | 0 | No | None (Preserve imports via legacy generator) |
| 36 | `backend/src/services/gemini/tools/councilTools.ts` | source | No | 11 | 0 | No | None (Preserve imports via legacy generator) |
| 37 | `backend/src/services/payment/payment.service.ts` | service | Yes (0 symbols) | 23 | 3 | Yes (4 tx) | None (Preserve imports via legacy generator) |
| 38 | `backend/src/services/payment/payment.types.ts` | service | Yes (0 symbols) | 1 | 0 | No | None (Preserve imports via legacy generator) |
| 39 | `backend/src/services/storage/prismaDurableOrphanStore.ts` | service | Yes (0 symbols) | 12 | 8 | Yes (2 tx) | None (Preserve imports via legacy generator) |
| 40 | `backend/src/tests/runTests.ts` | source | No | 1 | 1 | No | None (Preserve imports via legacy generator) |
| 41 | `backend/src/tests/verifyAdvancedFeatures.ts` | test | Yes (0 symbols) | 28 | 0 | No | None (Preserve imports via legacy generator) |
| 42 | `backend/src/tests/verifyAiCouncil.ts` | source | No | 11 | 0 | No | None (Preserve imports via legacy generator) |
| 43 | `backend/src/tests/verifyAuthLifecycle.ts` | test | Yes (0 symbols) | 13 | 0 | No | None (Preserve imports via legacy generator) |
| 44 | `backend/src/tests/verifyAuthMiddleware.ts` | test | Yes (0 symbols) | 4 | 0 | No | None (Preserve imports via legacy generator) |
| 45 | `backend/src/tests/verifyBillingPayment.ts` | source | No | 22 | 0 | No | None (Preserve imports via legacy generator) |
| 46 | `backend/src/tests/verifyContextResolution.ts` | test | Yes (0 symbols) | 13 | 0 | No | None (Preserve imports via legacy generator) |
| 47 | `backend/src/tests/verifyDecisionApi.ts` | test | Yes (0 symbols) | 44 | 0 | No | None (Preserve imports via legacy generator) |
| 48 | `backend/src/tests/verifyDecisionConcurrency.ts` | test | Yes (0 symbols) | 42 | 2 | Yes (2 tx) | None (Preserve imports via legacy generator) |
| 49 | `backend/src/tests/verifyDisasterRecoverySimulation.ts` | source | No | 1 | 0 | No | None (Preserve imports via legacy generator) |
| 50 | `backend/src/tests/verifyDualConnectionPrisma.ts` | test | Yes (0 symbols) | 5 | 0 | No | **Update Instantiation (Adapter)** |
| 51 | `backend/src/tests/verifyEvidenceConcurrencyAndRecovery.ts` | source | No | 4 | 2 | Yes (1 tx) | None (Preserve imports via legacy generator) |
| 52 | `backend/src/tests/verifyEvidenceSecurity.ts` | test | Yes (0 symbols) | 36 | 0 | No | None (Preserve imports via legacy generator) |
| 53 | `backend/src/tests/verifyGoogleOAuth.ts` | source | No | 11 | 0 | No | None (Preserve imports via legacy generator) |
| 54 | `backend/src/tests/verifyHybridLayer.ts` | test | Yes (0 symbols) | 14 | 1 | No | None (Preserve imports via legacy generator) |
| 55 | `backend/src/tests/verifyLiveGemini.ts` | source | No | 7 | 1 | No | None (Preserve imports via legacy generator) |
| 56 | `backend/src/tests/verifyLlmEvaluation.ts` | source | No | 13 | 2 | No | None (Preserve imports via legacy generator) |
| 57 | `backend/src/tests/verifyPgvectorContract.ts` | source | No | 4 | 0 | No | None (Preserve imports via legacy generator) |
| 58 | `backend/src/tests/verifyPhase535Closure.ts` | source | No | 4 | 3 | No | None (Preserve imports via legacy generator) |
| 59 | `backend/src/tests/verifyPhase8B2B2Runtime.ts` | source | No | 0 | 0 | No | **Update Instantiation (Adapter)** |
| 60 | `backend/src/tests/verifyProductionRuntime.ts` | source | No | 1 | 0 | No | **Update Instantiation (Adapter)** |
| 61 | `backend/src/tests/verifyProjectDiscovery.ts` | test | Yes (0 symbols) | 15 | 0 | No | None (Preserve imports via legacy generator) |
| 62 | `backend/src/tests/verifyRbacLayer.ts` | test | Yes (0 symbols) | 27 | 0 | No | None (Preserve imports via legacy generator) |
| 63 | `backend/src/tests/verifyRealtimeCollaboration.ts` | source | No | 34 | 0 | Yes (4 tx) | None (Preserve imports via legacy generator) |
| 64 | `backend/src/tests/verifyRefreshToken.ts` | source | No | 3 | 2 | No | None (Preserve imports via legacy generator) |
| 65 | `backend/src/tests/verifyRelationalLayer.ts` | test | Yes (0 symbols) | 11 | 2 | Yes (1 tx) | None (Preserve imports via legacy generator) |
| 66 | `backend/src/tests/verifyStagingDeploymentReadiness.ts` | source | No | 0 | 0 | No | **Update Instantiation (Adapter)** |
| 67 | `backend/src/types/auth.ts` | model/config | Yes (0 symbols) | 1 | 0 | No | None (Preserve imports via legacy generator) |
| 68 | `backend/src/types/entities.ts` | model/config | Yes (0 symbols) | 1 | 0 | No | None (Preserve imports via legacy generator) |

---

### SECTION 4: RAW SQL SITES AUDIT (66 CALL SITES)

All 66 raw SQL sites categorized by parameter safety and driver serialization:

| # | File Path | Line | Method | Statement Type | Parameter Types & Serialization Notes | Classification |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `backend/src/config/database.ts` | 46 | `$queryRaw` | String Call | Standard parameterized interpolation | Review Placeholder Binding |
| 2 | `backend/src/controllers/health.controller.ts` | 72 | `$queryRaw` | String Call | Standard parameterized interpolation | Review Placeholder Binding |
| 3 | `backend/src/controllers/health.controller.ts` | 135 | `$queryRaw` | String Call | Standard parameterized interpolation | Review Placeholder Binding |
| 4 | `backend/src/realtime/realtime.service.ts` | 446 | `$executeRaw` | String Call | Standard parameterized interpolation | Review Placeholder Binding |
| 5 | `backend/src/realtime/realtime.service.ts` | 517 | `$queryRaw` | String Call | Standard parameterized interpolation | Review Placeholder Binding |
| 6 | `backend/src/repositories/analytics.repository.ts` | 88 | `$queryRaw` | String Call | Standard parameterized interpolation | Review Placeholder Binding |
| 7 | `backend/src/repositories/analytics.repository.ts` | 109 | `$queryRaw` | String Call | Standard parameterized interpolation | Review Placeholder Binding |
| 8 | `backend/src/repositories/analytics.repository.ts` | 137 | `$queryRaw` | String Call | Standard parameterized interpolation | Review Placeholder Binding |
| 9 | `backend/src/repositories/analytics.repository.ts` | 144 | `$queryRaw` | String Call | Standard parameterized interpolation | Review Placeholder Binding |
| 10 | `backend/src/repositories/analytics.repository.ts` | 324 | `$queryRaw` | String Call | Standard parameterized interpolation | Review Placeholder Binding |
| 11 | `backend/src/repositories/analytics.repository.ts` | 347 | `$queryRaw` | String Call | Standard parameterized interpolation | Review Placeholder Binding |
| 12 | `backend/src/repositories/analytics.repository.ts` | 386 | `$queryRaw` | String Call | Standard parameterized interpolation | Review Placeholder Binding |
| 13 | `backend/src/repositories/analytics.repository.ts` | 398 | `$queryRaw` | String Call | Standard parameterized interpolation | Review Placeholder Binding |
| 14 | `backend/src/repositories/analytics.repository.ts` | 409 | `$queryRaw` | String Call | Standard parameterized interpolation | Review Placeholder Binding |
| 15 | `backend/src/repositories/decision.repository.ts` | 275 | `$queryRaw` | String Call | Standard parameterized interpolation | Review Placeholder Binding |
| 16 | `backend/src/repositories/decision.repository.ts` | 344 | `$queryRaw` | String Call | Standard parameterized interpolation | Review Placeholder Binding |
| 17 | `backend/src/repositories/decision.repository.ts` | 380 | `$queryRaw` | String Call | Standard parameterized interpolation | Review Placeholder Binding |
| 18 | `backend/src/repositories/decisionRelationship.repository.ts` | 89 | `$queryRaw` | String Call | Standard parameterized interpolation | Review Placeholder Binding |
| 19 | `backend/src/repositories/decisionRelationship.repository.ts` | 165 | `$queryRaw` | String Call | Standard parameterized interpolation | Review Placeholder Binding |
| 20 | `backend/src/repositories/decisionRelationship.repository.ts` | 334 | `$queryRaw` | String Call | Standard parameterized interpolation | Review Placeholder Binding |
| 21 | `backend/src/repositories/decisionRelationship.repository.ts` | 393 | `$queryRaw` | String Call | Standard parameterized interpolation | Review Placeholder Binding |
| 22 | `backend/src/repositories/project.repository.ts` | 249 | `$queryRaw` | String Call | Standard parameterized interpolation | Review Placeholder Binding |
| 23 | `backend/src/repositories/project.repository.ts` | 258 | `$queryRaw` | String Call | Standard parameterized interpolation | Review Placeholder Binding |
| 24 | `backend/src/repositories/project.repository.ts` | 296 | `$queryRaw` | String Call | Standard parameterized interpolation | Review Placeholder Binding |
| 25 | `backend/src/repositories/project.repository.ts` | 325 | `$queryRaw` | String Call | Standard parameterized interpolation | Review Placeholder Binding |
| 26 | `backend/src/repositories/project.repository.ts` | 368 | `$queryRaw` | String Call | Standard parameterized interpolation | Review Placeholder Binding |
| 27 | `backend/src/repositories/project.repository.ts` | 392 | `$queryRaw` | String Call | Standard parameterized interpolation | Review Placeholder Binding |
| 28 | `backend/src/repositories/project.repository.ts` | 441 | `$queryRaw` | String Call | Standard parameterized interpolation | Review Placeholder Binding |
| 29 | `backend/src/repositories/refreshToken.repository.ts` | 144 | `$queryRaw` | String Call | Standard parameterized interpolation | Review Placeholder Binding |
| 30 | `backend/src/repositories/refreshToken.repository.ts` | 171 | `$queryRaw` | String Call | Standard parameterized interpolation | Review Placeholder Binding |
| 31 | `backend/src/repositories/refreshToken.repository.ts` | 181 | `$executeRaw` | String Call | Standard parameterized interpolation | Review Placeholder Binding |
| 32 | `backend/src/repositories/refreshToken.repository.ts` | 236 | `$executeRaw` | String Call | Standard parameterized interpolation | Review Placeholder Binding |
| 33 | `backend/src/repositories/vectorEmbedding.repository.ts` | 40 | `$executeRawUnsafe` | String Call | Vector literal ($5::vector) string binding (Positional placeholders $1..$n) | Review Placeholder Binding |
| 34 | `backend/src/repositories/vectorEmbedding.repository.ts` | 103 | `$queryRawUnsafe` | String Call | Vector literal ($5::vector) string binding (Positional placeholders $1..$n) | Review Placeholder Binding |
| 35 | `backend/src/repositories/vectorEmbedding.repository.ts` | 142 | `$executeRawUnsafe` | String Call | Vector literal ($5::vector) string binding (Positional placeholders $1..$n) | Review Placeholder Binding |
| 36 | `backend/src/repositories/vectorEmbedding.repository.ts` | 156 | `$queryRawUnsafe` | String Call | Vector literal ($5::vector) string binding (Positional placeholders $1..$n) | Review Placeholder Binding |
| 37 | `backend/src/repositories/vectorEmbedding.repository.ts` | 167 | `$executeRawUnsafe` | String Call | Vector literal ($5::vector) string binding (Positional placeholders $1..$n) | Review Placeholder Binding |
| 38 | `backend/src/services/auth/googleOAuth.service.ts` | 272 | `$queryRaw` | String Call | Standard parameterized interpolation | Review Placeholder Binding |
| 39 | `backend/src/services/backup/postgresBackup.service.ts` | 86 | `$queryRaw` | String Call | Standard parameterized interpolation | Review Placeholder Binding |
| 40 | `backend/src/services/payment/payment.service.ts` | 291 | `$queryRaw` | String Call | Standard parameterized interpolation | Review Placeholder Binding |
| 41 | `backend/src/services/payment/payment.service.ts` | 476 | `$queryRaw` | String Call | Standard parameterized interpolation | Review Placeholder Binding |
| 42 | `backend/src/services/payment/payment.service.ts` | 691 | `$queryRaw` | String Call | Standard parameterized interpolation | Review Placeholder Binding |
| 43 | `backend/src/services/storage/prismaDurableOrphanStore.ts` | 106 | `$queryRawUnsafe` | String Call | Standard parameterized interpolation (Positional placeholders $1..$n) | Review Placeholder Binding |
| 44 | `backend/src/services/storage/prismaDurableOrphanStore.ts` | 212 | `$queryRawUnsafe` | String Call | Standard parameterized interpolation (Positional placeholders $1..$n) | Review Placeholder Binding |
| 45 | `backend/src/services/storage/prismaDurableOrphanStore.ts` | 236 | `$queryRawUnsafe` | String Call | Standard parameterized interpolation (Positional placeholders $1..$n) | Review Placeholder Binding |
| 46 | `backend/src/services/storage/prismaDurableOrphanStore.ts` | 295 | `$queryRawUnsafe` | String Call | Standard parameterized interpolation (Positional placeholders $1..$n) | Review Placeholder Binding |
| 47 | `backend/src/services/storage/prismaDurableOrphanStore.ts` | 355 | `$queryRawUnsafe` | String Call | Standard parameterized interpolation (Positional placeholders $1..$n) | Review Placeholder Binding |
| 48 | `backend/src/services/storage/prismaDurableOrphanStore.ts` | 387 | `$queryRawUnsafe` | String Call | Standard parameterized interpolation (Positional placeholders $1..$n) | Review Placeholder Binding |
| 49 | `backend/src/services/storage/prismaDurableOrphanStore.ts` | 425 | `$queryRawUnsafe` | String Call | Standard parameterized interpolation (Positional placeholders $1..$n) | Review Placeholder Binding |
| 50 | `backend/src/services/storage/prismaDurableOrphanStore.ts` | 461 | `$queryRawUnsafe` | String Call | Standard parameterized interpolation (Positional placeholders $1..$n) | Review Placeholder Binding |
| 51 | `backend/src/tests/runTests.ts` | 51 | `$executeRawUnsafe` | String Call | Standard parameterized interpolation (Positional placeholders $1..$n) | Review Placeholder Binding |
| 52 | `backend/src/tests/verifyDecisionConcurrency.ts` | 314 | `$queryRaw` | String Call | Standard parameterized interpolation | Review Placeholder Binding |
| 53 | `backend/src/tests/verifyDecisionConcurrency.ts` | 411 | `$queryRaw` | String Call | Standard parameterized interpolation | Review Placeholder Binding |
| 54 | `backend/src/tests/verifyEvidenceConcurrencyAndRecovery.ts` | 318 | `$queryRawUnsafe` | String Call | Standard parameterized interpolation (Positional placeholders $1..$n) | Review Placeholder Binding |
| 55 | `backend/src/tests/verifyEvidenceConcurrencyAndRecovery.ts` | 325 | `$queryRawUnsafe` | String Call | Standard parameterized interpolation (Positional placeholders $1..$n) | Review Placeholder Binding |
| 56 | `backend/src/tests/verifyHybridLayer.ts` | 102 | `$queryRaw` | String Call | Standard parameterized interpolation | Review Placeholder Binding |
| 57 | `backend/src/tests/verifyLiveGemini.ts` | 215 | `$queryRawUnsafe` | String Call | Standard parameterized interpolation (Positional placeholders $1..$n) | Review Placeholder Binding |
| 58 | `backend/src/tests/verifyLlmEvaluation.ts` | 65 | `$executeRawUnsafe` | String Call | Standard parameterized interpolation (Positional placeholders $1..$n) | Review Placeholder Binding |
| 59 | `backend/src/tests/verifyLlmEvaluation.ts` | 428 | `$executeRawUnsafe` | String Call | Standard parameterized interpolation (Positional placeholders $1..$n) | Review Placeholder Binding |
| 60 | `backend/src/tests/verifyPhase535Closure.ts` | 103 | `$queryRaw` | String Call | Standard parameterized interpolation | Review Placeholder Binding |
| 61 | `backend/src/tests/verifyPhase535Closure.ts` | 104 | `$queryRaw` | String Call | Standard parameterized interpolation | Review Placeholder Binding |
| 62 | `backend/src/tests/verifyPhase535Closure.ts` | 133 | `$queryRaw` | String Call | Standard parameterized interpolation | Review Placeholder Binding |
| 63 | `backend/src/tests/verifyRefreshToken.ts` | 51 | `$queryRaw` | String Call | Standard parameterized interpolation | Review Placeholder Binding |
| 64 | `backend/src/tests/verifyRefreshToken.ts` | 107 | `$queryRaw` | String Call | Standard parameterized interpolation | Review Placeholder Binding |
| 65 | `backend/src/tests/verifyRelationalLayer.ts` | 53 | `$queryRaw` | String Call | Standard parameterized interpolation | Review Placeholder Binding |
| 66 | `backend/src/tests/verifyRelationalLayer.ts` | 336 | `$queryRaw` | String Call | Standard parameterized interpolation | Review Placeholder Binding |
