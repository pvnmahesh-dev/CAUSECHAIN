import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { resolveAppEnv, resolveMongoUri, resolveStagingProfile } from './env';

// Ensure environment variables are loaded (supports running from backend/ or project root)
const envCandidate = path.resolve(process.cwd(), '.env');
const backendEnvCandidate = path.resolve(process.cwd(), 'backend', '.env');
const resolvedEnvPath = fs.existsSync(envCandidate)
  ? envCandidate
  : fs.existsSync(backendEnvCandidate)
  ? backendEnvCandidate
  : path.resolve(__dirname, '../../.env');
dotenv.config({ path: resolvedEnvPath });

/**
 * Resolves the appropriate MongoDB URI based on NODE_ENV.
 */
export function getMongoUri(): string {
  const nodeEnv = process.env.NODE_ENV || 'development';
  if (nodeEnv === 'test') {
    return (
      process.env.TEST_MONGODB_URI ||
      'mongodb://127.0.0.1:27017/causechain_test'
    );
  }
  const appEnv = resolveAppEnv(process.env.APP_ENV, nodeEnv);
  const stagingProfile = resolveStagingProfile(process.env.STAGING_PROFILE, appEnv, nodeEnv);
  return (
    resolveMongoUri(process.env.MONGODB_URI, nodeEnv, stagingProfile, appEnv) ||
    'mongodb://127.0.0.1:27017/causechain_dev'
  );
}

/**
 * Connects to MongoDB using a singleton connection lifecycle.
 */
export async function connectMongo(customUri?: string): Promise<typeof mongoose> {
  const uri = customUri || getMongoUri();

  // If already connected or connecting, return the existing connection
  if (mongoose.connection.readyState === 1) {
    return mongoose;
  }
  if (mongoose.connection.readyState === 2) {
    await new Promise((resolve) => mongoose.connection.once('connected', resolve));
    return mongoose;
  }

  try {
    const conn = await mongoose.connect(uri, {
      autoIndex: true,
      serverSelectionTimeoutMS: 5000,
    });

    if (process.env.NODE_ENV !== 'test') {
      const dbName = mongoose.connection.name;
      console.log(`[MongoDB] Connected to database: "${dbName}"`);
    }

    return conn;
  } catch (err: any) {
    const sanitizedMsg = err.message
      ? err.message.replace(/\/\/[^@]+@/, '//***:***@')
      : 'Connection failed';
    console.error(`[MongoDB Error] Failed to connect: ${sanitizedMsg}`);
    throw err;
  }
}

/**
 * Gracefully disconnects from MongoDB.
 */
export async function disconnectMongo(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    if (process.env.NODE_ENV !== 'test') {
      console.log('[MongoDB] Disconnected successfully');
    }
  }
}

/**
 * Checks whether MongoDB is actively connected and ready for queries.
 */
export function isMongoConnected(): boolean {
  return mongoose.connection.readyState === 1;
}

/**
 * Disables Mongoose command buffering so queries fail fast (0ms) instead of hanging for 10s
 * when MongoDB is deliberately deferred in staging.
 */
export function disableMongoCommandBuffering(): void {
  mongoose.set('bufferCommands', false);
}

/**
 * Returns current MongoDB connection status.
 */
export function getMongoStatus(): 'disconnected' | 'connected' | 'connecting' | 'disconnecting' {
  switch (mongoose.connection.readyState) {
    case 1:
      return 'connected';
    case 2:
      return 'connecting';
    case 3:
      return 'disconnecting';
    default:
      return 'disconnected';
  }
}

export default mongoose;
