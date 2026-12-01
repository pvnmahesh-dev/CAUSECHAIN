import express, { Express } from 'express';
import http from 'http';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { config, isStagingMongoDeferred } from './config/env';
import { createApiRouter } from './routes';
import healthRoutes from './routes/health.routes';
import { notFoundHandler } from './middleware/notFoundHandler';
import { errorHandler } from './middleware/errorHandler';
import { cookieParser } from './middleware/cookieParser';
import { getAllowedOrigins } from './middleware/csrfGuard';
import { logger } from './utils/logger';

import { connectDatabase, disconnectDatabase } from './config/database';
import { connectMongo, disconnectMongo, disableMongoCommandBuffering } from './config/mongo';
import { cacheService } from './services/cache';
import { backupSchedulerService } from './services/backup/backupScheduler.service';
import { realtimeService } from './realtime/realtime.service';
import {
  startEvidenceReconciliationJob,
  stopEvidenceReconciliationJob,
} from './jobs/evidenceReconciliation.job';

export interface AppOptions {
  nodeEnv?: string;
  trustProxy?: boolean | string | number | string[];
  corsOrigin?: string;
}

export const createApp = (options: AppOptions = {}): Express => {
  const app = express();
  const effectiveEnv = options.nodeEnv || process.env.NODE_ENV || config.nodeEnv;
  const effectiveTrustProxy =
    options.trustProxy !== undefined ? options.trustProxy : config.trustProxy;
  const effectiveCorsOrigin = options.corsOrigin || config.corsOrigin;

  // Strict Trust Proxy Configuration:
  // When false (default), Express req.ip is derived strictly from socket.remoteAddress,
  // completely ignoring spoofed client-supplied X-Forwarded-For headers.
  if (effectiveTrustProxy !== false) {
    app.set('trust proxy', effectiveTrustProxy);
  } else {
    app.set('trust proxy', false);
  }

  // CORS Allowed Origins (Explicit allowed origins for credentialed sessions)
  const allowedOrigins = getAllowedOrigins(effectiveEnv, effectiveCorsOrigin);

  // Security Headers
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:'],
          connectSrc: ["'self'", ...allowedOrigins],
          frameAncestors: ["'none'"],
          objectSrc: ["'none'"],
        },
      },
      crossOriginEmbedderPolicy: false,
      hsts: {
        maxAge: 31536000,
        includeSubDomains: true,
        preload: true,
      },
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      xContentTypeOptions: true,
      xFrameOptions: { action: 'deny' },
    })
  );

  // CORS Configuration
  app.use(
    cors({
      origin: allowedOrigins,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Idempotency-Key'],
      credentials: true,
    })
  );

  // Request Parsing with explicit body limit (DoS mitigation) and rawBody capture for webhook verification
  app.use(
    express.json({
      limit: '10mb',
      verify: (req: any, _res: any, buf: Buffer) => {
        req.rawBody = buf;
      },
    })
  );
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  // Cookie Parsing
  app.use(cookieParser);

  // Request Logging
  if (effectiveEnv !== 'test') {
    app.use(morgan(effectiveEnv === 'production' ? 'combined' : 'dev'));
  }

  // API Routes
  app.use('/api', createApiRouter({ nodeEnv: effectiveEnv }));

  // Root-level health probes (supports orchestrators querying /health, /health/live, /health/ready directly)
  app.use('/', healthRoutes);

  // 404 Fallback Handler
  app.use(notFoundHandler);

  // Centralized Error Handling
  app.use(errorHandler);

  return app;
};

const app = createApp();

