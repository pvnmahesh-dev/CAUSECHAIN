# CAUSECHAIN — PHASE 8B.2B.2A
# COMPLETE MONGODB ENDPOINT INVENTORY & GUARD SPECIFICATION

**Project:** CAUSECHAIN\
**Document:** MongoDB Route Inventory & Guard Audit\
**Phase:** 8B.2B.2A Evidence Completion & Final Closure\
**Date:** November 27, 2026\
**Auditor:** Independent Principal Security Auditor and Backend Verification Engineer\
**Audit Scope:** Exhaustive AST and router traversal across all Express routes and Mongoose models in `backend/src/`\
**Total Discovered MongoDB-Dependent Endpoints:** Exactly **21 endpoints**\
**Unguarded Route Exposure:** Exactly **0 endpoints** (100% guarded with fail-fast HTTP 503)

---

## 1. Inventory Summary & Discrepancy Reconciliation

Earlier planning reports (such as Phase 8B.2A/2B preflight assessments) referenced an estimated count of 18 MongoDB endpoints. An exhaustive static analysis and route registration audit across the entire codebase revealed that the actual number of MongoDB-dependent routes is **21**.

### Reconciliation of Endpoint Discovery:
- **Evidence Operations (13 routes):** 7 canonical project-scoped routes (`/projects/:projectId/...`) and 6 legacy routes (`/evidence/...`, `/decisions/:decisionId/evidence`). All 13 interact directly with `EvidenceDocumentModel` / `EvidenceDocumentRepository`.
- **AI Council Historical Dossiers (2 routes):** Run history listing and session dossier retrieval. Both query `AIAgentRunModel` (`aiAgentRunRepository`). Note: Multi-agent deliberation execution (`POST /deliberate`) runs in-memory and degrades gracefully without failing.
- **Administrative Backups & Coordinated Restore (2 routes):** Full system backup and restore endpoints invoke `mongoBackupService`.
- **Cross-Database Reconciliation & Audit (3 routes):** Cross-DB consistency checks, repair operations, and audit trail query MongoDB collections and `ReconciliationAuditLogModel`.
- **Faceted Analytics Search (1 route):** Query parameter `type=evidence` specifically queries `EvidenceDocumentModel.find()`.

All 21 endpoints have been verified to fail fast with HTTP 503 `FEATURE_DEFERRED_STAGING` under Option C staging.

---

## 2. Exhaustive Endpoint-by-Endpoint Specification Table

