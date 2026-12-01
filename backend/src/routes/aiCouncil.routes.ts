import { Router } from 'express';
import { aiCouncilController } from '../controllers/aiCouncil.controller';
import { authenticate } from '../middleware/authenticate';
import { requireProjectAccess, requireCapability } from '../middleware/authorizeProject';
import { csrfGuard } from '../middleware/csrfGuard';
import { validateUuidParam } from '../middleware/validateParams';
import { aiCouncilRateLimiter } from '../middleware/rateLimiter';
import { requireMongo } from '../middleware/requireMongo';

const router = Router();

// Trigger Multi-Agent Deliberation (SSE stream or JSON)
router.post(
  '/projects/:projectId/decisions/:decisionId/ai-council/deliberate',
  authenticate,
  validateUuidParam('projectId'),
  validateUuidParam('decisionId'),
  requireProjectAccess(),
  requireCapability('AI_DELIBERATION_TRIGGER'),
  csrfGuard,
  aiCouncilRateLimiter.middleware(),
  aiCouncilController.deliberate.bind(aiCouncilController)
);

// List Deliberation Runs for a Decision
router.get(
  '/projects/:projectId/decisions/:decisionId/ai-council/runs',
  authenticate,
  validateUuidParam('projectId'),
  validateUuidParam('decisionId'),
  requireProjectAccess(),
  requireCapability('PROJECT_READ'),
  requireMongo({
    customMessage:
      'AI Council run history requires MongoDB, which is deferred in Option C staging.',
  }),
  aiCouncilController.listRunsForDecision.bind(aiCouncilController)
);

// Get Specific Deliberation Run Dossier
router.get(
  '/projects/:projectId/ai-council/runs/:sessionId',
  authenticate,
  validateUuidParam('projectId'),
  requireProjectAccess(),
  requireCapability('PROJECT_READ'),
  requireMongo({
    customMessage:
      'AI Council run dossier retrieval requires MongoDB, which is deferred in Option C staging.',
  }),
  aiCouncilController.getRunDetails.bind(aiCouncilController)
);

export default router;
