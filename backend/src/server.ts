import express, { Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { config } from './config/env';
import { createApiRouter } from './routes';
import { notFoundHandler } from './middleware/notFoundHandler';
import { errorHandler } from './middleware/errorHandler';
import { cookieParser } from './middleware/cookieParser';
import { getAllowedOrigins } from './middleware/csrfGuard';

import { connectDatabase, disconnectDatabase } from './config/database';
import { connectMongo, disconnectMongo } from './config/mongo';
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
          imgSrc: ["'self'", 'data:', 'https:'],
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

  // Request Parsing with explicit body limit (DoS mitigation)
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  // Cookie Parsing
  app.use(cookieParser);

  // Request Logging
  if (effectiveEnv !== 'test') {
    app.use(morgan(effectiveEnv === 'production' ? 'combined' : 'dev'));
  }

  // API Routes
  app.use('/api', createApiRouter({ nodeEnv: effectiveEnv }));

  // 404 Fallback Handler
  app.use(notFoundHandler);

  // Centralized Error Handling
  app.use(errorHandler);

  return app;
};

const app = createApp();

if (process.env.NODE_ENV !== 'test' && require.main === module) {
  const server = app.listen(config.port, async () => {
    console.log(`[Server] CAUSECHAIN backend running at http://localhost:${config.port}`);
    console.log(`[Server] Environment: ${config.nodeEnv}`);
    console.log(`[Server] Health check: http://localhost:${config.port}/api/health`);

    try {
      await connectDatabase();
      console.log('[PostgreSQL] Connected successfully via Prisma');
    } catch (err: any) {
      console.error(`[PostgreSQL Warning] Connection deferred: ${err.message}`);
    }

    try {
      await connectMongo();
      console.log('[MongoDB] Connected successfully via Mongoose');
    } catch (err: any) {
      console.error(`[MongoDB Warning] Connection deferred: ${err.message}`);
    }

    // Start background evidence reconciliation daemon
    startEvidenceReconciliationJob();
  });

  const shutdown = async () => {
    console.log('[Server] Gracefully shutting down...');
    stopEvidenceReconciliationJob();
    server.close(async () => {
      await disconnectDatabase();
      await disconnectMongo();
      process.exit(0);
    });
  };

  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

export default app;

