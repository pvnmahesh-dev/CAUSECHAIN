import { Request, Response } from 'express';
import prisma from '../config/database';
import mongoose from '../config/mongo';
import { cacheService } from '../services/cache';
import { config, isStagingMongoDeferred, AppEnv } from '../config/env';

export interface LivenessResponse {
  status: 'ok';
  service: string;
  timestamp: string;
  uptime: number;
}

export interface ReadinessResponse {
  status: 'ready' | 'not_ready';
  service: string;
  timestamp: string;
  environment?: string;
  appEnv?: AppEnv;
  profile?: string;
  checks: {
    postgres: 'healthy' | 'unhealthy';
    mongodb: 'healthy' | 'unhealthy' | 'deferred';
    redis: 'healthy' | 'degraded' | 'disabled';
  };
}

export interface DetailedHealthResponse {
  status: 'ok' | 'degraded' | 'error';
  service: string;
  version: string;
  timestamp: string;
  uptime: number;
  environment: string;
  appEnv?: AppEnv;
  profile?: string;
  checks: {
    postgres: 'healthy' | 'unhealthy';
    mongodb: 'healthy' | 'unhealthy' | 'deferred';
    redis: 'healthy' | 'degraded' | 'disabled';
  };
}

/**
 * Liveness Probe Endpoint (/health/live or /api/health/live).
 * Fast check indicating whether the Node.js process is active and responsive.
 * Used by container orchestrators (Kubernetes, Docker) to detect hung/deadlocked processes.
 */
export const getLiveness = (_req: Request, res: Response<LivenessResponse>): void => {
  res.status(200).json({
    status: 'ok',
    service: 'causechain-backend',
    timestamp: new Date().toISOString(),
    uptime: Math.floor(process.uptime()),
  });
};

/**
 * Readiness Probe Endpoint (/health/ready or /api/health/ready).
 * Actively checks database and dependency connectivity to determine if this instance
 * can safely accept user traffic.
 *
 * Security Invariant: Never exposes database credentials, hostnames, IP addresses,
 * or raw error stack traces to clients.
 */
export const getReadiness = async (_req: Request, res: Response<ReadinessResponse>): Promise<void> => {
  let postgresStatus: 'healthy' | 'unhealthy' = 'healthy';
  let mongoStatus: 'healthy' | 'unhealthy' | 'deferred' = 'healthy';

  // 1. PostgreSQL Active Ping
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    postgresStatus = 'unhealthy';
  }

  // 2. MongoDB Check (Profile-Aware)
  const isMongoDeferred = isStagingMongoDeferred(config);
  if (isMongoDeferred) {
    mongoStatus = 'deferred';
  } else {
    try {
      if (mongoose.connection.readyState !== 1) {
        mongoStatus = 'unhealthy';
      }
    } catch {
      mongoStatus = 'unhealthy';
    }
  }

  // 3. Optional Redis Cache Check
  let redisStatus: 'healthy' | 'degraded' | 'disabled' = 'disabled';
  try {
    if (cacheService && cacheService.isEnabled()) {
      redisStatus = cacheService.isAvailable() ? 'healthy' : 'degraded';
    }
  } catch {
    redisStatus = 'degraded';
  }

  // Core readiness requires PostgreSQL, and MongoDB unless explicitly deferred by approved staging profile
  const isMongoReady = isMongoDeferred ? true : mongoStatus === 'healthy';
  const isReady = postgresStatus === 'healthy' && isMongoReady;

  const responsePayload: ReadinessResponse = {
    status: isReady ? 'ready' : 'not_ready',
    service: 'causechain-backend',
    timestamp: new Date().toISOString(),
    environment: config.nodeEnv,
    appEnv: config.appEnv,
    profile: config.stagingProfile,
    checks: {
      postgres: postgresStatus,
      mongodb: mongoStatus,
      redis: redisStatus,
    },
  };

  if (isReady) {
    res.status(200).json(responsePayload);
  } else {
    res.status(503).json(responsePayload);
  }
};

/**
 * General Health Check Endpoint (/health or /api/health).
 * Returns overall service health and component status with zero leaked secrets.
 */
export const getHealth = async (_req: Request, res: Response<DetailedHealthResponse>): Promise<void> => {
  let postgresStatus: 'healthy' | 'unhealthy' = 'healthy';
  let mongoStatus: 'healthy' | 'unhealthy' | 'deferred' = 'healthy';

  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    postgresStatus = 'unhealthy';
  }

  const isMongoDeferred = isStagingMongoDeferred(config);
  if (isMongoDeferred) {
    mongoStatus = 'deferred';
  } else {
    try {
      if (mongoose.connection.readyState !== 1) {
        mongoStatus = 'unhealthy';
      }
    } catch {
      mongoStatus = 'unhealthy';
    }
  }

  let redisStatus: 'healthy' | 'degraded' | 'disabled' = 'disabled';
  try {
    if (cacheService && cacheService.isEnabled()) {
      redisStatus = cacheService.isAvailable() ? 'healthy' : 'degraded';
    }
  } catch {
    redisStatus = 'degraded';
  }

  const isCoreHealthy = postgresStatus === 'healthy' && (isMongoDeferred ? true : mongoStatus === 'healthy');
  const isDegraded = isCoreHealthy && (redisStatus === 'degraded' || isMongoDeferred);

  const overallStatus: 'ok' | 'degraded' | 'error' = !isCoreHealthy
    ? 'error'
    : isDegraded
      ? 'degraded'
      : 'ok';

  const responsePayload: DetailedHealthResponse = {
    status: overallStatus,
    service: 'causechain-backend',
    version: '0.1.0',
    timestamp: new Date().toISOString(),
    uptime: Math.floor(process.uptime()),
    environment: config.nodeEnv,
    appEnv: config.appEnv,
    profile: config.stagingProfile,
    checks: {
      postgres: postgresStatus,
      mongodb: mongoStatus,
      redis: redisStatus,
    },
  };

  const httpStatus = isCoreHealthy ? 200 : 503;
  res.status(httpStatus).json(responsePayload);
};

export const healthController = {
  getLiveness,
  getReadiness,
  getHealth,
};
