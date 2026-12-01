# CAUSECHAIN — PHASE 8B.2C.6C
## ISOLATED PRISMA 7 RUNTIME COMPATIBILITY EXPERIMENT REPORT

- **Auditor Role**: Senior Node.js Runtime, TypeScript, Prisma ORM, PostgreSQL Driver, and Application Infrastructure Engineer
- **Repository**: `C:\Users\testp\Desktop\PROJECTS\CAUSECHAIN`
- **Audit Standard**: Controlled Offline Compatibility Investigation
- **Reference Date**: 2026-11-30

---

## 1. EXECUTIVE SUMMARY

Following Phase 8B.2C.6B, this phase sought to conduct controlled runtime compatibility experiments to verify whether Prisma ORM 7 can operate safely in CAUSECHAIN's existing Node.js 22.14 CommonJS backend using a supported generated-client strategy and `@prisma/adapter-pg`.

### Operational Safety Compliance
In accordance with strict safety rules:
- **NO DATABASE CONNECTIONS, MIGRATIONS, PACKAGE INSTALLATIONS, APPLICATION SOURCE MODIFICATIONS, OR DEPLOYMENTS WERE PERFORMED.**
- Experiments were attempted exclusively using existing local files and binaries in isolated scratch directories outside the CAUSECHAIN repository.

### Critical Runtime Finding
When runtime execution of the cached Prisma 7.10.1 CLI was attempted from the local npm cache (`_npx\2778af9cee32ff87`), the CLI immediately crashed with exit code 1:
```text
Unknown error during config file loading: Error: Cannot find package '.../node_modules/jiti/index.js' imported from .../node_modules/c12/dist/index.mjs
```
Investigation revealed that the cached `jiti` package in the npm cache is incomplete (missing `package.json` and `index.js`), preventing `@prisma/config` from dynamically loading configuration files. Furthermore, neither `@prisma/adapter-pg` nor `pg` (`node-postgres`) is installed in `backend/node_modules` or available in any local cache.

Because network access and package installation are strictly prohibited, runtime generation, client loading, and adapter initialization cannot proceed offline.

### Formal Verdict:
```text
EXPERIMENT BLOCKED — REQUIRED LOCAL DEPENDENCIES UNAVAILABLE
```

---

## 2. BASELINE ENVIRONMENT CAPTURE

The exact current execution environment was measured and recorded:

| Environment Property | Measured Value | Reference / Notes |
| :--- | :--- | :--- |
| **Node.js Version** | `v22.14.0` | Active Node runtime |
| **npm Version** | `10.9.2` | Package manager CLI |
| **TypeScript Version (Global/Path)** | `5.9.2` | `tsc -v` output |
| **TypeScript Version (Backend)** | `5.9.3` | `backend/node_modules/typescript` |
| **Operating System** | `Windows_NT 10.0.26300` | Windows 11 x64 |
| **Cached Prisma CLI Version** | `7.10.1` | `_npx\2778af9cee32ff87\node_modules\prisma` |
| **Cached `@prisma/config` Version** | `7.10.1` | `_npx\2778af9cee32ff87\node_modules\@prisma\config` |
| **Installed Prisma CLI (Backend)** | `6.4.1` | `backend/node_modules/prisma` |
| **Installed `@prisma/client` (Backend)**| `6.4.1` | `backend/node_modules/@prisma/client` |
| **`@prisma/adapter-pg` Availability** | **NOT INSTALLED** | Absent from `node_modules` and local cache |
| **`pg` (`node-postgres`) Availability** | **NOT INSTALLED** | Absent from `node_modules` and local cache |
| **CAUSECHAIN Git Branch** | `master` | Verified clean working branch |
| **CAUSECHAIN Git HEAD** | `ab314ed745102158865c38642d83cec9c9e0c4ec` | Historical HEAD matched |
| **Tracked Modified Files** | `57` | Exactly matches baseline |
| **Staged Files** | `0` | Clean staging area |
| **Untracked Entries (Porcelain)** | `111` | Directory entries |
| **Untracked Files (Recursive -uall)** | `175` | Tracked reports (+1 evidence matrix) |
| **Protected Dirs (`.agents`, `.github`)**| **PRESENT** | Intact and unmodified |

---

## 3. EXPERIMENT A — GENERATED CLIENT COMPARISON

The investigation evaluated Candidate A (`prisma-client`) versus Candidate B (`prisma-client-js`):

