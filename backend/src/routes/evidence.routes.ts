import { Router } from 'express';
import multer from 'multer';
import { evidenceController } from '../controllers/evidence.controller';
import { authenticate } from '../middleware/authenticate';
import {
  requireProjectAccess,
  requireCapability,
} from '../middleware/authorizeProject';
import {
  resolveDecisionProject,
  resolveEvidenceProject,
} from '../middleware/resolveResourceProject';
import {
  validateUuidParam,
  validateObjectIdParam,
} from '../middleware/validateParams';
import { csrfGuard } from '../middleware/csrfGuard';
import { requireMongo } from '../middleware/requireMongo';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB limit
});

const router = Router();

// All evidence routes require MongoDB for metadata storage, checksum leases, and artifact tracking.
// In Option C staging (where MongoDB is deferred), immediately return HTTP 503 (FEATURE_DEFERRED_STAGING).
const evidenceMongoGuard = requireMongo({
  customMessage:
    'Evidence storage and metadata operations require MongoDB, which is deferred in Option C staging.',
});

router.use('/projects/:projectId/evidence', evidenceMongoGuard);
router.use('/projects/:projectId/decisions/:decisionId/evidence', evidenceMongoGuard);
router.use('/evidence', evidenceMongoGuard);
router.use('/decisions/:decisionId/evidence', evidenceMongoGuard);

// ============================================================================
// CANONICAL PROJECT-SCOPED ROUTES: /projects/:projectId/...
// ============================================================================

/**
 * POST /api/projects/:projectId/evidence/upload
 * Secure Multipart Evidence Upload.
 *
 * Middleware Ordering (Critical Security Invariant):
 * 1. authenticate: Rejects unauthenticated callers (401).
 * 2. validateUuidParam('projectId'): Validates project UUID format (400).
 * 3. requireProjectAccess(): Resolves project, enforces membership/ownership (403/404).
 * 4. requireCapability('EVIDENCE_UPLOAD'): Enforces upload capability (403).
 * 5. csrfGuard: Enforces Origin/Referer on state mutation (403).
 * 6. upload.single('file'): Multer buffers file ONLY after all authorization passes.
 * 7. evidenceController.upload: Performs staging, SHA-256 calculation, and DB commit.
 */
router.post(
  '/projects/:projectId/evidence/upload',
  authenticate,
  validateUuidParam('projectId'),
  requireProjectAccess({ antiEnumeration: true }),
  requireCapability('EVIDENCE_UPLOAD'),
  csrfGuard,
  upload.single('file'),
  (req, res, next) => evidenceController.upload(req, res, next)
);

/**
 * GET /api/projects/:projectId/evidence
 * Lists evidence artifacts within authorized project workspace.
 */
router.get(
  '/projects/:projectId/evidence',
  authenticate,
  validateUuidParam('projectId'),
  requireProjectAccess({ antiEnumeration: true }),
  requireCapability('PROJECT_READ'),
  (req, res, next) => evidenceController.listByProject(req, res, next)
);

/**
 * GET /api/projects/:projectId/evidence/:evidenceId
 * Retrieves evidence document metadata with path sanitization.
 */
router.get(
  '/projects/:projectId/evidence/:evidenceId',
  authenticate,
  validateUuidParam('projectId'),
  validateObjectIdParam('evidenceId'),
  resolveEvidenceProject({ paramName: 'evidenceId', antiEnumeration: true }),
  requireProjectAccess({ antiEnumeration: true }),
  requireCapability('PROJECT_READ'),
  (req, res, next) => evidenceController.getById(req, res, next)
);

/**
 * GET /api/projects/:projectId/evidence/:evidenceId/download
 * Binary artifact stream with sanitized Content-Disposition.
 */
router.get(
  '/projects/:projectId/evidence/:evidenceId/download',
  authenticate,
  validateUuidParam('projectId'),
  validateObjectIdParam('evidenceId'),
  resolveEvidenceProject({ paramName: 'evidenceId', antiEnumeration: true }),
  requireProjectAccess({ antiEnumeration: true }),
  requireCapability('PROJECT_READ'),
  (req, res, next) => evidenceController.download(req, res, next)
);

/**
 * GET /api/projects/:projectId/evidence/:evidenceId/status
 * Real-time lifecycle, promotion state, and committed reference counts.
 */
router.get(
  '/projects/:projectId/evidence/:evidenceId/status',
  authenticate,
  validateUuidParam('projectId'),
  validateObjectIdParam('evidenceId'),
  resolveEvidenceProject({ paramName: 'evidenceId', antiEnumeration: true }),
  requireProjectAccess({ antiEnumeration: true }),
  requireCapability('PROJECT_READ'),
  (req, res, next) => evidenceController.getStatus(req, res, next)
);

