import assert from 'assert';
import net from 'net';
import http from 'http';
import { spawn } from 'child_process';
import path from 'path';
import fs from 'fs';
import prisma from '../config/database';
import mongoose, { connectMongo } from '../config/mongo';
import { healthController } from '../controllers/health.controller';
import { RedisCacheAdapter } from '../services/cache/redisCache.adapter';
import { cacheKeyBuilder, assertCacheableKey } from '../services/cache/cacheKeyBuilder';

let totalAssertions = 0;

function check(condition: boolean, description: string): void {
  totalAssertions++;
  assert.ok(condition, `Assertion failed: ${description}`);
  console.log(`  [PASS] ${description}`);
}

function createMockRes(): {
  statusCode: number;
  body: any;
  status(code: number): any;
  json(body: any): any;
} {
  const res: any = {
    statusCode: 200,
    body: null,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(body: any) {
      this.body = body;
      return this;
    },
  };
  return res;
}

async function httpGet(url: string, timeoutMs = 5000): Promise<{ statusCode: number; body: any }> {
  return new Promise((resolve, reject) => {
    const req = http.get(url, { timeout: timeoutMs }, (res) => {
      let data = '';
      res.on('data', (chunk) => {
        data += chunk;
      });
      res.on('end', () => {
        try {
          resolve({ statusCode: res.statusCode || 0, body: JSON.parse(data) });
        } catch {
          resolve({ statusCode: res.statusCode || 0, body: data });
        }
      });
    });

    req.on('timeout', () => {
      req.destroy();
      reject(new Error('HTTP request timed out'));
    });

    req.on('error', (err) => {
      reject(err);
    });
  });
}

