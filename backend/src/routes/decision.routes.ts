import { Router, Request, Response, NextFunction } from 'express';
import { decisionController } from '../controllers/decision.controller';
import { authenticate } from '../middleware/authenticate';
import {
  requireProjectAccess,
  requireCapability,
} from '../middleware/authorizeProject';
import { resolveDecisionProject } from '../middleware/resolveResourceProject';
import { validateUuidParam } from '../middleware/validateParams';
import { csrfGuard } from '../middleware/csrfGuard';
import { ForbiddenNotSupervisorError } from '../errors/validation.errors';
import { ProjectAccessDeniedError } from '../errors/rbac.errors';

const router = Router();

/**
 * Middleware: Enforces that the caller is a Supervisor, Project Owner, or Global Admin.
 * Used for lifecycle operations such as decision deletion.
 */
export function requireSupervisorOrOwner() {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      if (!req.project) {
        throw new ProjectAccessDeniedError();
      }
      const isOwner = req.project.isOwner === true;
      const isSupervisor = req.project.memberRole === 'Supervisor';
      const isAdmin = req.user?.globalRole === 'ADMIN';

      if (!isOwner && !isSupervisor && !isAdmin) {
        throw new ForbiddenNotSupervisorError();
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

// ============================================================================
// COLLECTION ROUTES: /projects/:projectId/decisions
// ============================================================================

// List decisions in project workspace
router.get(
  '/projects/:projectId/decisions',
  authenticate,
  validateUuidParam('projectId'),
  requireProjectAccess(),
  requireCapability('PROJECT_READ'),
  (req, res, next) => decisionController.listByProject(req, res, next)
);

// Create new decision in project workspace
router.post(
  '/projects/:projectId/decisions',
  authenticate,
  validateUuidParam('projectId'),
  requireProjectAccess(),
  requireCapability('DECISION_CREATE'),
  csrfGuard,
  (req, res, next) => decisionController.create(req, res, next)
);

// ============================================================================
// ENTITY ROUTES: /projects/:projectId/decisions/:id
// ============================================================================

// Retrieve single decision with hydrated dossier
router.get(
  '/projects/:projectId/decisions/:id',
  authenticate,
  validateUuidParam('projectId'),
  validateUuidParam('id'),
  resolveDecisionProject(),
  requireProjectAccess(),
  requireCapability('PROJECT_READ'),
  (req, res, next) => decisionController.getById(req, res, next)
);

// Update decision draft (PUT)
router.put(
  '/projects/:projectId/decisions/:id',
  authenticate,
  validateUuidParam('projectId'),
  validateUuidParam('id'),
  resolveDecisionProject(),
  requireProjectAccess(),
  requireCapability('DECISION_EDIT_DRAFT'),
  csrfGuard,
  (req, res, next) => decisionController.update(req, res, next)
);

// Update decision draft (PATCH alias)
router.patch(
  '/projects/:projectId/decisions/:id',
  authenticate,
  validateUuidParam('projectId'),
  validateUuidParam('id'),
  resolveDecisionProject(),
  requireProjectAccess(),
  requireCapability('DECISION_EDIT_DRAFT'),
  csrfGuard,
  (req, res, next) => decisionController.update(req, res, next)
);

// Transition decision governance status (DRAFT <-> UNDER_REVIEW <-> APPROVED/CONTESTED/ARCHIVED)
router.patch(
  '/projects/:projectId/decisions/:id/status',
  authenticate,
  validateUuidParam('projectId'),
  validateUuidParam('id'),
  resolveDecisionProject(),
  requireProjectAccess(),
  requireCapability('PROJECT_READ'),
  csrfGuard,
  (req, res, next) => decisionController.updateStatus(req, res, next)
);

// List revision history for decision
router.get(
  '/projects/:projectId/decisions/:id/revisions',
  authenticate,
  validateUuidParam('projectId'),
  validateUuidParam('id'),
  resolveDecisionProject(),
  requireProjectAccess(),
  requireCapability('PROJECT_READ'),
  (req, res, next) => decisionController.listRevisions(req, res, next)
);

// Compare two revisions (IMPORTANT: registered before dynamic :version route)
router.get(
  '/projects/:projectId/decisions/:id/revisions/compare',
  authenticate,
  validateUuidParam('projectId'),
  validateUuidParam('id'),
  resolveDecisionProject(),
  requireProjectAccess(),
  requireCapability('PROJECT_READ'),
  (req, res, next) => decisionController.compareRevisions(req, res, next)
);

// Retrieve specific historical snapshot by version code (e.g. "v1.0") or revision UUID
router.get(
  '/projects/:projectId/decisions/:id/revisions/:version',
  authenticate,
  validateUuidParam('projectId'),
  validateUuidParam('id'),
  resolveDecisionProject(),
  requireProjectAccess(),
  requireCapability('PROJECT_READ'),
  (req, res, next) => decisionController.getRevisionByVersion(req, res, next)
);

// Delete decision (Supervisor / Owner / Admin only; rejects APPROVED)
router.delete(
  '/projects/:projectId/decisions/:id',
  authenticate,
  validateUuidParam('projectId'),
  validateUuidParam('id'),
  resolveDecisionProject(),
  requireProjectAccess(),
  requireSupervisorOrOwner(),
  csrfGuard,
  (req, res, next) => decisionController.delete(req, res, next)
);

export default router;