### Candidate A — Preferred Long-Term Strategy (`provider = "prisma-client"`)
- **Compiler Support**: Statically verified in `build/cli.js`. The generator supports `moduleFormat = "cjs"` to generate CommonJS files.
- **Output Directory Constraint**: An explicit `output` property (e.g. `../src/generated/prisma`) is **mandatory**. Omitting it throws an immediate error (`yUt` in `cli.js`).
- **Import Specifier Blast Radius**: Emitting outside `node_modules` breaks standard `import { ... } from '@prisma/client'`. All 39 consumer files in CAUSECHAIN would fail to resolve at runtime unless a module aliasing mechanism (`module-alias` or `tsconfig-paths`) is registered, or all 39 files are rewritten.
- **Runtime Generation Attempt**: **BLOCKED**. Invoking `cli.js generate` fails due to the corrupted `jiti` cache dependency in `@prisma/config`.

### Candidate B — Legacy Compatibility Strategy (`provider = "prisma-client-js"`)
- **Compiler Support**: Maintained in `build/cli.js` under `Dl.PrismaClientJs = "prisma-client-js"`.
- **Output Directory**: Defaults to `node_modules/.prisma/client` and is re-exported by `@prisma/client`.
- **Import Specifier Preservation**: **100% PRESERVED**. All 39 consumer files continue importing from `@prisma/client` without code churn.
- **Maintenance Status**: Designated as "Legacy Prisma Client JS generator". While functional in Prisma 7, it is slated for eventual deprecation in Prisma 8. It serves as an optimal zero-churn bridge for staging.
- **Runtime Generation Attempt**: **BLOCKED**. Execution halted by the same `jiti` cache failure.

### Candidate Comparison Matrix:

| Criterion | `prisma-client` CJS | `prisma-client-js` |
| :--- | :--- | :--- |
| **Prisma 7.10.1 Generator Support** | Static compiler verified; Runtime **BLOCKED** | Static compiler verified; Runtime **BLOCKED** |
| **CommonJS Output** | Supported (`moduleFormat = "cjs"`) | Supported natively |
| **Existing Imports Preserved** | **NO** (Requires aliasing or 39 rewrites) | **YES** (All 39 `@prisma/client` imports preserved) |
| **Runtime Loading** | CommonJS `require()`; modular files | CommonJS `require()` via `@prisma/client` |
| **TypeScript Compatibility** | Requires `paths` alias in `tsconfig.json` | 100% compatible with existing `tsconfig.json` |
| **Package Maintenance Status** | Active / Target architecture | "Legacy" migration bridge |
| **Long-Term Recommendation** | Target architecture for post-staging refactor | **Recommended primary strategy for Staging** |

---

## 4. EXPERIMENT B — COMMONJS RUNTIME LOADING

### Objective:
Verify whether a Prisma 7 client can be constructed and loaded under Node.js 22.14.0 CommonJS without ESM loader exceptions.

### Execution Record:
- **Sandbox Directory**: `scratch/exp_sandbox/` (outside CAUSECHAIN repository).
- **Target Command**: `node C:\Users\testp\AppData\Local\npm-cache\_npx\2778af9cee32ff87\node_modules\prisma\build\cli.js generate`
- **Exit Code**: `1`
- **Error Output**:
  ```text
  Unknown error during config file loading: Error: Cannot find package 'C:\Users\testp\AppData\Local\npm-cache\_npx\2778af9cee32ff87\node_modules\jiti\index.js' imported from C:\Users\testp\AppData\Local\npm-cache\_npx\2778af9cee32ff87\node_modules\c12\dist\index.mjs
  Did you mean to import "jiti/lib/jiti.cjs"?
  ```
- **Analysis**:
  Prisma 7 configuration loading relies on `c12`, which attempts an ESM import of `jiti/index.js`. Because the cached `jiti` package in the npm cache is truncated (containing only `dist/babel.cjs`), Node's ESM loader crashes before the CLI can parse the schema or generate the client.
- **Status**: **`BLOCKED — REQUIRED LOCAL DEPENDENCIES INCOMPLETE`**.

---

## 5. EXPERIMENT C — ADAPTER COMMONJS COMPATIBILITY (`@prisma/adapter-pg`)

### Objective:
Verify that `@prisma/adapter-pg` can be loaded via CommonJS `require()` under Node.js 22.14.0.

### Investigation & Findings:
- Package availability search:
  - `backend/node_modules/@prisma/adapter-pg`: NOT PRESENT.
  - Global npm modules: NOT PRESENT.
  - npm cache directories: NOT PRESENT.
- Because downloading or installing packages is strictly prohibited by safety rules, runtime loading cannot be tested.
- **Status**: **`BLOCKED — @prisma/adapter-pg NOT AVAILABLE LOCALLY`**.

