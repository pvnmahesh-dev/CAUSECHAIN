import { Router } from 'express';
import { scenarioController } from '../controllers/scenario.controller';
import { authenticate } from '../middleware/authenticate';
import {
  requireProjectAccess,
  requireCapability,
} from '../middleware/authorizeProject';
import { validateUuidParam } from '../middleware/validateParams';
import { csrfGuard } from '../middleware/csrfGuard';

const router = Router();

// ============================================================================
// DECISION-NESTED SCENARIOS: /projects/:projectId/decisions/:decisionId/scenarios
// ============================================================================

router.get(
  '/projects/:projectId/decisions/:decisionId/scenarios',
  authenticate,
  validateUuidParam('projectId'),
  validateUuidParam('decisionId'),
  requireProjectAccess(),
  requireCapability('PROJECT_READ'),
  (req, res, next) => scenarioController.listByDecision(req, res, next)
);

router.post(
  '/projects/:projectId/decisions/:decisionId/scenarios',
  authenticate,
  validateUuidParam('projectId'),
  validateUuidParam('decisionId'),
  requireProjectAccess(),
  requireCapability('DECISION_EDIT_DRAFT'),
  csrfGuard,
  (req, res, next) => scenarioController.create(req, res, next)
);

// ============================================================================
// DIRECT SCENARIO ENTITIES: /projects/:projectId/scenarios/:id
// ============================================================================

router.get(
  '/projects/:projectId/scenarios/:id',
  authenticate,
  validateUuidParam('projectId'),
  validateUuidParam('id'),
  requireProjectAccess(),
  requireCapability('PROJECT_READ'),
  (req, res, next) => scenarioController.getById(req, res, next)
);

router.patch(
  '/projects/:projectId/scenarios/:id',
  authenticate,
  validateUuidParam('projectId'),
  validateUuidParam('id'),
  requireProjectAccess(),
  requireCapability('DECISION_EDIT_DRAFT'),
  csrfGuard,
  (req, res, next) => scenarioController.update(req, res, next)
);

router.delete(
  '/projects/:projectId/scenarios/:id',
  authenticate,
  validateUuidParam('projectId'),
  validateUuidParam('id'),
  requireProjectAccess(),
  requireCapability('DECISION_EDIT_DRAFT'),
  csrfGuard,
  (req, res, next) => scenarioController.delete(req, res, next)
);

export default router;
