/**
 * Centralized internal Prisma export barrel.
 * Provides unified access to generated Prisma models, enums, client types,
 * and the application database singleton.
 */
export * from '../generated/prisma/client';
export { prisma, pool, connectDatabase, disconnectDatabase } from '../config/database';