### Required Test for Future Authorized Phase:
When package installation is authorized in a dedicated sandbox:
```bash
node -e "const { PrismaPg } = require('@prisma/adapter-pg'); console.log('PrismaPg loaded:', typeof PrismaPg);"
```

---

## 6. EXPERIMENT D — PRISMA CONFIGURATION BEHAVIOR

### Entry Point & Syntax:
Statically verified from `prisma/package.json` (`./config` export) and `@prisma/config/dist/index.d.ts`:
```typescript
import { defineConfig, env } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    url: env('DIRECT_URL') || env('DATABASE_URL'),
  },
});
```

### Command Routing Matrix:

| Command | Expected Configuration Behavior | Database Connection Required? | Experiment Result |
| :--- | :--- | :--- | :--- |
| `prisma generate` | Reads `schema` path; `datasource.url` is optional | No | Static verified; Runtime **BLOCKED (jiti)** |
| `prisma migrate deploy` | Reads `datasource.url` (must point to `DIRECT_URL`) | Yes in real execution; do not run | Statically verified (`cli.js` line 1599268) |
| `prisma migrate status` | Reads `datasource.url` (must point to `DIRECT_URL`) | Yes in real execution; do not run | Statically verified (`cli.js` line 1599268) |
| `Prisma runtime` | Bypasses `prisma.config.ts`; uses adapter passed to client | Database connection required | Statically verified from client API |

---

## 7. EXPERIMENT E — STRICT TLS CONFIGURATION (`sslmode=verify-full`)

### Staging Security Policy:
The required staging policy is **`sslmode=verify-full`**. It must never be weakened to `sslmode=require`.

### Driver Status:
- Testing `pg.Pool` with synthetic TLS certificates requires `pg` (`node-postgres`).
- Filesystem inspection confirms `pg` is **NOT INSTALLED** locally.
- **Status**: **`BLOCKED — TLS DRIVER EXPERIMENT NOT AVAILABLE LOCALLY`**.

### Test Design for Future Authorized Phase:
When authorized, Gate 6 must execute synthetic TLS handshake tests against a local Node.js TLS server:
1. **Valid Certificate & Matching SAN Hostname**: Connection succeeds.
2. **Valid Certificate & Mismatched Hostname**: Handshake rejected with `ERR_TLS_CERT_ALTNAME_INVALID`.
3. **Self-Signed / Untrusted CA**: Handshake rejected with `UNABLE_TO_VERIFY_LEAF_SIGNATURE`.
4. **Expired Certificate**: Handshake rejected with `CERT_HAS_EXPIRED`.

---

## 8. EXPERIMENT F — DRIVER POOL LIFECYCLE

Without a real database connection, the pool and adapter shutdown lifecycle was audited statically:

### Proposed Lifecycle Sequence (`backend/src/models/index.ts` & `server.ts`):
1. **Startup**:
   ```typescript
   import { Pool } from 'pg';
   import { PrismaPg } from '@prisma/adapter-pg';
   import { PrismaClient } from '@prisma/client';

   const pool = new Pool({
     connectionString: process.env.DATABASE_URL,
     max: 10,
     connectionTimeoutMillis: 15000,
     idleTimeoutMillis: 30000,
   });

   const adapter = new PrismaPg(pool);
   export const prisma = new PrismaClient({ adapter });
   ```
2. **Shutdown Handling (`SIGTERM`/`SIGINT`)**:
   - `server.close()` stops HTTP listeners.
   - Socket.IO gracefully disconnects active client rooms.
   - `await prisma.$disconnect()` cleanly disconnects Prisma runtime query engines.
   - **`await pool.end()`** MUST be invoked explicitly. `$disconnect()` does NOT terminate the external `pg.Pool`.
3. **Idempotence**: Guard pool shutdown with a boolean flag (`isShuttingDown`) to avoid double-closure errors.

---

## 9. EXPERIMENT G — RAW SQL SERIALIZATION FINDINGS

### 1. Vector Parameter (`backend/src/repositories/vectorEmbedding.repository.ts`, Line 64)
- **Expression**: `INSERT INTO decision_vector_embeddings (...) VALUES ($1, $2, $3, $4, $5::vector, $6, $7)`
- **Bound Value**: `$5` receives `JSON.stringify(embedding)`.
- **Mechanism**: The parameter is passed as a string (`text`). The PostgreSQL type cast `$5::vector` explicitly invokes pgvector's `vector_in()` input parser.
- **Driver Compatibility**: Fully compatible with `pg.Pool` parameter binding, provided the parameter remains a serialized JSON string.

