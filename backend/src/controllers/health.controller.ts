import { Request, Response } from 'express';

export interface HealthCheckResponse {
  status: 'ok' | 'error';
  service: string;
  timestamp: string;
  uptime: number;
  environment: string;
}

export const getHealth = (_req: Request, res: Response<HealthCheckResponse>): void => {
  res.status(200).json({
    status: 'ok',
    service: 'causechain-backend',
    timestamp: new Date().toISOString(),
    uptime: Math.floor(process.uptime()),
    environment: process.env.NODE_ENV || 'development',
  });
};

