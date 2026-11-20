import { PrismaClient } from '@prisma/client';
import dotenv from 'dotenv';
import path from 'path';

// Load environment variables
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

// Prevent multiple instances of Prisma Client during hot-reloading
declare global {
  // eslint-disable-next-line no-var
  var __causechain_prisma__: PrismaClient | undefined;
}

// Select active database URL based on environment (causechain_test vs causechain_dev)
const isTestEnv =
  process.env.NODE_ENV === 'test' ||
  Boolean(process.env.npm_lifecycle_event && process.env.npm_lifecycle_event.includes('test'));

const activeDatabaseUrl = isTestEnv
  ? (process.env.TEST_DATABASE_URL || process.env.DATABASE_URL?.replace('/causechain_dev', '/causechain_test'))
  : process.env.DATABASE_URL;

if (process.env.NODE_ENV === 'production' && !activeDatabaseUrl) {
  throw new Error('FATAL: DATABASE_URL environment variable is required in production.');
}

export const prisma: PrismaClient =
  global.__causechain_prisma__ ||
  new PrismaClient({
    datasources: activeDatabaseUrl ? { db: { url: activeDatabaseUrl } } : undefined,
    log:
      process.env.NODE_ENV === 'development'
        ? [
          { emit: 'stdout', level: 'error' },
          { emit: 'stdout', level: 'warn' },
        ]
        : [{ emit: 'stdout', level: 'error' }],
  });

if (process.env.NODE_ENV !== 'production') {
  global.__causechain_prisma__ = prisma;
}

/**
 * Verifies database connectivity on application startup.
 */
export async function connectDatabase(): Promise<void> {
  await prisma.$connect();
  await prisma.$queryRaw`SELECT 1`;
}

/**
 * Gracefully disconnects Prisma on application shutdown.
 */
export async function disconnectDatabase(): Promise<void> {
  await prisma.$disconnect();
}

export default prisma;
