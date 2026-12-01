import { Request, Response, NextFunction } from 'express';
import { config, isStagingMongoDeferred } from '../config/env';
import { isMongoConnected } from '../config/mongo';

export interface RequireMongoOptions {
  customMessage?: string;
  customCode?: string;
}

/**
 * Middleware: Enforces MongoDB availability.
 *
 * When running under the approved Option C staging profile with deferred MongoDB
 * (STAGING_PROFILE=option_c_deferred_mongo), immediately intercepts MongoDB-dependent
 * endpoints and returns HTTP 503 with stable error code FEATURE_DEFERRED_STAGING
 * without leaking database credentials or triggering Mongoose buffer timeouts.
 */
export function requireMongo(options: RequireMongoOptions = {}) {
  return (_req: Request, res: Response, next: NextFunction): void => {
    const isMongoDeferred = isStagingMongoDeferred(config);

    if (isMongoDeferred) {
      res.status(503).json({
        status: 'degraded',
        statusCode: 503,
        code: options.customCode || 'FEATURE_DEFERRED_STAGING',
        message:
          options.customMessage ||
          'This feature requires MongoDB, which is deferred in the Option C staging profile.',
        remediation:
          'Deploy MongoDB Atlas M0 and configure MONGODB_URI to enable this feature.',
      });
      return;
    }

    if (!isMongoConnected() && config.nodeEnv !== 'test') {
      res.status(503).json({
        status: 'error',
        statusCode: 503,
        code: 'MONGODB_UNAVAILABLE',
        message: 'MongoDB service is currently unavailable.',
      });
      return;
    }

    next();
  };
}

export default requireMongo;
