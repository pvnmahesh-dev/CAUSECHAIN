# CAUSECHAIN — Git Workflow & Engineering Guide

**Repository:** `pvnmahesh-dev/CAUSECHAIN`  
**Verified Default Branch:** `master`  
**Development Model:** Solo-Developer Feature/Fix Branching + Pull Requests + Self-Review + Automated CI

---

## 1. CAUSECHAIN Git Workflow Overview

CAUSECHAIN uses a trunk-centered Pull Request workflow adapted honestly for **solo engineering**:
- Every non-trivial change—features, bug fixes, CI maintenance, or engineering documentation—is developed on a short-lived topic branch created from `master`.
- Work is pushed to `origin` and proposed via a formal GitHub Pull Request targeting `master`.
- Before merging, the solo developer runs automated tests locally, inspects GitHub Actions CI results (`.github/workflows/ci.yml`), conducts a documented **self-review** against `.github/PULL_REQUEST_TEMPLATE.md`, and merges only after verification passes.

---

## 2. Default Branch Responsibilities (`master`)

- **Verified Default Branch:** `master` (confirmed via `git symbolic-ref HEAD` and `gh repo view`).
- **Stability Contract:** `master` must remain buildable, lint-clean, type-safe, and free of exposed secrets or unverified WIP code.
- **No Direct Feature/Bug-Fix Commits on `master`:** Topic branches isolate in-progress work so `master` always represents a clean integration baseline.
- **History Preservation:** Never rewrite public history (`git push --force`, `git reset --hard` on pushed refs, or rebasing merged branches).

---

## 3. Feature Branch Workflow (`feature/<feature-name>`)

Used for new endpoints, UI workflows, or non-breaking functional enhancements (e.g., `feature/decision-status-workflow`):

```powershell
git checkout master
git pull origin master
git checkout -b feature/decision-status-workflow

# Implement minimal, focused changes + unit/integration tests
git status
git diff
npm run typecheck --prefix backend

git add backend/src/controllers/decision.controller.ts backend/src/routes/decision.routes.ts backend/src/tests/verifyDecisionStatusWorkflow.ts backend/package.json
git commit -m "feat(decisions): add governed status transition endpoint"
git push -u origin feature/decision-status-workflow
```

---

## 4. Bug-Fix Branch Workflow (`fix/<bug-description>`)

Used to isolate a reproducible defect, add a regression test, and verify the fix cleanly (e.g., `fix/project-validation-hardening`):

```powershell
git checkout master
git pull origin master
git checkout -b fix/project-validation-hardening

# Reproduce failure first, apply minimal fix, verify regression test passes
git diff
git add backend/src/controllers/project.controller.ts backend/src/routes/project.routes.ts backend/src/tests/verifyProjectValidation.ts backend/src/tests/verifyProjectDiscovery.ts backend/package.json
git commit -m "fix(projects): validate status filter and ownership transfer UUIDs"
git push -u origin fix/project-validation-hardening
```

---

## 5. Maintenance & Documentation Branch Workflows

- **Maintenance (`chore/<task-name>`):** CI pipelines, PR templates, build/tooling hygiene (e.g., `chore/git-workflow-and-ci`).
- **Documentation (`docs/<documentation-name>`):** Architecture docs, runbooks, viva evidence, and onboarding guides (e.g., `docs/viva-evidence-and-prep`).

---

## 6. Commit Message Conventions

CAUSECHAIN follows **Conventional Commits** (`<type>(<scope>): <imperative summary>`):

| Prefix | Meaning | Example |
| :--- | :--- | :--- |
| `feat` | New user/API capability | `feat(decisions): add governed status transition endpoint` |
| `fix` | Reproducible bug fix | `fix(projects): validate status filter and ownership transfer UUIDs` |
| `chore` | CI, tooling, templates, maintenance | `chore(git): establish CI pipeline, PR template, and Git workflow guide` |
| `docs` | Documentation updates only | `docs(git): record PR viva evidence and preparation guide` |
| `security` | Security hardening or invariant closure | `security: complete production security closure and database TLS validation` |
| `test` | Standalone test additions/updates | `test(decisions): add status transition RBAC regression tests` |

Rules:
- Use imperative mood, lowercase description, no trailing period.
- Keep commits atomic—never bundle `.env` files, build artifacts (`dist/`, `.next/`), or unrelated refactors.

---

## 7. Pull Request Creation

Every topic branch opens a Pull Request targeting `master` using `.github/PULL_REQUEST_TEMPLATE.md`:

```powershell
gh pr create --base master --head feature/decision-status-workflow --title "feat(decisions): add governed status transition endpoint" --body-file pr_body.md
```

Required PR sections:
1. Summary & problem description
2. Implementation details & files changed
3. Exact local & CI testing commands + observed pass/fail counts
4. Security considerations & regression risks
5. Honest solo-developer self-review checklist

---

## 8. Solo-Developer Self-Review Process

Because CAUSECHAIN is developed individually (`pvnmahesh-dev`), we **never fabricate external reviewers or fake approvals** (GitHub itself enforces `Cannot approve your own pull request` when branch rules require external reviews). Instead, the developer executes a disciplined self-review before merging:

1. Verify `base` branch is `master` (`gh pr view <num> --json baseRefName,headRefName`).
2. Inspect the full remote PR diff (`gh pr diff <num>`).
3. Confirm every changed hunk belongs strictly to the PR's scope (zero accidental edits or secrets).
4. Check RBAC capability enforcement, input validation (`validateParams.ts`), and error contracts.
5. Verify test coverage proves both happy paths and failure boundaries.
6. Confirm GitHub Actions checks are green (`gh pr checks <num>`).
7. Record structured self-review notes directly in a PR comment (`gh pr comment <num> --body "..."`).

