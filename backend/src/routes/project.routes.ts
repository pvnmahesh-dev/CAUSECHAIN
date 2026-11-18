import { Router } from 'express';
import { projectController } from '../controllers/project.controller';
import { authenticate } from '../middleware/authenticate';
import { requireOwner } from '../middleware/authorizeProject';

const router = Router();

// Atomic Project Ownership Transfer (Owner or Global Admin only)
router.post(
  '/projects/:projectId/transfer-ownership',
  authenticate,
  requireOwner(),
  (req, res, next) => projectController.transferOwnership(req, res, next)
);

export default router;
