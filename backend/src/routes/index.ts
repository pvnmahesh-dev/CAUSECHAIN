import { Router } from 'express';
import healthRoutes from './health.routes';
import evidenceRoutes from './evidence.routes';
import authRoutes from './auth.routes';
import projectRoutes from './project.routes';
import decisionRoutes from './decision.routes';
import relationshipRoutes from './relationship.routes';
import scenarioRoutes from './scenario.routes';
import analyticsRoutes from './analytics.routes';
import aiCouncilRoutes from './aiCouncil.routes';
import backupRoutes from './backup.routes';
import billingRoutes from './billing.routes';
import eventsRoutes from '../realtime/events.routes';
import authTestRoutes from './authTest.routes';
import rbacTestRoutes from './rbacTest.routes';

export interface ApiRouterOptions {
  nodeEnv?: string;
}

/**
 * Creates and configures the top-level API router.
 *
 * Production-Boundary Invariant:
 * Demonstration and test routers (/api/rbac-test and /api/auth-test) are strictly
 * excluded when NODE_ENV === 'production'. They are mounted only in 'development'
 * and 'test' environments to prevent unauthorized demonstration endpoint exposure.
 */
export function createApiRouter(options: ApiRouterOptions = {}): Router {
  const router = Router();
  const currentEnv = options.nodeEnv || process.env.NODE_ENV || 'development';
  const isProduction = currentEnv === 'production';

  // Core production routes
  router.use('/', healthRoutes);
  router.use('/', evidenceRoutes);
  router.use('/auth', authRoutes);
  router.use('/', projectRoutes);
  router.use('/', analyticsRoutes);
  router.use('/', decisionRoutes);
  router.use('/', relationshipRoutes);
  router.use('/', scenarioRoutes);
  router.use('/', aiCouncilRoutes);
  router.use('/', backupRoutes);
  router.use('/billing', billingRoutes);
  router.use('/', eventsRoutes);

  // Non-production test & demonstration routes
  if (!isProduction) {
    router.use('/auth-test', authTestRoutes);
    router.use('/rbac-test', rbacTestRoutes);
  }

  return router;
}

const defaultRouter = createApiRouter();
export default defaultRouter;


