# CAUSECHAIN — Git Workflow Viva Evidence Ledger

**Repository:** `pvnmahesh-dev/CAUSECHAIN` (`https://github.com/pvnmahesh-dev/CAUSECHAIN`)  
**Verified Default Branch:** `master`  
**Latest `master` Commit (Prior to PR #5 Merge):** `17872d4` (`17872d4eb7dd8b626b99083d608f88208cbfebea`)  
**Development Model:** Solo-Developer Feature/Bug-Fix Branching + Pull Requests + Honest Self-Review + Automated GitHub Actions CI + Non-Destructive Normal Merge Commits

---

## 1. Original Repository Baseline (Before Remediation)

Audited prior to creating workflow infrastructure (`Stage 1`):
- **Pre-Workflow `master` Head:** `6aea158e0389e0d654930eede15f3634784c1b93` (`docs: add CAUSECHAIN engineering and recovery documentation`).
- **Pull Request History:** `0` pull requests existed across the entire GitHub repository (`gh pr list --state all` returned `[]`).
- **CI Configuration:** Only `.github/workflows/staging-backup.yml.template` (manually disabled template) existed; **no** active `.github/workflows/*.yml` CI pipeline existed.
- **PR Templates & Branch Protection:** `.github/PULL_REQUEST_TEMPLATE.md` did not exist; `master` had no active branch protection rules (`HTTP 404: Branch not protected`).
- **Parallel Unmerged Branch:** `ui/arcade-redesign` (`c0544e5` / `62cb4b4`) existed separately from `master` without PR integration.

---

## 2. Pull Request & Merge History Ledger

| PR # | Title | Topic Branch (`head`) → Base | Original Feature/Fix Commit(s) | Sync / Conflict Commit(s) | Merge Commit on `master` | Final Status | Self-Review Evidence |
| :---: | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **#1** | `chore(git): establish CI workflow, PR template, and Git workflow guide` | `chore/git-workflow-and-ci` → `master` | `1028305` | — | `3484831` (`348483133390f686ecefee07890e6a4fcb8b8efd`) | **MERGED** (`2026-12-14T06:50:12Z`) | PR #1 Comment `#issuecomment-7690111562` |
| **#2** | `feat(decisions): add governed status transition endpoint` | `feature/decision-status-workflow` → `master` | `fd8be31` | `c64de5b` (Merge `master` for CI activation) | `6c85d16` (`6c85d162ead60d4f8d1c10db0353546c0d4da4b5`) | **MERGED** (`2026-12-14T06:52:35Z`) | PR #2 Comment `#issuecomment-7690112133` |
| **#3** | `fix(projects): validate status filter and ownership transfer UUIDs` | `fix/project-validation-hardening` → `master` | `280a6a4`, `83e2dbe` (self-review script cleanup) | `689428b` (Merge `master` + `backend/package.json` conflict resolution) | `2504ec8` (`2504ec80a776b425f7f2df9078c2a285100c35bd`) | **MERGED** (`2026-12-14T06:54:54Z`) | PR #3 Comments `#issuecomment-7690112780` & conflict comment |
| **#4** | `chore(integration): unify Hallmark Arcade UI redesign and AI Council mock isolation into master` | `integration/unify-arcade-ui` → `master` | `508eaa4`, `1cb9dbd` (`test:ai-council-mock` + CI) | `a5107b0` (Merge `master` `2504ec8`) | `17872d4` (`17872d4eb7dd8b626b99083d608f88208cbfebea`) | **MERGED** (`2026-12-14T07:07:49Z`) | PR #4 Comments `#issuecomment-7690192404` & `#issuecomment-7690521953` |
| **#5** | `docs(git): add viva evidence ledger and preparation guide` | `docs/git-viva-evidence` → `master` | `b1b3e2c` + this update | Sync `master` (`17872d4`) | *Pending PR #5 merge* | **OPEN (CI Green, Ready to Merge)** | PR #5 Comment `#issuecomment-7690437458` |

**Direct Pull Request Links:**
- **PR #1:** https://github.com/pvnmahesh-dev/CAUSECHAIN/pull/1
- **PR #2:** https://github.com/pvnmahesh-dev/CAUSECHAIN/pull/2
- **PR #3:** https://github.com/pvnmahesh-dev/CAUSECHAIN/pull/3
- **PR #4:** https://github.com/pvnmahesh-dev/CAUSECHAIN/pull/4
- **PR #5:** https://github.com/pvnmahesh-dev/CAUSECHAIN/pull/5

---

## 3. Automated GitHub Actions CI Results (`.github/workflows/ci.yml`)

| Trigger / Target | Run ID | Backend Job (`Backend Typecheck, Build & Security/Contract Suites`) | Frontend Job (`Frontend Lint, Typecheck, Tests & Build`) | Run URL |
| :--- | :---: | :--- | :--- | :--- |
| PR #1 (`chore/git-workflow-and-ci`) | `49229296229` | **PASS** (`31s`) | **PASS** (`45s`) | https://github.com/pvnmahesh-dev/CAUSECHAIN/actions/runs/49229296229 |
| Push to `master` (Merge #1 `3484831`) | `49230206958` | **PASS** (`43s`) | **PASS** (`50s`) | https://github.com/pvnmahesh-dev/CAUSECHAIN/actions/runs/49230206958 |
| PR #2 (`feature/decision-status-workflow`) | `49230386237` | **PASS** (`36s`, includes `test:decision-status`) | **PASS** (`49s`) | https://github.com/pvnmahesh-dev/CAUSECHAIN/actions/runs/49230386237 |
| PR #3 (`fix/project-validation-hardening`) | `49230684475` | **PASS** (`test:decision-status` + `test:project-validation`) | **PASS** | https://github.com/pvnmahesh-dev/CAUSECHAIN/actions/runs/49230684475 |
| Push to `master` (Merge #3 `2504ec8`) | `49230833827` | **PASS** (`45s`, both new suites + all security/contract suites) | **PASS** (`39s`) | https://github.com/pvnmahesh-dev/CAUSECHAIN/actions/runs/49230833827 |
| PR #4 (`integration/unify-arcade-ui`, `1cb9dbd`) | `49231997578` | **PASS** (`37s`, includes `test:ai-council-mock`, `test:decision-status`, `test:project-validation`) | **PASS** (`43s`) | https://github.com/pvnmahesh-dev/CAUSECHAIN/actions/runs/49231997578 |
| Push to `master` (Merge #4 `17872d4`) | `49232618007` | **PASS** (`43s`, unified backend + `test:ai-council-mock`) | **PASS** (`43s`, Arcade UI 18 routes) | https://github.com/pvnmahesh-dev/CAUSECHAIN/actions/runs/49232618007 |
| PR #5 (`docs/git-viva-evidence`, `b1b3e2c`) | `49231498386` | **PASS** (`41s`) | **PASS** (`40s`) | https://github.com/pvnmahesh-dev/CAUSECHAIN/actions/runs/49231498386 |

---

## 4. Detailed Feature & Bug-Fix Implementation Evidence

### 4.1 Feature Branch (`feature/decision-status-workflow`, PR #2)
- **Gap Addressed:** `DecisionStatus` enum (`DRAFT`, `UNDER_REVIEW`, `APPROVED`, `CONTESTED`, `ARCHIVED`), RBAC capabilities (`DECISION_SUBMIT_REVIEW`, `DECISION_APPROVE`), and `decisionRepository.updateStatus()` existed on `master`, but no HTTP route existed to transition decision status.
- **Implemented Files:**
  - `backend/src/controllers/decision.controller.ts` (`ALLOWED_DECISION_STATUS_TRANSITIONS`, `getRequiredCapabilityForStatusTransition()`, `DecisionController.updateStatus()`)
  - `backend/src/routes/decision.routes.ts` (`PATCH /api/projects/:projectId/decisions/:id/status`)
  - `backend/src/tests/verifyDecisionStatusWorkflow.ts` (`12` assertions checking missing/invalid status, disallowed `DRAFT -> APPROVED` skip, `Reporter` `403`, `Responder` `UNDER_REVIEW` allowed & `APPROVED` blocked, cross-project `403`, `Dispatcher` approval `200`, redundant self-transition rejection `400`, and `csrfGuard` `403`)
  - `backend/package.json` (`"test:decision-status"`)
- **Verification Status:** `12/12 PASSED` locally (using injected stub repository) and on GitHub Actions CI run `49230386237` & `49230833827`.

### 4.2 Bug-Fix Branch (`fix/project-validation-hardening`, PR #3)
- **Root Causes Identified:**
  1. `ProjectController.list()` (`GET /api/projects?status=...`) cast raw `req.query.status` directly as `status: status as any`, causing lowercase `?status=active` (matching the API's own lowercase JSON output) or invalid strings to fail inside Prisma with `PrismaClientValidationError` instead of normalizing enums or returning `400 INVALID_PARAMETER`.
  2. `POST /api/projects/:projectId/transfer-ownership` lacked `validateUuidParam('projectId')` on the route and `isValidUuid(newOwnerId)` in `ProjectController.transferOwnership()`, allowing malformed strings such as `"not-a-uuid"` to reach PostgreSQL UUID queries.
- **Self-Review Correction Caught Prior to PR #3 Opening (`83e2dbe`):** Initial commit `280a6a4` accidentally contained `"test:decision-status"` in `backend/package.json` from branch switching; self-review caught and removed it in `83e2dbe` (`chore(test): remove unrelated script from project validation branch`), leaving PR #3 strictly scoped to `project.*` and `verifyProjectValidation.ts`.
- **Implemented Files:**
  - `backend/src/controllers/project.controller.ts` (case/hyphen normalization & `ProjectStatus` validation, `isValidUuid()` check on `newOwnerId`, optional repo DI constructor)
  - `backend/src/routes/project.routes.ts` (`validateUuidParam('projectId')` middleware)
  - `backend/src/tests/verifyProjectValidation.ts` (`7/7` assertions passing locally and on CI)
  - `backend/package.json` (`"test:project-validation"`)

---

## 5. Real Merge Conflict Encountered & Resolved (PR #3, `689428b`)

After PR #2 (`feature/decision-status-workflow`) merged into `master` (`6c85d16`), syncing PR #3 (`fix/project-validation-hardening`) via `git merge master` produced a **genuine content conflict** in `backend/package.json` because both branches appended a new script immediately after `"test:migration-guard"`:

```text
    "test:migration-guard": "tsx src/tests/verifyMigrationValidationWrapper.ts",
<<<<<<< HEAD
    "test:project-validation": "tsx src/tests/verifyProjectValidation.ts",
=======
    "test:decision-status": "tsx src/tests/verifyDecisionStatusWorkflow.ts",
>>>>>>> master
    "migrate:status": "tsx src/scripts/validateMigrationEnv.ts migrate status",
```

- **Resolution (`689428b`):** Preserved **both** `"test:decision-status"` and `"test:project-validation"` plus all existing scripts, stripped all conflict markers cleanly, and re-ran `npm run typecheck`, `npm run build`, `npm run test:decision-status` (`12/12`), `npm run test:project-validation` (`7/7`), `test:crypto`, `test:csrf`, `test:rate-limiter`, `test:security` (`15/15`), and `test:migration-guard` (`25/25`) prior to pushing and passing GitHub Actions CI (`49230684475`).

---

## 6. Preserved Branches & Audit Commands Used

All evidence branches remain intact locally and on `origin` (no `--delete-branch` used on any PR merge):
- `master` (`17872d4` prior to PR #5 merge) — unified backend + Hallmark Arcade UI baseline
- `chore/git-workflow-and-ci` (`1028305`)
- `feature/decision-status-workflow` (`c64de5b` / `fd8be31`)
- `fix/project-validation-hardening` (`689428b` / `83e2dbe` / `280a6a4`)
- `ui/arcade-redesign` (`c0544e5` / `62cb4b4`) — preserved intact as historical development evidence
- `integration/unify-arcade-ui` (`1cb9dbd`) — integrated into `master` via PR #4 (`17872d4`)
- `docs/git-viva-evidence` — open PR #5 targeting `master`

**Key Git & GitHub CLI Commands Executed:**
- `git status`, `git branch -a`, `git log --oneline --decorate --graph`, `git symbolic-ref HEAD`
- `git checkout -b <branch>`, `git diff`, `git add`, `git commit -m "<conventional>"`, `git push -u origin <branch>`
- `git merge master`, `git diff --name-only --diff-filter=U`
- `gh pr create --base master`, `gh pr checks`, `gh run watch`, `gh pr comment`, `gh pr merge <num> --merge`

---

## 7. Scope Transparency: Completed vs Pending / Environment-Dependent Evidence

- **Completed & Verified:** Real branches, real Pull Requests (#1, #2, #3, #4 merged cleanly via normal merge commits; #5 open & CI-verified ready to merge), real solo-developer self-review comments, real `backend/package.json` conflict resolution, real GitHub Actions CI passes across all PRs and `master` merges, and local verification (`test:decision-status` `12/12`, `test:project-validation` `7/7`, `test:ai-council-mock` `9/9`, security suites, and full frontend lint/TSC/auth/api-url/production build).
- **Honest Limitations / Pending:**
  1. Solo-developer workflow uses transparent self-review PR comments instead of external teammate approvals (zero fabricated reviewers).
  2. Live PostgreSQL/MongoDB/Gemini E2E suites (`npm run test:db`, `test:ai-council`, `test:oauth`, `test:realtime`, `test:evidence`) did not execute during this session because local Docker PostgreSQL was stopped; feature and bug-fix tests exercised `DecisionController` and `ProjectController` over HTTP with deterministic repository stubs while preserving live `DecisionRepository` / `ProjectRepository` production paths.