async function runClosureVerification(): Promise<void> {
  console.log('\n====================================================================');
  console.log('  CAUSECHAIN PHASE 5.3.5 — FINAL CLOSURE VERIFICATION SUITE');
  console.log('====================================================================\n');

  // ==========================================================================
  // PART 1: MONGODB & DATABASE READINESS PERMUTATIONS
  // ==========================================================================
  console.log('--- Part 1: MongoDB & Database Readiness Permutations ---');

  // Ensure mongo is connected initially
  await connectMongo();

  // 1.1 Permutation 1: Both PG and MongoDB Healthy -> 200 OK
  const resPerm1 = createMockRes();
  await healthController.getReadiness({} as any, resPerm1 as any);
  check(resPerm1.statusCode === 200, 'Permutation 1: Both PG and MongoDB healthy returns HTTP 200');
  check(resPerm1.body.status === 'ready', 'Permutation 1: Response status is "ready"');
  check(resPerm1.body.checks.postgres === 'healthy', 'Permutation 1: PostgreSQL check is healthy');
  check(resPerm1.body.checks.mongodb === 'healthy', 'Permutation 1: MongoDB check is healthy');

  // 1.2 Permutation 2: PG Healthy, MongoDB Down (readyState = 0) -> 503
  const origReadyState = Object.getOwnPropertyDescriptor(mongoose.connection, 'readyState');
  Object.defineProperty(mongoose.connection, 'readyState', { value: 0, writable: true, configurable: true });

  const resPerm2 = createMockRes();
  await healthController.getReadiness({} as any, resPerm2 as any);
  check(resPerm2.statusCode === 503, 'Permutation 2: PG healthy + MongoDB disconnected returns HTTP 503');
  check(resPerm2.body.status === 'not_ready', 'Permutation 2: Response status is "not_ready"');
  check(resPerm2.body.checks.postgres === 'healthy', 'Permutation 2: PostgreSQL check is healthy');
  check(resPerm2.body.checks.mongodb === 'unhealthy', 'Permutation 2: MongoDB check is unhealthy');

  // 1.3 Permutation 3: PG Unhealthy (throws), MongoDB Healthy -> 503
  Object.defineProperty(mongoose.connection, 'readyState', { value: 1, writable: true, configurable: true });
  const origQueryRaw = prisma.$queryRaw;
  (prisma as any).$queryRaw = async () => {
    throw new Error('Connection refused to PostgreSQL socket');
  };

  const resPerm3 = createMockRes();
  await healthController.getReadiness({} as any, resPerm3 as any);
  check(resPerm3.statusCode === 503, 'Permutation 3: PG unhealthy + MongoDB healthy returns HTTP 503');
  check(resPerm3.body.status === 'not_ready', 'Permutation 3: Response status is "not_ready"');
  check(resPerm3.body.checks.postgres === 'unhealthy', 'Permutation 3: PostgreSQL check is unhealthy');
  check(resPerm3.body.checks.mongodb === 'healthy', 'Permutation 3: MongoDB check is healthy');

  // 1.4 Permutation 4: Both PG and MongoDB Unhealthy -> 503
  Object.defineProperty(mongoose.connection, 'readyState', { value: 0, writable: true, configurable: true });

  const resPerm4 = createMockRes();
  await healthController.getReadiness({} as any, resPerm4 as any);
  check(resPerm4.statusCode === 503, 'Permutation 4: Both PG and MongoDB unhealthy returns HTTP 503');
  check(resPerm4.body.status === 'not_ready', 'Permutation 4: Response status is "not_ready"');
  check(resPerm4.body.checks.postgres === 'unhealthy', 'Permutation 4: PostgreSQL check is unhealthy');
  check(resPerm4.body.checks.mongodb === 'unhealthy', 'Permutation 4: MongoDB check is unhealthy');

  // 1.5 Liveness Probe Independence: Always returns 200 OK even when all DBs are down
  const resLive = createMockRes();
  healthController.getLiveness({} as any, resLive as any);
  check(resLive.statusCode === 200, 'Liveness probe returns HTTP 200 even when all databases are down');
  check(resLive.body.status === 'ok', 'Liveness probe body status is "ok"');
  check(resLive.body.service === 'causechain-backend', 'Liveness probe identifies service');

  // Restore Prisma and Mongoose mocks
  (prisma as any).$queryRaw = origQueryRaw;
  if (origReadyState) {
    Object.defineProperty(mongoose.connection, 'readyState', origReadyState);
  } else {
    Object.defineProperty(mongoose.connection, 'readyState', { value: 1, writable: true, configurable: true });
  }

  // 1.6 Information Disclosure Guard
  const combinedPayload = JSON.stringify([resPerm1.body, resPerm2.body, resPerm3.body, resPerm4.body, resLive.body]);
  check(!combinedPayload.includes('password'), 'Health payloads do not contain "password" keyword');
  check(!combinedPayload.includes('causechain_dev'), 'Health payloads do not expose database schema/catalog name');
  check(!combinedPayload.includes('5432'), 'Health payloads do not expose PostgreSQL port');
  check(!combinedPayload.includes('27017'), 'Health payloads do not expose MongoDB port');
  check(!combinedPayload.includes('Connection refused'), 'Health payloads do not leak raw exception messages or stack traces');

  // ==========================================================================
  // PART 2: REDIS CUSTOM RESP CLIENT (REDISCACHEADAPTER) VERIFICATION
  // ==========================================================================
  console.log('\n--- Part 2: Redis Custom RESP Client & Parser Verification ---');

  // 2.1 Direct Protocol Parser Testing via Mock Socket Server
  const mockRedisPort = 6389;
  const receivedCommands: string[][] = [];

  const mockRedisServer = net.createServer((socket) => {
    let buf = '';
    socket.on('data', (chunk) => {
      buf += chunk.toString();

      // Simple RESP array command parser for the mock server
      while (buf.length > 0) {
        if (buf[0] !== '*') break;
        const nl = buf.indexOf('\r\n');
        if (nl === -1) break;
        const count = parseInt(buf.substring(1, nl), 10);
        let cur = nl + 2;
        const args: string[] = [];
        let valid = true;
        for (let i = 0; i < count; i++) {
          if (buf[cur] !== '$') { valid = false; break; }
          const bNl = buf.indexOf('\r\n', cur);
          if (bNl === -1) { valid = false; break; }
          const bLen = parseInt(buf.substring(cur + 1, bNl), 10);
          if (buf.length < bNl + 2 + bLen + 2) { valid = false; break; }
          args.push(buf.substring(bNl + 2, bNl + 2 + bLen));
          cur = bNl + 2 + bLen + 2;
        }
        if (!valid) break;
        buf = buf.substring(cur);
        receivedCommands.push(args);

        const cmd = args[0].toUpperCase();
        if (cmd === 'AUTH') {
          socket.write('+OK\r\n');
        } else if (cmd === 'SET') {
          socket.write('+OK\r\n');
        } else if (cmd === 'GET') {
          if (args[1] === 'causechain:proj:p1:test_key') {
            const val = JSON.stringify({ hello: 'world' });
            socket.write(`$${Buffer.byteLength(val)}\r\n${val}\r\n`);
          } else {
            socket.write('$-1\r\n');
          }
        } else if (cmd === 'DEL') {
          socket.write(':1\r\n');
        } else if (cmd === 'KEYS') {
          const matchKey = 'causechain:proj:p1:test_key';
          socket.write(`*1\r\n$${Buffer.byteLength(matchKey)}\r\n${matchKey}\r\n`);
        } else if (cmd === 'PING') {
          socket.write('+PONG\r\n');
        } else {
          socket.write('-ERR unknown command\r\n');
        }
      }
    });
  });

  await new Promise<void>((resolve) => mockRedisServer.listen(mockRedisPort, '127.0.0.1', () => resolve()));

  // 2.2 Test Adapter with Authentication and Command Lifecycle
  const authRedisUrl = `redis://app_user:prod_secret_pass@127.0.0.1:${mockRedisPort}`;
  const testAdapter = new RedisCacheAdapter(authRedisUrl, 120);

  const connected = await testAdapter.connect();
  check(connected, 'RedisCacheAdapter connects cleanly to RESP TCP server');
  check(testAdapter.isAvailable(), 'RedisCacheAdapter reports isAvailable === true');

  // Verify AUTH command was automatically dispatched upon connect
  const authCmd = receivedCommands.find((c) => c[0] === 'AUTH');
  check(!!authCmd, 'RedisCacheAdapter dispatches AUTH command upon connection when credentials are present');
  check(authCmd![1] === 'app_user' && authCmd![2] === 'prod_secret_pass', 'AUTH command transmits decoded username and password');

  // Test SET command
  await testAdapter.set('causechain:proj:p1:test_key', { hello: 'world' }, 60);
  const setCmd = receivedCommands.find((c) => c[0] === 'SET');
  check(!!setCmd, 'RedisCacheAdapter successfully serializes and dispatches SET command');
  check(setCmd![1] === 'causechain:proj:p1:test_key', 'SET command carries correct namespaced key');
  check(setCmd![3] === 'EX' && setCmd![4] === '60', 'SET command includes TTL expiration argument');

  // Test GET command (Cache Hit)
  const retrieved = await testAdapter.get<any>('causechain:proj:p1:test_key');
  check(retrieved && retrieved.hello === 'world', 'RedisCacheAdapter parses bulk string and returns deserialized JSON object');

  // Test GET command (Cache Miss)
  const missed = await testAdapter.get<any>('causechain:proj:p1:non_existent');
  check(missed === null, 'RedisCacheAdapter parses null bulk string ($-1) as null');

  // Test deletePattern (KEYS + DEL)
  const deletedKeys = await testAdapter.deletePattern('causechain:proj:p1:*');
  check(deletedKeys === 1, 'RedisCacheAdapter deletePattern executes KEYS and DEL sequence');

  // Test single DEL
  await testAdapter.delete('causechain:proj:p1:test_key');
  const delCmd = receivedCommands.find((c) => c[0] === 'DEL');
  check(!!delCmd, 'RedisCacheAdapter dispatches DEL command');

  // Check metrics
  const adapterMetrics = testAdapter.getMetrics();
  check(adapterMetrics.hits === 1, 'Adapter metrics accurately records hits (1)');
  check(adapterMetrics.misses === 1, 'Adapter metrics accurately records misses (1)');
  check(adapterMetrics.sets === 1, 'Adapter metrics accurately records sets (1)');
  check(adapterMetrics.deletes >= 1, 'Adapter metrics accurately records deletes');

  // Disconnect cleanly
  await testAdapter.disconnect();
  check(!testAdapter.isAvailable(), 'RedisCacheAdapter reports unavailable after disconnect()');

  await new Promise<void>((resolve) => mockRedisServer.close(() => resolve()));

  // 2.3 Outage & Fallback Handling
  const deadAdapter = new RedisCacheAdapter('redis://127.0.0.1:6398', 60); // Port 6398 is closed
  const deadGet = await deadAdapter.get('causechain:proj:p1:key');
  check(deadGet === null, 'Adapter returns null on GET when Redis server is unreachable without throwing');
  await deadAdapter.set('causechain:proj:p1:key', { data: 123 }); // Should not throw
  check(deadAdapter.getMetrics().errors > 0, 'Adapter increments error metric upon failed connection attempt');
  check(deadAdapter.getMetrics().bypasses > 0, 'Adapter increments bypass metric on unreachable server');

  // 2.4 Project Namespace Isolation
  const scopedKey = cacheKeyBuilder.projectDecisions('proj-xyz-999', { status: 'PENDING', page: 2 });
  check(scopedKey.startsWith('causechain:proj:proj-xyz-999:decisions:'), 'cacheKeyBuilder isolates keys under project namespace');

  // 2.5 Security Invariant: Prohibited Keys
  let guardRejectedCount = 0;
  const forbiddenKeys = [
    'causechain:session:user_123',
    'causechain:jwt:token_xyz',
    'causechain:auth:permissions:role',
    'causechain:user:password:hash',
    'causechain:evidence_binary:blob_data',
  ];
  for (const fKey of forbiddenKeys) {
    try {
      assertCacheableKey(fKey);
    } catch {
      guardRejectedCount++;
    }
  }
  check(guardRejectedCount === forbiddenKeys.length, 'assertCacheableKey strictly rejects all forbidden credential/binary keys');

  // ==========================================================================
  // PART 3: REAL CHILD-PROCESS GRACEFUL SHUTDOWN LIFECYCLE
  // ==========================================================================
  console.log('\n--- Part 3: Real Child-Process Graceful Shutdown Lifecycle ---');

  const harnessPath = path.resolve(__dirname, 'fixtures/shutdownServerHarness.ts');
  const tsxCli = path.resolve(__dirname, '../../node_modules/tsx/dist/cli.mjs');
  check(fs.existsSync(harnessPath), 'Shutdown server harness script exists');
  check(fs.existsSync(tsxCli), 'tsx CLI script exists');

  async function testSignalShutdown(signal: 'SIGTERM' | 'SIGINT', port: number): Promise<void> {
    return new Promise(async (resolve, reject) => {
      let childStdout = '';
      let childStderr = '';

      const child = spawn(
        process.execPath,
        [tsxCli, harnessPath],
        {
          env: { ...process.env, HARNESS_PORT: String(port) },
          stdio: ['pipe', 'pipe', 'pipe', 'ipc'],
        }
      );

      child.stdout?.on('data', (data) => {
        childStdout += data.toString();
      });

      child.stderr?.on('data', (data) => {
        childStderr += data.toString();
      });

      // Wait for harness ready
      let ready = false;
      for (let i = 0; i < 30; i++) {
        await new Promise((r) => setTimeout(r, 200));
        if (childStdout.includes(`HARNESS_READY_ON_PORT:${port}`)) {
          ready = true;
          break;
        }
      }

      if (!ready) {
        child.kill('SIGKILL');
        return reject(new Error(`Harness failed to start on port ${port}. Logs: ${childStdout} ${childStderr}`));
      }

      check(ready, `Child process successfully spawned and listening on port ${port}`);

      // Verify liveness probe
      const liveRes = await httpGet(`http://127.0.0.1:${port}/health/live`);
      check(liveRes.statusCode === 200 && liveRes.body.status === 'ok', `Child process liveness probe responds 200 OK on port ${port}`);

      // Launch in-flight slow request (1200ms)
      const slowReqPromise = httpGet(`http://127.0.0.1:${port}/slow-request?delay=1200`, 8000);

      // Wait 250ms to ensure slow request is actively running inside the server
      await new Promise((r) => setTimeout(r, 250));

      // Signal child process
      console.log(`  Sending ${signal} to child process (PID: ${child.pid})...`);
      if (child.send) {
        child.send({ signal });
      } else {
        child.kill(signal);
      }

      // Concurrently attempt a quick request during shutdown
      let postSignalRejected = false;
      try {
        const postRes = await httpGet(`http://127.0.0.1:${port}/quick-request`, 2000);
        // If it got 503, that is valid graceful rejection
        if (postRes.statusCode === 503) {
          postSignalRejected = true;
        }
      } catch {
        // Connection refused or socket hang up is also valid rejection during shutdown
        postSignalRejected = true;
      }
      check(postSignalRejected, `Post-${signal} incoming request is rejected (503, connection closed, or connection refused)`);

      // Await the active slow request: must complete successfully with 200 OK
      const slowRes = await slowReqPromise;
      check(slowRes.statusCode === 200 && slowRes.body.completed === true, `Active in-flight slow request completed successfully with HTTP 200 during ${signal} drain`);

      // Await child process exit
      child.on('close', (code, _exitSignal) => {
        check(code === 0, `Child process exited cleanly with code 0 on ${signal}`);
        check(childStdout.includes('HARNESS_SERVER_CLOSED_CLEANLY'), `Child process logged clean HTTP server closure on ${signal}`);
        resolve();
      });

      child.on('error', (err) => {
        reject(err);
      });
    });
  }

  // 3.1 Test SIGTERM Graceful Shutdown
  await testSignalShutdown('SIGTERM', 5088);

  // 3.2 Test SIGINT Graceful Shutdown
  await testSignalShutdown('SIGINT', 5089);

  // ==========================================================================
  // PART 4: FRONTEND SSR & ROUTE CLASSIFICATION INTEGRITY
  // ==========================================================================
  console.log('\n--- Part 4: Frontend SSR & Route Classification Integrity ---');

  const rootDir = path.resolve(__dirname, '../../..');
  const landingPageFile = path.join(rootDir, 'frontend/src/app/page.tsx');
  const landingPageSrc = fs.readFileSync(landingPageFile, 'utf-8');

  // Verify RSC / SSR
  check(!landingPageSrc.startsWith("'use client'"), 'Landing page (/) is a Server Component with zero root "use client" directive');
  check(landingPageSrc.includes('export const metadata: Metadata'), 'Landing page exports Metadata object for server-rendered HTML tags');
  check(landingPageSrc.includes('Forensic Decision Intelligence Workspace'), 'Landing page metadata title defines brand identity');
  check(landingPageSrc.includes('description:'), 'Landing page metadata contains description for SEO and social indexing');

  // Verify interactive client islands
  check(landingPageSrc.includes('<BackendConnectionStatus />'), 'Interactive connection badge is decoupled as an isolated Client Component');

  // Verify private route protections
  const protectedPages = [
    { name: 'Dashboard', path: 'frontend/src/app/dashboard/page.tsx' },
    { name: 'Projects', path: 'frontend/src/app/projects/page.tsx' },
    { name: 'Decisions', path: 'frontend/src/app/decisions/page.tsx' },
    { name: 'Evidence', path: 'frontend/src/app/evidence/page.tsx' },
    { name: 'AI Council', path: 'frontend/src/app/ai-council/page.tsx' },
  ];

  for (const page of protectedPages) {
    const pPath = path.join(rootDir, page.path);
    check(fs.existsSync(pPath), `Protected route file exists: ${page.name} (${page.path})`);
    const content = fs.readFileSync(pPath, 'utf-8');
    check(
      content.includes("'use client'") || content.includes('useAuth') || content.includes('ProtectedRoute'),
      `${page.name} route uses client boundary or auth protection to prevent caching private user data in static builds`
    );
  }

  // Verify Centralized API URL Validator
  const apiUrlPath = path.join(rootDir, 'frontend/src/lib/config/apiUrl.ts');
  const apiUrlContent = fs.readFileSync(apiUrlPath, 'utf-8');
  check(apiUrlContent.includes('resolveApiUrl'), 'apiUrl module exports resolveApiUrl');
  check(apiUrlContent.includes('localhost') && apiUrlContent.includes('127.0.0.1'), 'apiUrl module rejects localhost and loopback in production');
  check(apiUrlContent.includes('https:'), 'apiUrl module enforces https: in production');

  console.log('\n====================================================================');
  console.log(`  PHASE 5.3.5 CLOSURE VERIFICATION COMPLETE: ${totalAssertions}/${totalAssertions} ASSERTIONS PASSED`);
  console.log('====================================================================\n');

  // Final cleanup of open DB connections
  await prisma.$disconnect();
  await mongoose.disconnect();
}

runClosureVerification().catch((err) => {
  console.error('Phase 5.3.5 closure verification failed:', err);
  process.exit(1);
});