---

## 9. Automated CI Checks (`.github/workflows/ci.yml`)

Triggered on `pull_request` and `push` targeting `master`:
- **Job 1 (`frontend-checks`):** `npm ci`, `npm run lint`, `npx tsc --noEmit`, `npm run test:auth` (`40` assertions), `npm run test:api-url` (`31` assertions), and production `NEXT_PUBLIC_API_URL=https://api.causechain.org npm run build`.
- **Job 2 (`backend-checks`):** `npm ci`, `npx prisma generate --schema=prisma/schema.prisma`, `npm run typecheck`, `npm run build`, and offline deterministic security/contract suites (`test:crypto`, `test:csrf`, `test:rate-limiter`, `test:security`, `test:pgvector-contract`, `test:vector-validation`, `test:evidence-concurrency`, `test:migration-guard`, plus `--if-present` feature/bugfix unit suites).

*(Note: Full database/AI live integration tests—such as `npm run test:db` and `test:ai-council`—require local/managed PostgreSQL 16 + `pgvector`, MongoDB 8.0, and Gemini credentials, so they are executed locally against `causechain_test` rather than unauthenticated CI runners.)*

---

## 10. Merge Conflict Handling Procedure

### 10.1 Why Merge Conflicts Occur
Merge conflicts happen when two branches modify overlapping lines in the same file (for example, `backend/package.json` `scripts` or `backend/src/routes/decision.routes.ts`) after diverging from their common ancestor (`merge-base`), and Git cannot safely auto-merge both edits.

### 10.2 Step-by-Step Resolution Protocol
1. **Sync local `master` and merge `master` into the topic branch:**
   ```powershell
   git checkout master
   git pull origin master
   git checkout feature/<branch>
   git merge master
   ```
2. **Identify conflicting files:**
   ```powershell
   git status
   git diff --name-only --diff-filter=U
   ```
3. **Inspect both sides carefully:**
   Conflict markers show current branch (`HEAD`) vs incoming (`master`):
   ```text
   <<<<<<< HEAD
   "test:decision-status": "tsx src/tests/verifyDecisionStatusWorkflow.ts"
   =======
   "test:project-validation": "tsx src/tests/verifyProjectValidation.ts"
   >>>>>>> master
   ```
   You can also inspect original versions using `git show :2:<file>` (ours) and `git show :3:<file>` (theirs).
4. **Choose/combine the correct implementation:**
   Keep valid behavior from both sides (for example, retaining **both** new test scripts separated by a comma in `backend/package.json`), and remove all `<<<<<<<`, `=======`, and `>>>>>>>` markers cleanly.
5. **Re-run full regression & build checks after resolution:**
   ```powershell
   npm run typecheck --prefix backend
   npm run test:decision-status --prefix backend
   npm run test:project-validation --prefix backend
   ```
6. **Stage, commit the merge resolution, and push:**
   ```powershell
   git add <resolved-files>
   git commit -m "chore: resolve merge conflict with master"
   git push origin feature/<branch>
   ```

*(CAUSECHAIN never artificially injects broken code to fake conflicts; if a genuine conflict arises when merging sequential PRs—such as two branches editing `backend/package.json`—it is resolved and tested using this exact procedure.)*

---

## 11. Pull Request Merging

After self-review and green CI checks:
- Use **Merge commit** (`gh pr merge <num> --merge --delete-branch`) or **Squash & merge** explicitly as appropriate.
- In CAUSECHAIN, `--merge` (without rewriting commit hashes) preserves individual feature/fix branch commit topology for clear `git log --graph` history inspection during viva demonstrations.
- Always pull updated `master` locally after merging:
  ```powershell
  git checkout master
  git pull origin master
  ```

---

## 12. Branch Cleanup

After a PR is merged into `master`:
```powershell
git branch -d feature/<name>
git push origin --delete feature/<name>   # if not deleted automatically by --delete-branch
git fetch --prune
```
Never delete unmerged branches unless explicitly abandoned/approved.

---

## 13. Solo-Developer Workflow vs. Team Workflow

| Practice | Multi-Developer Team | CAUSECHAIN Solo Developer (`pvnmahesh-dev`) |
| :--- | :--- | :--- |
| **Branching** | Isolated branches per developer/task | Identical: `feature/*`, `fix/*`, `chore/*`, `docs/*` from `master` |
| **Commits** | Conventional Commits | Identical: atomic Conventional Commits |
| **Pull Requests** | Required gate before merging | Identical: PRs opened on GitHub for every change |
| **Code Review** | Peer engineer reviews & clicks "Approve" | Documented self-review checklist & PR comment (`gh pr diff` + verification evidence); zero fabricated approvals |
| **CI Gate** | GitHub Actions checks | Identical: `.github/workflows/ci.yml` runs lint, typecheck, build, and tests |
| **Branch Protection** | Mandatory `1+` external reviewer blocks author self-approval | Unprotected or self-merge allowed for solo owner; if peer approval rules are enabled, external review must be documented honestly as a platform restriction |

---

## 14. Emergency Hotfix Procedure

If an urgent defect affects `master`:
1. Branch immediately from clean `master`: `git checkout -b fix/<urgent-issue> master`.
2. Apply minimal surgical fix + regression test reproducing the failure.
3. Verify offline security/typecheck/build gates + affected runtime suite.
4. Push, open an expedited PR targeting `master` marked `[HOTFIX]`, verify CI checks, self-review diff, and merge via `--merge`.
