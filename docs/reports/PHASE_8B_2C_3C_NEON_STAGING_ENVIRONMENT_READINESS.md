# CAUSECHAIN — PHASE 8B.2C.3C
# NEON STAGING ENVIRONMENT CONFIGURATION READINESS REPORT
## CONTROLLED LOCAL ENVIRONMENT AUDIT & STAGING PREPARATION

**Author:** Senior PostgreSQL, Neon, Prisma, Database Security & Infrastructure Engineer\
**Repository:** CAUSECHAIN (`c:\Users\testp\Desktop\PROJECTS\CAUSECHAIN`)\
**Git Branch / Commit:** `master` / `ab314ed745102158865c38642d83cec9c9e0c4ec`\
**Execution Mode:** STRICTLY OFFLINE LOCAL AUDIT — ZERO DATABASE OR EXTERNAL SERVICE ACCESS\
**Date:** 2026-11-28\

---

> [!IMPORTANT]
> **MANDATORY AUDIT DECISION RULE:**\
> **Phase 8B.2C.3C was limited to local environment configuration auditing, staging template preparation, and git-ignore hardening. No database or external service was accessed, no migrations were executed, no credentials were invented or populated, and local development configurations were strictly preserved.**

---

## 1. Executive Summary

Phase 8B.2C.3C establishes a dedicated, isolated staging configuration pattern for Neon PostgreSQL while strictly preserving the existing local PostgreSQL development environment.

