import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { resolveMongoUri } from './env';

// Ensure environment variables are loaded
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

/**
 * Resolves the appropriate MongoDB URI based on NODE_ENV.
 */
export function getMongoUri(): string {
  if (process.env.NODE_ENV === 'test') {
    return (
      process.env.TEST_MONGODB_URI ||
      'mongodb://127.0.0.1:27017/causechain_test'
    );
  }
  return resolveMongoUri(process.env.MONGODB_URI, process.env.NODE_ENV || 'development') ||
    'mongodb://127.0.0.1:27017/causechain_dev';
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
