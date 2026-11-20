import { Request, Response, NextFunction } from 'express';
import { Prisma } from '@prisma/client';

export interface AppError extends Error {
  statusCode?: number;
  code?: string;
  headers?: Record<string, string>;
}

export const errorHandler = (
  err: any,
  _req: Request,
  res: Response,
  _next: NextFunction
): void => {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal Server Error';
  let errorCode: string | undefined = err.code || undefined;

  // Set response headers if defined on the error (e.g. WWW-Authenticate for 401)
  if (err.headers && typeof err.headers === 'object') {
    for (const [key, value] of Object.entries(err.headers)) {
      if (typeof value === 'string') {
        res.setHeader(key, value);
      }
    }
  }

  // Handle Prisma Known Request Errors
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    errorCode = err.code;

    switch (err.code) {
      case 'P2002': {
        statusCode = 409;
        const target = (err.meta?.target as string[]) || [];
        message = `Resource conflict: unique constraint violation on field(s) [${target.join(', ')}].`;
        break;
      }
      case 'P2003': {
        statusCode = 400;
        message = 'Foreign key constraint violation: referenced entity does not exist.';
        break;
      }
      case 'P2025': {
        statusCode = 404;
        message = 'The requested record was not found or has already been removed.';
        break;
      }
      case 'P1001':
      case 'P1002': {
        statusCode = 503;
        message = 'Database service is temporarily unreachable. Please try again shortly.';
        break;
      }
      default: {
        statusCode = 400;
        message = 'Database operation failed due to a constraint or execution error.';
        break;
      }
    }
  } else if (err instanceof Prisma.PrismaClientValidationError) {
    statusCode = 400;
    message = 'Invalid database query input: data format or required field constraint violation.';
  } else if (err instanceof Prisma.PrismaClientInitializationError) {
    statusCode = 503;
    message = 'Database connection initialization failed.';
  }

  // Safe logging: Never log sensitive parameters or credentials
  console.error(`[Error] [${new Date().toISOString()}] ${statusCode} - ${message} (Code: ${errorCode || 'N/A'})`);

  const isProduction = process.env.NODE_ENV === 'production';
  const sanitizedMessage =
    isProduction && statusCode >= 500
      ? 'An internal server error occurred.'
      : message;

  res.status(statusCode).json({
    status: 'error',
    statusCode,
    message: sanitizedMessage,
    ...(errorCode && { code: errorCode }),
  });
};