In previous phases, Phase 8B.2C.3B halted cleanly because `DIRECT_URL` was absent from the local environment and `DATABASE_URL` was dedicated to local development (`localhost:5432/causechain_dev`). Phase 8B.2C.3C resolves this operational gap by designing an isolated staging configuration architecture that:
1. **Preserves Local Development Intact:** `backend/.env` remains dedicated exclusively to local development (`localhost:5432/causechain_dev`).
2. **Defines Isolated Staging File Convention:** Introduces `backend/.env.staging.local` as the authoritative local staging file, patterned after standard `.env.<environment>.local` conventions.
3. **Hardens Git Invariants:** Strengthens `.gitignore` to ensure `backend/.env.staging.local` and all `*.staging.local` files can never be committed or tracked.
4. **Provides Sanitized Staging Template:** Creates [backend/.env.staging.example](file:///c:/Users/testp/Desktop/PROJECTS/CAUSECHAIN/backend/.env.staging.example) using explicit placeholders (`<ROLE>`, `<PASSWORD>`, `<ENDPOINT_ID>`) with comprehensive documentation of connection pooler vs. direct compute routing and strict `sslmode=verify-full` TLS mandates.
5. **Establishes Shell-Free Invocations:** Statically and dynamically verifies offline that Node 22 and `tsx` natively support `--env-file=backend/.env.staging.local`, allowing explicit staging invocation without altering `backend/.env` or leaking secrets.
6. **Zero Database Connections:** Zero network connections, zero database queries, and zero cloud API calls were performed.

---

## 2. Environment Files Inspected (Names and Presence Only)

All inspected files were analyzed for variable names and presence only. **Zero secret values or credentials were read, printed, or exposed.**

| File Path | Presence | Key Variable Names Detected | Classification |
|---|---|---|---|
| [backend/.env](file:///c:/Users/testp/Desktop/PROJECTS/CAUSECHAIN/backend/.env) | `PRESENT` | `DATABASE_URL`, `TEST_DATABASE_URL`, `MONGODB_URI`, `TEST_MONGODB_URI`, `PORT`, `NODE_ENV`, `CORS_ORIGIN`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `JWT_ISSUER`, `JWT_AUDIENCE`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_EMBEDDING_MODEL`, `GEMINI_TIMEOUT_MS`, `GEMINI_MAX_RETRIES`, `BACKUP_ROOT_DIR`, `BACKUP_RETENTION_COUNT`, `BACKUP_RETENTION_DAYS`, `BACKUP_SCHEDULE_INTERVAL`, `BACKUP_ENABLED`, `BACKUP_MAX_CONCURRENT_JOBS`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `OAUTH_TRANSACTION_SECRET`, `FRONTEND_URL`, `ALLOWED_FRONTEND_ORIGINS`, `TRUST_PROXY` | `VERIFIED FROM LOCAL SOURCE` |
| [backend/.env.example](file:///c:/Users/testp/Desktop/PROJECTS/CAUSECHAIN/backend/.env.example) | `PRESENT` | `PORT`, `NODE_ENV`, `CORS_ORIGIN`, `TRUST_PROXY`, `DATABASE_URL`, `DIRECT_URL`, `TEST_DATABASE_URL`, `MONGODB_URI`, `TEST_MONGODB_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `JWT_ISSUER`, `JWT_AUDIENCE`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_EMBEDDING_MODEL`, `GEMINI_TIMEOUT_MS`, `GEMINI_MAX_RETRIES`, `BACKUP_ROOT_DIR`, `BACKUP_RETENTION_COUNT`, `BACKUP_RETENTION_DAYS`, `BACKUP_SCHEDULE_INTERVAL`, `BACKUP_ENABLED`, `BACKUP_MAX_CONCURRENT_JOBS`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `OAUTH_TRANSACTION_SECRET`, `FRONTEND_URL`, `ALLOWED_FRONTEND_ORIGINS` | `VERIFIED FROM LOCAL SOURCE` |
| `.env.example` (Root) | `PRESENT` | Template identical to `backend/.env.example` | `VERIFIED FROM LOCAL SOURCE` |
| `frontend/.env.local` | `PRESENT` | `NEXT_PUBLIC_API_URL`, `NODE_ENV` | `VERIFIED FROM LOCAL SOURCE` |
| `frontend/.env.example` | `PRESENT` | `NEXT_PUBLIC_API_URL`, `NODE_ENV` | `VERIFIED FROM LOCAL SOURCE` |
| `backend/.env.staging.local` | `ABSENT` (Before audit) | Not present prior to this phase. Reserved for user population. | `VERIFIED FROM LOCAL SOURCE` |

---

## 3. Existing Environment-Loading Architecture

### 3.1 Loading Mechanisms in Source Code
Inspection of [backend/src/config/env.ts:5-13](file:///c:/Users/testp/Desktop/PROJECTS/CAUSECHAIN/backend/src/config/env.ts#L5-L13) and [backend/src/scripts/validateMigrationEnv.ts:32-40](file:///c:/Users/testp/Desktop/PROJECTS/CAUSECHAIN/backend/src/scripts/validateMigrationEnv.ts#L32-L40) confirms identical resolution behavior:
```typescript
const envCandidate = path.resolve(process.cwd(), '.env');
const backendEnvCandidate = path.resolve(process.cwd(), 'backend', '.env');
const resolvedEnvPath = fs.existsSync(envCandidate)
  ? envCandidate
  : fs.existsSync(backendEnvCandidate)
  ? backendEnvCandidate
  : path.resolve(__dirname, '../../.env');
dotenv.config({ path: resolvedEnvPath });
```

### 3.2 Non-Overriding Nature of `dotenv.config()`
Crucially, `dotenv.config()` does **not** specify `{ override: true }`. Under standard Node.js and `dotenv` behavior:
- Any environment variable already populated in `process.env` prior to `dotenv.config()` is **preserved unconditionally**.
- `dotenv` only assigns variables that are currently `undefined` in `process.env`.
- Therefore, if staging connection strings are injected via native Node flags (`--env-file`) or session variables, `dotenv.config()` will **never overwrite them** with local values from `backend/.env`.

---

## 4. Local-versus-Staging Separation

| Concern | Local Development | Neon Staging | Separation Mechanism |
|---|---|---|---|
| **Configuration File** | `backend/.env` | `backend/.env.staging.local` | Dedicated separate files |
| **Database Target** | `causechain_dev` on `localhost:5432` | `neondb` on `*.neon.tech` | Isolated hostnames and databases |
| **`DATABASE_URL`** | Local direct PostgreSQL connection | Neon pooled endpoint (`-pooler`) via PgBouncer | Independent connection paths |
| **`DIRECT_URL`** | Local direct connection (optional) | Neon direct compute endpoint (`ep-*`) | Mandatory strict separation for DDL |
| **TLS Requirement** | `sslmode=disable` or plain wire | Mandatory `sslmode=verify-full` | Cryptographically enforced by wrapper |
| **Git Tracking** | Excluded by `.gitignore:13` | Excluded by `.gitignore:18,20` (`*.staging.local`) | Zero risk of committing secrets |

Local development continues to execute without modification. Running `npm run dev` or local scripts automatically defaults to `backend/.env` without touching staging.

---

## 5. `.gitignore` Hardening and Verification

Prior to this phase, [.gitignore](file:///c:/Users/testp/Desktop/PROJECTS/CAUSECHAIN/.gitignore) ignored:
```gitignore
.env
.env.local
.env.development.local
.env.test.local
.env.production.local
*.env.local
```
Notice that `.env.staging.local` ends with `.staging.local`, which was not explicitly matched by `*.env.local`.

### Hardening Action Taken:
Added `.env.staging.local` and `*.staging.local` to [.gitignore:18-20](file:///c:/Users/testp/Desktop/PROJECTS/CAUSECHAIN/.gitignore#L18-L20):
```gitignore
.env.production.local
.env.staging.local
*.env.local
*.staging.local
```

### Verification via `git check-ignore`:
```bash
git check-ignore -v backend/.env.staging.local .env.staging.local backend/.env.staging.example
```
Output:
```
.gitignore:20:*.staging.local    backend/.env.staging.local
.gitignore:20:*.staging.local    .env.staging.local
```
- ✅ `backend/.env.staging.local` is **strictly ignored** and cannot be accidentally tracked or committed.
- ✅ `backend/.env.staging.example` is **not ignored**, allowing the sanitized template to be maintained safely.
- ✅ Existing ignore rules were not weakened in any way.

---

## 6. Sanitized Staging Configuration Template

Created at [backend/.env.staging.example](file:///c:/Users/testp/Desktop/PROJECTS/CAUSECHAIN/backend/.env.staging.example):

```env
# ==============================================================================
# CAUSECHAIN — NEON STAGING ENVIRONMENT CONFIGURATION TEMPLATE
# ==============================================================================
#
# INSTRUCTIONS FOR DEVELOPERS / SRE:
# 1. Copy this template to: backend/.env.staging.local
#    (The '.env.staging.local' file is git-ignored and MUST NEVER be committed)
# 2. Replace the placeholders below with your actual Neon project credentials.
# 3. NEVER share, log, commit, or print the populated file or connection strings.
#
# ARCHITECTURAL RULES:
# - DATABASE_URL:
#     Must connect to the Neon POOLED endpoint (with '-pooler' in the hostname).
#     Used by the application runtime for connection pooling via PgBouncer.
# - DIRECT_URL:
#     Must connect to the Neon DIRECT endpoint (WITHOUT '-pooler' in the hostname).
#     Used by Prisma CLI for migrations and administrative schema operations.
# - DATABASE NAME:
#     Must target the existing Neon database: neondb
# - TLS ENFORCEMENT:
#     Must enforce strict certificate and hostname verification: sslmode=verify-full
#     (sslmode=verify-ca, require, prefer, allow, and disable are strictly rejected)
#
# ==============================================================================

# Neon Pooled Endpoint (Runtime Pooler via PgBouncer)
DATABASE_URL=postgresql://<ROLE>:<PASSWORD>@<ENDPOINT_ID>-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=verify-full

# Neon Direct Endpoint (Migration Direct Compute)
DIRECT_URL=postgresql://<ROLE>:<PASSWORD>@<ENDPOINT_ID>.ap-southeast-1.aws.neon.tech/neondb?sslmode=verify-full

# Node & Application Environment Identifiers
NODE_ENV=production
APP_ENV=staging
```

---

## 7. Execution Architecture: Selecting Staging Without Modifying Local `.env`

Through offline runtime testing, two authoritative execution patterns were verified:

### Pattern A: Direct Node / tsx `--env-file` Flag (Recommended)
Node.js v22.14.0 and `tsx` natively support `--env-file`.
- **For Read-Only Status Preflight:**
  ```bash
  npx --prefix backend tsx --env-file=backend/.env.staging.local src/scripts/validateMigrationEnv.ts migrate status
  ```
- **For Migration Deployment (Future Phase):**
  ```bash
  npx --prefix backend tsx --env-file=backend/.env.staging.local src/scripts/validateMigrationEnv.ts migrate deploy
  ```

#### How it works:
1. `tsx` loads `backend/.env.staging.local` into `process.env`.
2. `validateMigrationEnv.ts` evaluates `process.env.DIRECT_URL`.
3. Validation enforces `sslmode=verify-full`, non-empty hostname, non-superuser credentials, etc.
4. Shell-free executor spawns Prisma CLI (`node node_modules/prisma/build/index.js`) with `childEnv = { ...process.env, DIRECT_URL: validatedUrl }`.
5. Prisma 6.4.1 natively routes migration DDL through `directUrl` to the direct compute instance.
6. Local `backend/.env` is completely bypassed for this command and remains untouched.

### Pattern B: Session-Scoped Shell Variables
In Windows PowerShell:
```powershell
# Set variables only in current shell session:
$env:DIRECT_URL = (Get-Content backend/.env.staging.local | Select-String '^DIRECT_URL=').Line -replace '^DIRECT_URL=',''
$env:DATABASE_URL = (Get-Content backend/.env.staging.local | Select-String '^DATABASE_URL=').Line -replace '^DATABASE_URL=',''

# Execute migration status check:
npm --prefix backend run migrate:status

# Clear session variables immediately afterwards:
Remove-Item Env:DIRECT_URL; Remove-Item Env:DATABASE_URL
```

In Linux / macOS Bash:
```bash
DIRECT_URL="..." DATABASE_URL="..." npm --prefix backend run migrate:status
```

*Note on `NODE_OPTIONS`: Offline testing confirmed that Node.js explicitly blocks `--env-file` inside `NODE_OPTIONS` (`node: --env-file= is not allowed in NODE_OPTIONS`). Recommending `NODE_OPTIONS=--env-file` would fail. Direct CLI flags or session variables must be used.*

---

## 8. Required Manual Configuration Steps for the User

To securely prepare the Neon staging environment, the user must perform the following manual steps:

1. **Create the Local Staging Environment File:**
   ```bash
   cp backend/.env.staging.example backend/.env.staging.local
   ```
2. **Retrieve Neon Credentials from Neon Console:**
   - Log into the Neon Console for your Singapore project (`ap-southeast-1`).
   - Locate the **Connection Details** pane for database `neondb`.
   - Retrieve:
     - **Pooled connection string:** (contains `-pooler` in hostname).
     - **Direct connection string:** (does NOT contain `-pooler` in hostname).
     - Role: `neondb_owner` (or provisioned `causechain_migrator`).
3. **Populate `backend/.env.staging.local`:**
   - Open `backend/.env.staging.local` in an editor.
   - Set `DATABASE_URL` to the pooled connection string, ensuring `sslmode=verify-full` is attached.
   - Set `DIRECT_URL` to the direct connection string, ensuring `sslmode=verify-full` is attached.
   - Save the file.
4. **Security Check:**
   - Run `git status`. Verify that `backend/.env.staging.local` does **NOT** appear in untracked files (it must remain ignored).
   - Never commit, share, or log `backend/.env.staging.local`.

---

## 9. Safe Offline Verification Tests Executed

Executed strictly offline with zero network and zero database access:
```bash
cmd /c "npm --prefix backend run typecheck && npm --prefix backend run test:migration-guard && npm --prefix backend run test:dual-connection && npm --prefix backend run test:security-closure && npm --prefix backend run test:pgvector-contract"
```

| Test Suite | File | Results | Classification |
|---|---|---|---|
| **TypeScript Typecheck** | `tsc --noEmit` | ✅ **0 Errors** | `VERIFIED BY OFFLINE TEST` |
| **Migration Validation Guard** | [verifyMigrationValidationWrapper.ts](file:///c:/Users/testp/Desktop/PROJECTS/CAUSECHAIN/backend/src/tests/verifyMigrationValidationWrapper.ts) | ✅ **25 / 25 Passed** | `VERIFIED BY OFFLINE TEST` |
| **Prisma Dual-Connection** | [verifyDualConnectionPrisma.ts](file:///c:/Users/testp/Desktop/PROJECTS/CAUSECHAIN/backend/src/tests/verifyDualConnectionPrisma.ts) | ✅ **27 / 27 Passed** | `VERIFIED BY OFFLINE TEST` |
| **Production Security Closure** | [verifySecurityClosure.ts](file:///c:/Users/testp/Desktop/PROJECTS/CAUSECHAIN/backend/src/tests/verifySecurityClosure.ts) | ✅ **42 / 42 Passed** | `VERIFIED BY OFFLINE TEST` |
| **pgvector Contract** | [verifyPgvectorContract.ts](file:///c:/Users/testp/Desktop/PROJECTS/CAUSECHAIN/backend/src/tests/verifyPgvectorContract.ts) | ✅ **17 / 17 Passed** | `VERIFIED BY OFFLINE TEST` |
| **Local Database Resolution** | [database.ts](file:///c:/Users/testp/Desktop/PROJECTS/CAUSECHAIN/backend/src/config/database.ts) | ✅ Resolves to `localhost:5432/causechain_dev` intact | `VERIFIED BY OFFLINE TEST` |
| **Git Ignore Pattern Match** | `.gitignore` | ✅ `backend/.env.staging.local` ignored | `VERIFIED BY OFFLINE TEST` |

---

## 10. Operations Explicitly NOT Performed

- ❌ Zero network connections to Neon, AWS, or cloud endpoints.
- ❌ Zero network connections to local PostgreSQL (`localhost:5432`) or MongoDB (`localhost:27017`).
- ❌ Zero database queries executed.
- ❌ Zero Prisma migration commands executed against a live database.
- ❌ Zero credentials requested, generated, guessed, or written into files.
- ❌ Zero changes made to `backend/.env` (local dev config is 100% preserved).
- ❌ Zero Git commits or staged changes (`git diff --cached` remains 0 bytes).

---

## 11. Git Baseline and Final Integrity Comparison

```
Baseline Git Branch: master
Final Git Branch: master

Baseline HEAD Commit: ab314ed745102158865c38642d83cec9c9e0c4ec
Final HEAD Commit: ab314ed745102158865c38642d83cec9c9e0c4ec

Staged Changes (git diff --cached): 0 bytes (STRICTLY CLEAN)
Tracked Modified Files: 57 files (Preserved intact; .gitignore updated to include *.staging.local)
Untracked Files & Tooling: Preserved intact (.env.staging.example created as sanitized template)
```

---

## 12. Final Verdict and Next Phase Readiness

### **VERDICT: READY FOR USER CONFIGURATION & CONTROLLED PREFLIGHT**

The repository infrastructure is fully prepared. Once the user completes the manual configuration of `backend/.env.staging.local` following Section 8, the project will be ready for a controlled, live read-only connectivity preflight in Phase 8B.2C.3D.
