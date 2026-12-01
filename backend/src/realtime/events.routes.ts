import { Router } from 'express';
import { eventsController } from './events.controller';
import { authenticate } from '../middleware/authenticate';
import { requireProjectAccess, requireCapability } from '../middleware/authorizeProject';

const router = Router();

/**
 * GET /api/projects/:projectId/events
 * Real-time event recovery endpoint for catching up missed events.
 * Protected by JWT authentication and project membership authorization.
 */
router.get(
  '/projects/:projectId/events',
  authenticate,
  requireProjectAccess(),
  requireCapability('PROJECT_READ'),
  (req, res, next) => eventsController.sync(req, res, next)
);

export default router;