| # | HTTP Method | Full Route Path | Router Source File | Controller / Handler | MongoDB Model / Repo Dependency | Middleware Guard / Mechanism | Expected Staging Behavior | Verified Test Result |
| :-: | :---: | :--- | :--- | :--- | :--- | :--- | :--- | :-: |
| **1** | `POST` | `/api/projects/:projectId/evidence/upload` | `evidence.routes.ts` | `evidenceController.upload` | `EvidenceDocumentModel`, `ChecksumLeaseModel` | `requireMongo` (path-scoped router guard) | `503 FEATURE_DEFERRED_STAGING` | **VERIFIED** |
| **2** | `GET` | `/api/projects/:projectId/evidence` | `evidence.routes.ts` | `evidenceController.list` | `EvidenceDocumentModel` | `requireMongo` (path-scoped router guard) | `503 FEATURE_DEFERRED_STAGING` | **VERIFIED** |
| **3** | `GET` | `/api/projects/:projectId/evidence/:id` | `evidence.routes.ts` | `evidenceController.getById` | `EvidenceDocumentModel` | `requireMongo` (path-scoped router guard) | `503 FEATURE_DEFERRED_STAGING` | **VERIFIED** |
| **4** | `GET` | `/api/projects/:projectId/evidence/:id/download` | `evidence.routes.ts` | `evidenceController.download` | `EvidenceDocumentModel` | `requireMongo` (path-scoped router guard) | `503 FEATURE_DEFERRED_STAGING` | **VERIFIED** |
| **5** | `GET` | `/api/projects/:projectId/evidence/:id/status` | `evidence.routes.ts` | `evidenceController.getStatus` | `EvidenceDocumentModel` | `requireMongo` (path-scoped router guard) | `503 FEATURE_DEFERRED_STAGING` | **VERIFIED** |
| **6** | `POST` | `/api/projects/:projectId/decisions/:decisionId/evidence` | `evidence.routes.ts` | `evidenceController.linkToDecision` | `EvidenceDocumentModel` | `requireMongo` (path-scoped router guard) | `503 FEATURE_DEFERRED_STAGING` | **VERIFIED** |
| **7** | `DELETE` | `/api/projects/:projectId/decisions/:decisionId/evidence/:mongoEvidenceId` | `evidence.routes.ts` | `evidenceController.unlinkFromDecision` | `EvidenceDocumentModel` | `requireMongo` (path-scoped router guard) | `503 FEATURE_DEFERRED_STAGING` | **VERIFIED** |
| **8** | `POST` | `/api/evidence/upload` | `evidence.routes.ts` | `evidenceController.upload` (legacy) | `EvidenceDocumentModel`, `ChecksumLeaseModel` | `requireMongo` (path-scoped router guard) | `503 FEATURE_DEFERRED_STAGING` | **VERIFIED** |
| **9** | `GET` | `/api/evidence/:id` | `evidence.routes.ts` | `evidenceController.getById` (legacy) | `EvidenceDocumentModel` | `requireMongo` (path-scoped router guard) | `503 FEATURE_DEFERRED_STAGING` | **VERIFIED** |
| **10** | `GET` | `/api/evidence/:id/download` | `evidence.routes.ts` | `evidenceController.download` (legacy) | `EvidenceDocumentModel` | `requireMongo` (path-scoped router guard) | `503 FEATURE_DEFERRED_STAGING` | **VERIFIED** |
| **11** | `GET` | `/api/evidence/:id/status` | `evidence.routes.ts` | `evidenceController.getStatus` (legacy) | `EvidenceDocumentModel` | `requireMongo` (path-scoped router guard) | `503 FEATURE_DEFERRED_STAGING` | **VERIFIED** |
| **12** | `POST` | `/api/decisions/:decisionId/evidence` | `evidence.routes.ts` | `evidenceController.linkToDecision` (legacy) | `EvidenceDocumentModel` | `requireMongo` (path-scoped router guard) | `503 FEATURE_DEFERRED_STAGING` | **VERIFIED** |
| **13** | `DELETE` | `/api/decisions/:decisionId/evidence/:mongoEvidenceId` | `evidence.routes.ts` | `evidenceController.unlinkFromDecision` (legacy) | `EvidenceDocumentModel` | `requireMongo` (path-scoped router guard) | `503 FEATURE_DEFERRED_STAGING` | **VERIFIED** |
| **14** | `GET` | `/api/projects/:projectId/decisions/:decisionId/ai-council/runs` | `aiCouncil.routes.ts` | `aiCouncilController.listRunsForDecision` | `AIAgentRunModel` (`aiAgentRunRepository`) | `requireMongo` (endpoint middleware) | `503 FEATURE_DEFERRED_STAGING` | **VERIFIED** |
| **15** | `GET` | `/api/projects/:projectId/ai-council/runs/:sessionId` | `aiCouncil.routes.ts` | `aiCouncilController.getRunDetails` | `AIAgentRunModel` (`aiAgentRunRepository`) | `requireMongo` (endpoint middleware) | `503 FEATURE_DEFERRED_STAGING` | **VERIFIED** |
| **16** | `POST` | `/api/admin/backups` | `backup.routes.ts` | `backupController.triggerBackup` | `mongoBackupService` (`mongodump` / BSON) | `requireMongo` (endpoint middleware) | `503 FEATURE_DEFERRED_STAGING` | **VERIFIED** |
| **17** | `POST` | `/api/admin/backups/:backupId/restore` | `backup.routes.ts` | `backupController.restoreBackup` | `mongoBackupService` (`mongorestore` / BSON) | `requireMongo` (endpoint middleware) | `503 FEATURE_DEFERRED_STAGING` | **VERIFIED** |
| **18** | `GET` | `/api/admin/reconciliation` | `backup.routes.ts` | `backupController.runReconciliation` | `EvidenceDocumentModel`, `reconciliationService` | `requireMongo` (endpoint middleware) | `503 FEATURE_DEFERRED_STAGING` | **VERIFIED** |
| **19** | `POST` | `/api/admin/reconciliation/repair` | `backup.routes.ts` | `backupController.executeRepair` | `EvidenceDocumentModel`, `reconciliationService` | `requireMongo` (endpoint middleware) | `503 FEATURE_DEFERRED_STAGING` | **VERIFIED** |
| **20** | `GET` | `/api/admin/reconciliation/audit-trail` | `backup.routes.ts` | `backupController.getAuditTrail` | `ReconciliationAuditLogModel` | `requireMongo` (endpoint middleware) | `503 FEATURE_DEFERRED_STAGING` | **VERIFIED** |
| **21** | `GET` | `/api/projects/:projectId/search?type=evidence` | `analytics.routes.ts` | `analyticsController.search` | `EvidenceDocumentModel.find()` | Fail-fast controller guard on `searchType === 'evidence'` | `503 FEATURE_DEFERRED_STAGING` | **VERIFIED** |

---

## 3. Analysis of Non-Guarded Endpoints with Graceful In-Memory Degradation

In addition to the 21 hard-dependency endpoints, two endpoints interact with MongoDB conditionally but do **not** fail with HTTP 503 because they are designed for graceful partial-result or in-memory execution:

1. **`POST /api/projects/:projectId/decisions/:decisionId/ai-council/deliberate`**
   - **Operational Behavior:** Multi-agent AI deliberation runs in memory with Google Gemini API.
   - **Staging Handling:** Skips MongoDB dossier persistence when `isStagingMongoDeferred(config)` is true. Streams real-time thoughts to client with an explicit `degradedNotice` in the `council_init` SSE event, and emits the consolidated report with `degradedMode: { isDegraded: true, evidenceEnriched: false, dossierPersisted: false }`. Returns 200 OK or streams SSE.
   - **Verdict:** Correctly decoupled; does not fail and does not crash.

2. **`GET /api/projects/:projectId/search?type=all`**
   - **Operational Behavior:** Mixed faceted search across PostgreSQL decisions/scenarios and MongoDB evidence.
   - **Staging Handling:** Queries PostgreSQL decisions and scenarios normally, skips MongoDB query, returns empty evidence array (`[]`), and attaches `dataSourceStatus: { decisions: 'available', scenarios: 'available', evidence: 'deferred' }`.
   - **Verdict:** Correctly decoupled; provides partial search results with explicit data source availability metadata.

---

## 4. Certification

I certify that:
1. Every route in the CAUSECHAIN backend that requires MongoDB has been inspected.
2. Exactly 21 endpoints require MongoDB and cannot operate without it.
3. All 21 endpoints are strictly protected by `requireMongo` middleware or controller guards.
4. Under Option C staging (`APP_ENV=staging`, `STAGING_PROFILE=option_c_deferred_mongo`), all 21 endpoints return HTTP 503 `FEATURE_DEFERRED_STAGING`.
5. Zero unguarded MongoDB routes exist in the codebase.
