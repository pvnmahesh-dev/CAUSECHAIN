# CAUSECHAIN — Git Workflow Viva Preparation Guide

**Repository:** `https://github.com/pvnmahesh-dev/CAUSECHAIN`  
**Target Branch:** `master` (`2504ec8`)  
**Reference Ledger:** [GIT_VIVA_EVIDENCE.md](./GIT_VIVA_EVIDENCE.md) · [GIT_WORKFLOW.md](./GIT_WORKFLOW.md)

---

## 1. Fifteen Practical Viva Questions & Repository-Grounded Answers

### Q1. What is Git, and why is it used in CAUSECHAIN?
- **Simple Concept:** Git is a distributed version-control system that tracks every change across source code, database migrations, and configuration snapshots while letting developers isolate features and bug fixes on branches without destabilizing the main codebase.
- **CAUSECHAIN Connection:** CAUSECHAIN spans a Next.js 16 frontend (`frontend/`), an Express + Prisma 7 PostgreSQL + MongoDB backend (`backend/`), SQL migrations (`backend/prisma/migrations/`), and `.github/workflows/ci.yml`. Git isolates parallel streams such as `feature/decision-status-workflow`, `fix/project-validation-hardening`, and `ui/arcade-redesign` cleanly from `master`.
- **Commands:** `git status`, `git log --oneline --decorate --graph -15`

### Q2. What is the purpose of the default branch (`master`)?
- **Simple Concept:** The default branch is the stable, always-deployable integration trunk containing only reviewed, tested, and verified code.
- **CAUSECHAIN Connection:** In `pvnmahesh-dev/CAUSECHAIN`, the verified default branch is `master` (checked via `gh repo view` and `git symbolic-ref HEAD`). All changes from PR #1 (`chore/git-workflow-and-ci`), PR #2 (`feature/decision-status-workflow`), and PR #3 (`fix/project-validation-hardening`) enter `master` strictly via tested Pull Requests (`3484831`, `6c85d16`, `2504ec8`).
- **Commands:** `git symbolic-ref HEAD`, `gh repo view --json defaultBranchRef`

