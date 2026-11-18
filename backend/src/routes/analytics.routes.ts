import { Router } from 'express';
import { analyticsController } from '../controllers/analytics.controller';
import { authenticate } from '../middleware/authenticate';
import {
  requireProjectAccess,
  requireCapability,
} from '../middleware/authorizeProject';
import { validateUuidParam } from '../middleware/validateParams';

const router = Router();

// ============================================================================
// PROJECT ANALYTICS: /projects/:projectId/analytics
// ============================================================================

router.get(
  '/projects/:projectId/analytics',
  authenticate,
  validateUuidParam('projectId'),
  requireProjectAccess(),
  requireCapability('PROJECT_READ'),
  (req, res, next) => analyticsController.getAnalytics(req, res, next)
);

router.get(
  '/projects/:projectId/analytics/causal-impact',
  authenticate,
  validateUuidParam('projectId'),
  requireProjectAccess(),
  requireCapability('PROJECT_READ'),
  (req, res, next) => analyticsController.getCausalImpact(req, res, next)
);

// ============================================================================
// GROUP-BY & FACETED SEARCH
// ============================================================================

router.get(
  '/projects/:projectId/decisions/group-by',
  authenticate,
  validateUuidParam('projectId'),
  requireProjectAccess(),
  requireCapability('PROJECT_READ'),
  (req, res, next) => analyticsController.getGroupBy(req, res, next)
);

router.get(
  '/projects/:projectId/search',
  authenticate,
  validateUuidParam('projectId'),
  requireProjectAccess(),
  requireCapability('PROJECT_READ'),
  (req, res, next) => analyticsController.search(req, res, next)
);

export default router;
