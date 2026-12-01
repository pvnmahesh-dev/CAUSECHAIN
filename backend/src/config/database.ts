import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { Pool, PoolConfig } from 'pg';
import { parse as parseConnectionString } from 'pg-connection-string';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../generated/prisma/client';
import { resolveDatabaseUrl } from './env';

// Load environment variables
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

// Prevent multiple instances of Prisma Client & pg.Pool during hot-reloading
declare global {
  // eslint-disable-next-line no-var
  var __causechain_prisma__: PrismaClient | undefined;
  // eslint-disable-next-line no-var
  var __causechain_pg_pool__: Pool | undefined;
}

// Select active database URL based on environment (causechain_test vs causechain_dev)
const isTestEnv =
  process.env.NODE_ENV === 'test' ||
  Boolean(process.env.npm_lifecycle_event && process.env.npm_lifecycle_event.includes('test'));

const activeDatabaseUrl = isTestEnv
  ? (process.env.TEST_DATABASE_URL || process.env.DATABASE_URL?.replace('/causechain_dev', '/causechain_test'))
  : resolveDatabaseUrl(process.env.DATABASE_URL, process.env.NODE_ENV || 'development');

function createPoolConfig(): PoolConfig {
  if (!activeDatabaseUrl) {
    return {
      max: 1,
      connectionTimeoutMillis: 1000,
    };
  }

  // Parse connection string to avoid pg-connection-string overriding explicit ssl options
  const parsed = parseConnectionString(activeDatabaseUrl);
  delete parsed.ssl;

  const hasSslQuery =
    activeDatabaseUrl.includes('sslmode=') ||
    activeDatabaseUrl.includes('ssl=');
  const isProdOrStaging =
    process.env.NODE_ENV === 'production' ||
    process.env.NODE_ENV === 'staging';

  const customCa =
    process.env.DATABASE_CA_CERT ||
    (process.env.PGSSLROOTCERT && fs.existsSync(process.env.PGSSLROOTCERT)
      ? fs.readFileSync(process.env.PGSSLROOTCERT, 'utf8')
      : undefined);

  const config: PoolConfig = {
    host: parsed.host || undefined,
    port: parsed.port ? parseInt(parsed.port, 10) : undefined,
    database: parsed.database || undefined,
    user: parsed.user || undefined,
    password: parsed.password || undefined,
    max: parseInt(process.env.DB_POOL_MAX || '10', 10),
    idleTimeoutMillis: parseInt(process.env.DB_POOL_IDLE_TIMEOUT_MS || '30000', 10),
    connectionTimeoutMillis: parseInt(process.env.DB_POOL_CONNECT_TIMEOUT_MS || '5000', 10),
  };

  // Enforce strict TLS when SSL is enabled or in production/staging environments
  if (hasSslQuery || isProdOrStaging) {
    config.ssl = {
      rejectUnauthorized: true,
      ...(customCa ? { ca: customCa } : {}),
    };
  }

  return config;
}

export const pool: Pool =
  global.__causechain_pg_pool__ || new Pool(createPoolConfig());

const adapter = new PrismaPg(pool);

export const prisma: PrismaClient =
  global.__causechain_prisma__ ||
  new PrismaClient({
    adapter,
    log:
      process.env.NODE_ENV === 'development'
        ? [
            { emit: 'stdout', level: 'error' },
            { emit: 'stdout', level: 'warn' },
          ]
        : [{ emit: 'stdout', level: 'error' }],
  });

if (process.env.NODE_ENV !== 'production') {
  global.__causechain_pg_pool__ = pool;
  global.__causechain_prisma__ = prisma;
}

/**
 * Verifies database connectivity on application startup.
 */
export async function connectDatabase(): Promise<void> {
  await prisma.$connect();
  await prisma.$queryRaw`SELECT 1`;
}

// Application-owned idempotent shutdown promise guard
let shutdownPromise: Promise<void> | null = null;

/**
 * Gracefully disconnects Prisma and terminates the external PostgreSQL connection pool.
 * Idempotent: repeated invocations return the same completion promise without throwing.
 */
export async function disconnectDatabase(): Promise<void> {
  if (shutdownPromise) {
    return shutdownPromise;
  }

  shutdownPromise = (async () => {
    try {
      await prisma.$disconnect();
    } catch {
      // Prisma disconnection errors are non-fatal during shutdown drain
    }

    if (pool && !pool.ending && !pool.ended) {
      try {
        await pool.end();
      } catch {
        // Pool termination errors guarded against duplicate invocation
      }
    }
  })();

  return shutdownPromise;
}

export default prisma;
