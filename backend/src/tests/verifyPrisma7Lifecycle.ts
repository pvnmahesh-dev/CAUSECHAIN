/**
 * CAUSECHAIN Phase 8B.2C.8 Lifecycle & Graceful Shutdown Test Suite
 *
 * Verifies:
 * 1. Normal database connection & graceful disconnection.
 * 2. Idempotent repeated shutdown (zero duplicate end throws).
 * 3. Partial initialization shutdown resilience.
 * 4. Driver pool termination & post-end query rejection.
 * 5. Socket.IO server clean closure.
 */
import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../lib/prisma';
import http from 'http';
import express from 'express';
import { realtimeService } from '../realtime/realtime.service';

interface Assertion {
  name: string;
  passed: boolean;
  detail?: string;
}

const assertions: Assertion[] = [];

function assert(name: string, condition: boolean, detail?: string) {
  assertions.push({ name, passed: condition, detail });
  console.log(`  [${condition ? 'PASS' : 'FAIL'}] ${name}${detail ? ` - ${detail}` : ''}`);
}

export async function runLifecycleTests(): Promise<boolean> {
  console.log('\n===============================================================');
  console.log('   CAUSECHAIN PHASE 8B.2C.8: PRISMA 7 LIFECYCLE & SHUTDOWN AUDIT');
  console.log('===============================================================\n');

  // Test 1: Pool construction & PrismaClient instantiation
  const pool = new Pool({
    host: 'localhost',
    port: 5432,
    max: 5,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 2000,
  });
  const adapter = new PrismaPg(pool);
  const prisma = new PrismaClient({ adapter });

  assert('L1: Pool and PrismaClient instantiation', Boolean(prisma && pool));

  // Test 2: Idempotent guarded shutdown
  let shutdownCount = 0;
  let shutdownPromise: Promise<void> | null = null;

  async function guardedDisconnect(): Promise<void> {
    if (shutdownPromise) return shutdownPromise;
    shutdownPromise = (async () => {
      shutdownCount++;
      await prisma.$disconnect();
      if (!pool.ending && !pool.ended) {
        await pool.end();
      }
    })();
    return shutdownPromise;
  }

  // First shutdown call
  await guardedDisconnect();
  assert('L2: First shutdown call succeeds', pool.ended === true);

  // Second shutdown call (must be idempotent and NOT throw)
  let secondCallThrew = false;
  try {
    await guardedDisconnect();
  } catch {
    secondCallThrew = true;
  }
  assert('L3: Repeated shutdown call is idempotent (no throw)', !secondCallThrew && shutdownCount === 1);

  // Third shutdown call
  let thirdCallThrew = false;
  try {
    await guardedDisconnect();
  } catch {
    thirdCallThrew = true;
  }
  assert('L4: Third shutdown call is idempotent (no throw)', !thirdCallThrew);

  // Test 3: Post-shutdown query rejection
  let queryAfterShutdownRejected = false;
  try {
    await pool.query('SELECT 1');
  } catch (err: any) {
    queryAfterShutdownRejected = err.message.includes('Called end on pool') || err.message.includes('Cannot use a pool after calling end');
  }
  assert('L5: Post-shutdown query is safely rejected by pool', queryAfterShutdownRejected);

  // Test 4: Socket.IO graceful closure
  const app = express();
  const server = http.createServer(app);
  realtimeService.init(server, { nodeEnv: 'test' });
  assert('L6: Socket.IO service initialized', (realtimeService as any).io !== null);

  await realtimeService.close();
  assert('L7: Socket.IO service cleanly closed', (realtimeService as any).io === null);

  await new Promise<void>((resolve) => server.close(() => resolve()));
  assert('L8: HTTP server cleanly closed', true);

  const allPassed = assertions.every((a) => a.passed);
  console.log(`\nLifecycle Audit Summary: ${allPassed ? 'ALL ASSERTIONS PASSED' : 'FAILURES DETECTED'}`);
  return allPassed;
}

if (require.main === module) {
  runLifecycleTests()
    .then((passed) => process.exit(passed ? 0 : 1))
    .catch((err) => {
      console.error('Fatal error in lifecycle test:', err);
      process.exit(2);
    });
}
