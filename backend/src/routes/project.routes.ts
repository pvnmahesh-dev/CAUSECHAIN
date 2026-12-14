import { Router } from 'express';
import { projectController } from '../controllers/project.controller';
import { authenticate } from '../middleware/authenticate';
import { requireOwner } from '../middleware/authorizeProject';
import { validateUuidParam } from '../middleware/validateParams';

const router = Router();

// List all projects accessible to authenticated user (owned, member, or global admin)
router.get(
  '/projects',
  authenticate,
  (req, res, next) => projectController.list(req, res, next)
);

// Create new bounded project workspace
router.post(
  '/projects',
  authenticate,
  (req, res, next) => projectController.create(req, res, next)
);

// Atomic Project Ownership Transfer (Owner or Global Admin only)
router.post(
  '/projects/:projectId/transfer-ownership',
  authenticate,
  validateUuidParam('projectId'),
  requireOwner(),
  (req, res, next) => projectController.transferOwnership(req, res, next)
);

export default router;