### Q3. Why do you create feature branches?
- **Simple Concept:** Feature branches isolate new incomplete capabilities so they can be built, tested, and reviewed independently without breaking `master` or blocking urgent fixes.
- **CAUSECHAIN Connection:** We created `feature/decision-status-workflow` from `master` to implement `PATCH /api/projects/:projectId/decisions/:id/status` across `backend/src/routes/decision.routes.ts`, `backend/src/controllers/decision.controller.ts`, and `backend/src/tests/verifyDecisionStatusWorkflow.ts` (PR #2). Meanwhile, `master` remained completely clean and unaffected until PR #2 passed CI (`49230386237`).
- **Commands:** `git checkout -b feature/decision-status-workflow master`

### Q4. How do you manage bug fixes?
- **Simple Concept:** Bug fixes are isolated on dedicated `fix/*` branches with a clear root cause, minimal targeted correction, and a regression test so the bug stays fixed permanently.
- **CAUSECHAIN Connection:** When auditing `ProjectController` (`backend/src/controllers/project.controller.ts`), we found `GET /api/projects?status=active` failed Prisma validation (`status as any`) and `POST /projects/:projectId/transfer-ownership` accepted non-UUID `newOwnerId` strings. We branched `fix/project-validation-hardening`, added enum normalization + UUID checks + `validateUuidParam('projectId')` (`backend/src/routes/project.routes.ts`), wrote `verifyProjectValidation.ts` (`7/7` passing), and merged via PR #3 (`2504ec8`).
- **Commands:** `git checkout -b fix/project-validation-hardening master`, `npm run test:project-validation --prefix backend`

### Q5. What is a conventional commit message?
- **Simple Concept:** A structured commit format (`<type>(<scope>): <imperative summary>`) that makes project history searchable and communicates intent immediately.
- **CAUSECHAIN Connection:** Real commits in CAUSECHAIN follow this exact standard:
  - `chore(git): establish CI workflow, PR template, and Git workflow guide` (`1028305`)
  - `feat(decisions): add governed status transition endpoint` (`fd8be31`)
  - `fix(projects): validate status filter and ownership transfer UUIDs` (`280a6a4`)
  - `chore(merge): resolve backend/package.json conflict preserving both test scripts` (`689428b`)
- **Commands:** `git commit -m "feat(decisions): add governed status transition endpoint"`

### Q6. What is a pull request?
- **Simple Concept:** A Pull Request (PR) proposes merging a topic branch into a target branch (`master`), bundling the diff, description, automated CI results, and review audit in one traceable record.
- **CAUSECHAIN Connection:** PR #1 (`#1`), PR #2 (`#2`), and PR #3 (`#3`) were opened against `master` using `.github/PULL_REQUEST_TEMPLATE.md`, showing exact diffs, security/regression notes, CI checks, self-review comments, and merge commit SHAs (`3484831`, `6c85d16`, `2504ec8`).
- **Commands:** `gh pr create --base master --head <branch>`, `gh pr list --state all`

### Q7. How do you review your own pull request (solo-developer workflow)?
- **Simple Concept:** Even when working alone, reviewing the full PR diff like an independent auditor catches accidental edits, missing tests, or security gaps before merging—without faking another developer's approval.
- **CAUSECHAIN Connection:** For PRs #1–#3, I ran `gh pr diff`, verified RBAC/validation boundaries, checked CI runs (`gh pr checks`), and posted transparent solo-developer self-review comments (`#issuecomment-7690111562`, `#issuecomment-7690112133`, `#issuecomment-7690112780`). During self-review of `fix/project-validation-hardening`, I caught and removed a stray `"test:decision-status"` line in `backend/package.json` (`83e2dbe`) before opening PR #3.
- **Commands:** `gh pr diff 3`, `gh pr comment 3 --body-file review.md`

### Q8. What checks must pass before merging?
- **Simple Concept:** Every PR must pass automated linting, TypeScript compilation, unit/security regression suites, and production build checks in GitHub Actions CI before merging.
- **CAUSECHAIN Connection:** `.github/workflows/ci.yml` executes two jobs on every PR to `master`:
  - `frontend-checks`: ESLint, `tsc --noEmit`, `test:auth` (`40/40`), `test:api-url` (`31/31`), HTTPS `next build`.
  - `backend-checks`: `prisma generate`, `tsc --noEmit`, `tsc`, `test:crypto` (`32`), `test:csrf` (`20`), `test:rate-limiter` (`18`), `test:security` (`15`), `test:pgvector-contract` (`17`), `test:vector-validation` (`16`), `test:evidence-concurrency` (`67`), `test:migration-guard` (`25`), plus `test:decision-status` (`12`) and `test:project-validation` (`7`).
- **Commands:** `gh pr checks 3`, `gh run watch 49230684475`

### Q9. What happens if a pull request contains merge conflicts?
- **Simple Concept:** When two PRs touch overlapping lines after branching from the same ancestor, Git halts the merge with conflict markers (`<<<<<<<`, `=======`, `>>>>>>>`) so the developer manually reconciles both changes and re-runs tests.
- **CAUSECHAIN Connection:** After PR #2 merged into `master` (`6c85d16`), merging `master` into PR #3 (`fix/project-validation-hardening`) caused an authentic conflict in `backend/package.json` where both branches added test scripts after `"test:migration-guard"`. I inspected `git status` and `git diff`, retained **both** `"test:decision-status"` and `"test:project-validation"`, removed the markers, verified `typecheck`, `build`, `test:decision-status` (`12/12`), `test:project-validation` (`7/7`), and security suites, committed `689428b`, and pushed to pass CI run `49230684475`.
- **Commands:** `git merge master`, `git diff --name-only --diff-filter=U`, `git add backend/package.json && git commit`

### Q10. How do you keep the default branch stable?
- **Simple Concept:** Never commit unfinished experiments directly to `master`, never force-push or rewrite `master` history, require green CI on PRs first, and preserve `--merge` commit traceability.
- **CAUSECHAIN Connection:** All changes were developed on `chore/*`, `feature/*`, and `fix/*` branches; `.github/workflows/ci.yml` verified PR #1 (`49229296229`), PR #2 (`49230386237`), and PR #3 (`49230684475`) plus `master` post-merge runs (`49230206958`, `49230833827`).
- **Commands:** `gh run list --branch master --limit 5`

### Q11. How does your solo-developer workflow differ from a team workflow?
- **Simple Concept:** Branching, PRs, Conventional Commits, conflict resolution, and CI gates remain identical; only peer approval differs—an individual developer conducts structured self-reviews and relies heavily on automated CI instead of fabricating fake teammate approvals.
- **CAUSECHAIN Connection:** Every PR comment in `pvnmahesh-dev/CAUSECHAIN` explicitly documents solo self-review (`#issuecomment-7690111562`, `#issuecomment-7690112133`, `#issuecomment-7690112780`). If GitHub branch protection later mandates `1` external reviewer, a solo author would be blocked from self-approving and would document or relax that policy rather than bypassing checks.
- **Commands:** `gh api repos/pvnmahesh-dev/CAUSECHAIN/branches/master/protection`

### Q12. Show an actual feature branch and its pull request.
- **CAUSECHAIN Proof:**
  - **Branch:** `feature/decision-status-workflow` (commit `fd8be31`, synced with `master` at `c64de5b`)
  - **PR #2:** https://github.com/pvnmahesh-dev/CAUSECHAIN/pull/2 (`MERGED` via `6c85d16`)
  - **Files:** `decision.routes.ts`, `decision.controller.ts` (`PATCH /api/projects/:projectId/decisions/:id/status`), `verifyDecisionStatusWorkflow.ts` (`12/12` pass), `backend/package.json`.
  - **CI Run:** `49230386237` (Backend `36s` ✅, Frontend `49s` ✅).
- **Commands:** `gh pr view 2`, `git show --stat 6c85d16`

### Q13. Show an actual bug-fix branch and its pull request.
- **CAUSECHAIN Proof:**
  - **Branch:** `fix/project-validation-hardening` (commits `280a6a4`, self-review fix `83e2dbe`, conflict-resolution merge `689428b`)
  - **PR #3:** https://github.com/pvnmahesh-dev/CAUSECHAIN/pull/3 (`MERGED` via `2504ec8`)
  - **Files:** `project.controller.ts` (`ProjectStatus` filter validation + `isValidUuid(newOwnerId)`), `project.routes.ts` (`validateUuidParam('projectId')`), `verifyProjectValidation.ts` (`7/7` pass), `backend/package.json`.
  - **CI Run:** `49230684475` (Backend ✅, Frontend ✅).
- **Commands:** `gh pr view 3`, `git show 689428b -- backend/package.json`

### Q14. Explain the actual commits and changes in each pull request.
- **PR #1 (`3484831`, `chore/git-workflow-and-ci`):** Commit `1028305` added `.github/workflows/ci.yml`, `.github/PULL_REQUEST_TEMPLATE.md`, and `docs/GIT_WORKFLOW.md` (`3 files, +387`).
- **PR #2 (`6c85d16`, `feature/decision-status-workflow`):** Commit `fd8be31` added decision governance status transitions (`+361/-1`), synced with `master` (`c64de5b`) so CI executed `test:decision-status`.
- **PR #3 (`2504ec8`, `fix/project-validation-hardening`):** Commit `280a6a4` fixed project status/UUID validation (`+261/-8`), commit `83e2dbe` removed an unintended script reference caught during self-review (`-1`), and commit `689428b` cleanly resolved the `backend/package.json` merge conflict against `master`.
- **Commands:** `git log --oneline --decorate --graph -12`

### Q15. Demonstrate the complete branch-to-merge lifecycle.
1. `git checkout -b fix/project-validation-hardening master` (isolate fix from `6aea158`)
2. Edit code + add `verifyProjectValidation.ts` → test locally (`typecheck`, `build`, `test:project-validation`)
3. `git add ... && git commit -m "fix(projects): ..."` → `git push -u origin fix/project-validation-hardening`
4. `gh pr create --base master ...` (PR #3) → inspect `gh pr diff 3` & self-review comment
5. After PR #2 merged to `master`, run `git merge master`, resolve `backend/package.json` conflict (`689428b`), re-run tests, push
6. Wait for `gh run watch 49230684475` (CI green) → `gh pr merge 3 --merge` (`2504ec8`) → `git checkout master && git pull origin master`

---

## 2. Two-Minute Spoken Viva Explanation

> *"In CAUSECHAIN, I follow a structured solo-developer Git workflow anchored on the default branch `master`. Early on, our repository had individual commits directly on branches without Pull Requests or active CI checks. To fix that with real evidence, I first created a maintenance branch `chore/git-workflow-and-ci` and opened PR #1 to add a GitHub Actions pipeline in `.github/workflows/ci.yml`, a standardized PR template, and our `docs/GIT_WORKFLOW.md` guide.*
>
> *Once PR #1 passed CI and merged cleanly via normal merge commit `3484831`, I built a real feature on `feature/decision-status-workflow` (PR #2, commit `fd8be31`) adding the governed `PATCH /api/projects/:projectId/decisions/:id/status` endpoint with RBAC checks and a 12-assertion test suite `test:decision-status`. In parallel, I caught two real validation bugs in `ProjectController`—unvalidated `status` query filtering and missing UUID validation on ownership transfers—and fixed them on `fix/project-validation-hardening` (PR #3, commit `280a6a4`) with a 7-assertion regression suite `test:project-validation`.*
>
> *Because I develop individually, I do not fabricate peer approvals; instead, I inspect every full PR diff, fix issues I catch—like removing an accidental script line in commit `83e2dbe`—post honest self-review comments on GitHub, and wait for automated CI. When PR #2 merged into `master` before PR #3, updating PR #3 produced a real merge conflict in `backend/package.json`. I inspected the conflict markers, kept both test scripts, re-ran `typecheck`, `build`, and both suites, committed the resolution (`689428b`), verified green GitHub Actions CI run `49230684475`, and merged PR #3 via normal merge commit `2504ec8` while preserving all branches for viva inspection."*