### 2. UUID Array Parameter (`backend/src/services/storage/prismaDurableOrphanStore.ts`, Line 142)
- **Expression**: `SELECT ... FROM durable_orphan_storage_objects WHERE id = ANY($4::uuid[])`
- **Bound Value**: `$4` receives a JavaScript string array `string[]`.
- **Mechanism**: `pg` formats JavaScript arrays as PostgreSQL array literals (`'{id1, id2}'`). The SQL cast `$4::uuid[]` instructs PostgreSQL to parse the elements as UUIDs.
- **Verification Requirement**: Gate 8 unit test must verify that `pg` binds the array without requiring manual string formatting.

---

## 10. EXPERIMENT H — ARCHITECTURE RECOMMENDATION

### Strategy Comparison:
1. **Strategy A (`prisma-client` with CJS)**: Modern generator, but requires custom output path and runtime path-aliasing for 39 consumer files.
2. **Strategy B (`prisma-client-js` as Bridge)**: Zero-churn migration path for Staging. Preserves all 39 import paths and confines application code modifications strictly to the 5 instantiation files.
3. **Strategy C (Full ESM Conversion)**: High-risk refactor requiring 666 import rewrites and 26 `__dirname` fixes.

### Final Recommendation:
Adopt **Strategy B (`prisma-client-js`)** as the primary strategy for the Staging migration. Defer Strategy A and full ESM conversion to a dedicated post-staging modernization sprint.

---

## 11. BLOCKED & UNVERIFIED EXPERIMENTS SUMMARY

| Experiment | Status | Blocker Reason | Required Unblocking Action |
| :--- | :--- | :--- | :--- |
| **CLI Runtime Execution** | **BLOCKED** | Corrupted `jiti` in npm cache | Authorized clean package download |
| **Client Generation** | **BLOCKED** | Corrupted `jiti` in npm cache | Authorized clean package download |
| **Adapter Loading** | **BLOCKED** | `@prisma/adapter-pg` absent | Authorized package installation in sandbox |
| **TLS Driver Handshake** | **BLOCKED** | `pg` absent | Authorized package installation in sandbox |
| **Live Raw SQL Binding** | **NOT VERIFIED** | No local PostgreSQL instance | Authorized local integration test |

---

## 12. REPOSITORY INTEGRITY

Post-audit verification confirms 100% integrity across all repository baseline metrics:

- **Branch**: `master`
- **HEAD Commit**: `ab314ed745102158865c38642d83cec9c9e0c4ec`
- **Tracked Modified Files**: `57` (Unchanged, 0 staged)
- **Untracked Directory Entries**: `111` collapsed / `175` recursive
- **Protected Directories**: `.agents/` and `.github/` intact
- **SHA-256 Hashes**:
  - `schema.prisma`: `5637B70F502BC9094CFF31FBD44A1634C19CE0122470FF10F33098F483728757`
  - Migration 1: `FFB56F13D94E2E587971EBAE5F7DF237D5B9C01D104B3EB4A8BE5DAFF9EADA5F`
  - Migration 2: `1BAFDE6DF2F9637EB3EADA502F27696210F18B7DD6C9FA4C3E2640FA2D5CF9B7`
  - Migration 3: `6CFBF5DDA6C2D815531B81BDEEC057A37646B9C37D5C2A3B6463B768AF7C7C0D`
  - Migration 4: `1E3A1E41EC35A451083B2BACED1E5ED75053DE23CB8181762787C910FBD59419`
  - Migration 5: `7FC619B803A04A6644EF3A6802FB71979831B61ED3ED1FB1AF982387AAD7C4DC`
  - Migration 6: `7C9686527F0F7E8A692E6EC13AA42C1879140E987EEAD6237C01267D442B5865`

---

## 13. SEPARATE AUTHORIZATION REQUIREMENTS

Implementation must not begin without explicit, separate authorization. The next phase will require:
1. **Authorization to create an isolated sandbox branch** outside `master`.
2. **Authorization to install target dependencies** (`prisma@^7.10.0`, `@prisma/client@^7.10.0`, `@prisma/adapter-pg@^7.10.0`, `pg@^8.13.0`, `@types/pg`) in the isolated sandbox.
3. **Execution of Gate 3 and Gate 6** in the sandbox to verify adapter loading and TLS handshake before any CAUSECHAIN application code is touched.

---

## 14. FINAL VERDICT

```text
EXPERIMENT BLOCKED — REQUIRED LOCAL DEPENDENCIES UNAVAILABLE
```

---
*End of Report Phase 8B.2C.6C.*
