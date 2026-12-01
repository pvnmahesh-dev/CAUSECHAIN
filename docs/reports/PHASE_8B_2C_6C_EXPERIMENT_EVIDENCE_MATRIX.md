# CAUSECHAIN — PHASE 8B.2C.6C
## EXPERIMENT EVIDENCE MATRIX

> **Audit Standard**: Strictly Offline, Non-Mutating Forensic Investigation.\
> **Repository**: `C:\Users\testp\Desktop\PROJECTS\CAUSECHAIN`\
> **Date**: 2026-11-30\
> **Final Verdict**: `EXPERIMENT BLOCKED — REQUIRED LOCAL DEPENDENCIES UNAVAILABLE`

---

### COMPREHENSIVE EXPERIMENT EVIDENCE TABLE

| Experiment ID | Objective | Target Environment | Exact Test Performed | Exit Code | Evidence Source | Limitations & Failure Cause | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **EXP-01** | Capture exact Node.js, npm, TypeScript, and OS baseline | Host Windows 11 x64, Node 22.14.0 | Evaluated `process.version`, `npm -v`, `tsc -v`, `os.release()` via `scratch/check_baseline_6c.js` | 0 | `process.version`, `execSync` output | None; baseline environment fully verified | **COMPLETED** |
| **EXP-02** | Inspect cached Prisma 7.10.1 packages | Local npm cache (`_npx\2778af9cee32ff87`) | Read `package.json` for `prisma` (7.10.1), `@prisma/config` (7.10.1) | 0 | `_npx\2778af9cee32ff87\node_modules` | Prisma 7 CLI and config packages present in npm cache | **COMPLETED** |
| **EXP-03** | Verify availability of `@prisma/adapter-pg` | `backend/node_modules` & `_npx` cache | Checked filesystem existence of `@prisma/adapter-pg` across workspace and cache | 0 (Check completed) | `fs.existsSync` across workspace & cache | `@prisma/adapter-pg` is absent from all local locations | **BLOCKED — DEPENDENCY UNAVAILABLE** |
| **EXP-04** | Verify availability of `pg` (`node-postgres`) | `backend/node_modules` & `_npx` cache | Checked filesystem existence of `pg` across workspace and cache | 0 (Check completed) | `fs.existsSync` across workspace & cache | `pg` is absent from all local locations | **BLOCKED — DEPENDENCY UNAVAILABLE** |
| **EXP-05** | Attempt runtime execution of cached Prisma 7 CLI (`prisma -v`) | Node 22.14.0, cached CLI bundle | `execFileSync(process.execPath, [cliPath, '-v'])` | 1 | CLI process execution output | `c12` fails to resolve `jiti/index.js` because cached `jiti` is incomplete | **BLOCKED — CACHED DEPENDENCY CORRUPTED** |
| **EXP-06** | Attempt runtime client generation (Candidate A: `prisma-client` CJS) | Node 22.14.0, isolated scratch sandbox | Attempted `prisma generate` with synthetic schema (`provider = "prisma-client"`) | 1 | CLI process execution | Blocked by `jiti/index.js` missing dependency in `@prisma/config` | **BLOCKED — CLI RUNTIME CRASH** |
| **EXP-07** | Attempt runtime client generation (Candidate B: `prisma-client-js`) | Node 22.14.0, isolated scratch sandbox | Attempted `prisma generate` with synthetic schema (`provider = "prisma-client-js"`) | 1 | CLI process execution | Blocked by `jiti/index.js` missing dependency in `@prisma/config` | **BLOCKED — CLI RUNTIME CRASH** |
| **EXP-08** | CommonJS runtime loading test of generated client | Node 22.14.0 CommonJS | Attempted `require()` of generated client files in scratch directory | N/A | Node runtime module loader | No client files could be generated due to EXP-06/EXP-07 failure | **BLOCKED — PREREQUISITE GENERATION FAILED** |
| **EXP-09** | CommonJS runtime loading test of `@prisma/adapter-pg` | Node 22.14.0 CommonJS | Attempted `require('@prisma/adapter-pg')` | N/A | Node runtime module loader | Package is not installed locally; network install prohibited | **BLOCKED — @prisma/adapter-pg NOT AVAILABLE LOCALLY** |
| **EXP-10** | Verify Prisma 7 configuration entry point (`prisma/config`) | Node 22.14.0, `@prisma/config` | Inspected `@prisma/config/dist/index.d.ts` and `prisma/package.json` | 0 | Cached TypeScript declarations | Static declaration verified (`defineConfig`, `env`); runtime blocked by EXP-05 | **STATICALLY VERIFIED / RUNTIME BLOCKED** |
| **EXP-11** | Verify strict TLS driver behavior (`sslmode=verify-full`) | Node 22.14.0, `pg.Pool` | Synthetic TLS handshake test against local test server | N/A | Node `tls` & `pg` driver | `pg` driver is not installed locally; network install prohibited | **BLOCKED — TLS DRIVER EXPERIMENT NOT AVAILABLE LOCALLY** |
| **EXP-12** | Inspect driver pool lifecycle and shutdown mechanics | Node 22.14.0, `src/models/index.ts` | Static audit of Express shutdown and `$disconnect()` mechanics | 0 | `src/models/index.ts`, `server.ts` | Identifies that `pool.end()` must be called explicitly in Prisma 7 | **STATICALLY VERIFIED** |
| **EXP-13** | Audit `$5::vector` parameter serialization | `backend/src/repositories/vectorEmbedding.repository.ts` | Code inspection of parameter binding (`JSON.stringify(embedding)`) | 0 | Repository source code | Parameter passed as string literal, cast by PostgreSQL `::vector` | **STATICALLY VERIFIED (Test Designed)** |
| **EXP-14** | Audit `ANY($4::uuid[])` array parameter serialization | `backend/src/services/storage/prismaDurableOrphanStore.ts` | Code inspection of UUID string array binding | 0 | Storage service source code | Parameter passed as `string[]`, formatted as literal array by `pg` | **STATICALLY VERIFIED (Test Designed)** |
| **EXP-15** | Repository baseline and hash integrity check | Git repository, SHA-256 | Evaluated git status, HEAD, and SHA-256 for schema & 6 migration files | 0 | `scratch/check_baseline_6c.js` | 100% hash parity verified; master branch clean | **COMPLETED** |

---

### SUMMARY OF BLOCKED STATUSES & CAUSES

1. **`BLOCKED — DEPENDENCY UNAVAILABLE` (EXP-03, EXP-04)**:
   Neither `@prisma/adapter-pg` nor `pg` is installed in `backend/node_modules` or available in local npm cache. Under strict offline rules, installing them is prohibited.
2. **`BLOCKED — CACHED DEPENDENCY CORRUPTED` (EXP-05, EXP-06, EXP-07, EXP-08)**:
   The cached Prisma 7.10.1 CLI bundle contains an incomplete `jiti` dependency in `_npx\2778af9cee32ff87\node_modules\jiti`, which causes `@prisma/config` (`c12`) to throw `Cannot find package '.../jiti/index.js'` when any CLI command is executed.
3. **`BLOCKED — TLS DRIVER EXPERIMENT NOT AVAILABLE LOCALLY` (EXP-11)**:
   Testing `pg.Pool` with `sslmode=verify-full` requires `pg`, which is absent.
4. **`BLOCKED — @prisma/adapter-pg NOT AVAILABLE LOCALLY` (EXP-09)**:
   Loading the adapter under CommonJS requires the package files, which are absent.