if (process.env.NODE_ENV !== 'test' && require.main === module) {
  // Production startup validation: fail fast if critical production invariants fail
  if (config.appEnv === 'production' || config.appEnv === 'staging') {
    if (!config.databaseUrl) {
      logger.fatal('FATAL: Production startup halted: DATABASE_URL is not configured.');
      process.exit(1);
    }
    const isMongoDeferred = isStagingMongoDeferred(config);
    if (!isMongoDeferred && !config.mongodbUri) {
      logger.fatal('FATAL: Production startup halted: MONGODB_URI is not configured.');
      process.exit(1);
    }
    if (!config.jwtSecret || config.jwtSecret.length < 32) {
      logger.fatal('FATAL: Production startup halted: JWT_SECRET must be at least 32 characters.');
      process.exit(1);
    }
  }

  const httpServer = http.createServer(app);

  // Initialize Socket.IO real-time server attached to shared HTTP server
  realtimeService.init(httpServer, {
    nodeEnv: config.nodeEnv,
    corsOrigin: config.corsOrigin,
  });

  const server = httpServer.listen(config.port, async () => {
    logger.info(`[Server] CAUSECHAIN backend running at http://localhost:${config.port}`);
    logger.info(`[Server] Environment: ${config.nodeEnv}`);
    logger.info(`[Server] Liveness probe: http://localhost:${config.port}/health/live`);
    logger.info(`[Server] Readiness probe: http://localhost:${config.port}/health/ready`);
    logger.info(`[Server] Realtime WebSockets: enabled via Socket.IO at /socket.io`);

    try {
      await connectDatabase();
      logger.info('[PostgreSQL] Connected successfully via Prisma');
    } catch (err: any) {
      if (config.nodeEnv === 'production' || config.nodeEnv === 'staging') {
        logger.fatal(`[PostgreSQL Fatal] Production startup aborted: ${err.message}`);
        process.exit(1);
      } else {
        logger.warn(`[PostgreSQL Warning] Connection deferred: ${err.message}`);
      }
    }

    const isMongoDeferred = isStagingMongoDeferred(config);
    if (!isMongoDeferred) {
      try {
        await connectMongo();
        logger.info('[MongoDB] Connected successfully via Mongoose');
      } catch (err: any) {
        if (config.appEnv === 'production' || config.appEnv === 'staging') {
          logger.fatal(`[MongoDB Fatal] Production startup aborted: ${err.message}`);
          process.exit(1);
        } else {
          logger.warn(`[MongoDB Warning] Connection deferred: ${err.message}`);
        }
      }

      // Start background evidence reconciliation daemon only when MongoDB is active
      startEvidenceReconciliationJob();
    } else {
      disableMongoCommandBuffering();
      logger.warn(
        '[MongoDB Notice] Running under STAGING_PROFILE=option_c_deferred_mongo. MongoDB connection and reconciliation daemon are DEFERRED. MongoDB-dependent endpoints return HTTP 503 (FEATURE_DEFERRED_STAGING).'
      );
    }

    // Start automated backup scheduler if enabled and not deferred
    if (config.backup.enabled && !isMongoDeferred) {
      backupSchedulerService.start();
      logger.info('[BackupScheduler] Scheduled automated backup daemon started.');
    }
  });

  let isShuttingDown = false;
  const shutdown = async (signal: string) => {
    if (isShuttingDown) return;
    isShuttingDown = true;
    logger.info(`[Server] Received ${signal}. Gracefully shutting down...`);

    const isMongoDeferred = isStagingMongoDeferred(config);

    // Stop background cron jobs
    if (!isMongoDeferred) {
      stopEvidenceReconciliationJob();
    }
    if (config.backup.enabled) {
      backupSchedulerService.stop();
    }

    // 10-second drain timeout to prevent hanging on stalled keep-alive requests
    const forceExitTimer = setTimeout(() => {
      logger.error('[Server] Graceful shutdown drain timed out after 10s. Forcing exit.');
      process.exit(1);
    }, 10000);
    forceExitTimer.unref();

    // Close real-time Socket.IO connections
    await realtimeService.close();

    server.close(async (err) => {
      if (err) {
        logger.error(`[Server] Error closing HTTP server: ${err.message}`);
      }
      try {
        await cacheService.disconnect();
        await disconnectDatabase();
        if (!isMongoDeferred) {
          await disconnectMongo();
        }
        logger.info('[Server] All services cleanly disconnected. Process exiting.');
        process.exit(0);
      } catch (dbErr: any) {
        logger.error(`[Server] Error during database disconnection: ${dbErr.message}`);
        process.exit(1);
      }
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

export default app;