/**
 * POST /api/projects/:projectId/decisions/:decisionId/evidence
 * Links an existing MongoDB evidence document to a PostgreSQL decision.
 */
router.post(
  '/projects/:projectId/decisions/:decisionId/evidence',
  authenticate,
  validateUuidParam('projectId'),
  validateUuidParam('decisionId'),
  resolveDecisionProject({ paramName: 'decisionId', antiEnumeration: true }),
  requireProjectAccess({ antiEnumeration: true }),
  requireCapability('EVIDENCE_LINK'),
  csrfGuard,
  (req, res, next) => evidenceController.linkToDecision(req, res, next)
);

/**
 * DELETE /api/projects/:projectId/decisions/:decisionId/evidence/:mongoEvidenceId
 * Unlinks an evidence reference using Two-Phase Safe Deletion Protocol.
 */
router.delete(
  '/projects/:projectId/decisions/:decisionId/evidence/:mongoEvidenceId',
  authenticate,
  validateUuidParam('projectId'),
  validateUuidParam('decisionId'),
  validateObjectIdParam('mongoEvidenceId'),
  resolveDecisionProject({ paramName: 'decisionId', antiEnumeration: true }),
  resolveEvidenceProject({ paramName: 'mongoEvidenceId', antiEnumeration: true }),
  requireProjectAccess({ antiEnumeration: true }),
  requireCapability('EVIDENCE_LINK'),
  csrfGuard,
  (req, res, next) => evidenceController.deleteReference(req, res, next)
);

// ============================================================================
// SECURE LEGACY COMPATIBILITY ALIASES
// ============================================================================

/**
 * POST /api/evidence/upload
 * Legacy upload alias (requires project context in query or path).
 */
router.post(
  '/evidence/upload',
  authenticate,
  requireProjectAccess({ antiEnumeration: true }),
  requireCapability('EVIDENCE_UPLOAD'),
  csrfGuard,
  upload.single('file'),
  (req, res, next) => evidenceController.upload(req, res, next)
);

/**
 * GET /api/evidence/:id
 * Legacy metadata retrieval alias (derives project context from MongoDB).
 */
router.get(
  '/evidence/:id',
  authenticate,
  validateObjectIdParam('id'),
  resolveEvidenceProject({ paramName: 'id', antiEnumeration: true }),
  requireProjectAccess({ antiEnumeration: true }),
  requireCapability('PROJECT_READ'),
  (req, res, next) => evidenceController.getById(req, res, next)
);

/**
 * GET /api/evidence/:id/download
 * Legacy binary download alias (derives project context from MongoDB).
 */
router.get(
  '/evidence/:id/download',
  authenticate,
  validateObjectIdParam('id'),
  resolveEvidenceProject({ paramName: 'id', antiEnumeration: true }),
  requireProjectAccess({ antiEnumeration: true }),
  requireCapability('PROJECT_READ'),
  (req, res, next) => evidenceController.download(req, res, next)
);

/**
 * GET /api/evidence/:id/status
 * Legacy status inspection alias (derives project context from MongoDB).
 */
router.get(
  '/evidence/:id/status',
  authenticate,
  validateObjectIdParam('id'),
  resolveEvidenceProject({ paramName: 'id', antiEnumeration: true }),
  requireProjectAccess({ antiEnumeration: true }),
  requireCapability('PROJECT_READ'),
  (req, res, next) => evidenceController.getStatus(req, res, next)
);

/**
 * POST /api/decisions/:decisionId/evidence
 * Legacy decision linking alias (derives project context from PostgreSQL).
 */
router.post(
  '/decisions/:decisionId/evidence',
  authenticate,
  validateUuidParam('decisionId'),
  resolveDecisionProject({ paramName: 'decisionId', antiEnumeration: true }),
  requireProjectAccess({ antiEnumeration: true }),
  requireCapability('EVIDENCE_LINK'),
  csrfGuard,
  (req, res, next) => evidenceController.linkToDecision(req, res, next)
);

/**
 * DELETE /api/decisions/:decisionId/evidence/:mongoEvidenceId
 * Legacy decision unlinking alias (derives project context from PostgreSQL & MongoDB).
 */
router.delete(
  '/decisions/:decisionId/evidence/:mongoEvidenceId',
  authenticate,
  validateUuidParam('decisionId'),
  validateObjectIdParam('mongoEvidenceId'),
  resolveDecisionProject({ paramName: 'decisionId', antiEnumeration: true }),
  resolveEvidenceProject({ paramName: 'mongoEvidenceId', antiEnumeration: true }),
  requireProjectAccess({ antiEnumeration: true }),
  requireCapability('EVIDENCE_LINK'),
  csrfGuard,
  (req, res, next) => evidenceController.deleteReference(req, res, next)
);

export default router;
