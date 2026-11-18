import { Router } from 'express';
import { relationshipController } from '../controllers/relationship.controller';
import { authenticate } from '../middleware/authenticate';
import {
  requireProjectAccess,
  requireCapability,
} from '../middleware/authorizeProject';
import { validateUuidParam } from '../middleware/validateParams';
import { csrfGuard } from '../middleware/csrfGuard';

const router = Router();

// ============================================================================
// CAUSAL GRAPH VISUALIZER: /projects/:projectId/graph
// ============================================================================

router.get(
  '/projects/:projectId/graph',
  authenticate,
  validateUuidParam('projectId'),
  requireProjectAccess(),
  requireCapability('PROJECT_READ'),
  (req, res, next) => relationshipController.getProjectGraph(req, res, next)
);

// ============================================================================
// RELATIONSHIP EDGES: /projects/:projectId/relationships
// ============================================================================

router.post(
  '/projects/:projectId/relationships',
  authenticate,
  validateUuidParam('projectId'),
  requireProjectAccess(),
  requireCapability('DECISION_EDIT_DRAFT'),
  csrfGuard,
  (req, res, next) => relationshipController.create(req, res, next)
);

router.get(
  '/projects/:projectId/relationships',
  authenticate,
  validateUuidParam('projectId'),
  requireProjectAccess(),
  requireCapability('PROJECT_READ'),
  (req, res, next) => relationshipController.listByProject(req, res, next)
);

router.get(
  '/projects/:projectId/relationships/:id',
  authenticate,
  validateUuidParam('projectId'),
  validateUuidParam('id'),
  requireProjectAccess(),
  requireCapability('PROJECT_READ'),
  (req, res, next) => relationshipController.getById(req, res, next)
);

router.delete(
  '/projects/:projectId/relationships/:id',
  authenticate,
  validateUuidParam('projectId'),
  validateUuidParam('id'),
  requireProjectAccess(),
  requireCapability('DECISION_EDIT_DRAFT'),
  csrfGuard,
  (req, res, next) => relationshipController.delete(req, res, next)
);

// ============================================================================
// GRAPH IMPACT TRAVERSAL: /projects/:projectId/decisions/:id/blast-radius & lineage
// ============================================================================

router.get(
  '/projects/:projectId/decisions/:id/blast-radius',
  authenticate,
  validateUuidParam('projectId'),
  validateUuidParam('id'),
  requireProjectAccess(),
  requireCapability('PROJECT_READ'),
  (req, res, next) => relationshipController.getBlastRadius(req, res, next)
);

router.get(
  '/projects/:projectId/decisions/:id/lineage',
  authenticate,
  validateUuidParam('projectId'),
  validateUuidParam('id'),
  requireProjectAccess(),
  requireCapability('PROJECT_READ'),
  (req, res, next) => relationshipController.getLineage(req, res, next)
);

export default router;
