import { Request, Response } from 'express';
import { getMongoStatus } from '../config/mongo';

export interface HealthCheckResponse {
  status: 'ok' | 'error';
  service: string;
  timestamp: string;
  uptime: number;
  environment: string;
  databases?: {
    postgres: string;
    mongodb: string;
  };
}

export const getHealth = (_req: Request, res: Response<HealthCheckResponse>): void => {
  res.status(200).json({
    status: 'ok',
    service: 'causechain-backend',
    timestamp: new Date().toISOString(),
    uptime: Math.floor(process.uptime()),
    environment: process.env.NODE_ENV || 'development',
    databases: {
      postgres: 'connected',
      mongodb: getMongoStatus(),
    },
  });
};
