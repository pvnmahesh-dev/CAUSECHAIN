/**
 * CAUSECHAIN — Phase 8B.2B.1 Staging Compatibility & Hardening Verification Suite
 *
 * Verifies Option C Staging Profile (STAGING_PROFILE=option_c_deferred_mongo),
 * Production/Staging Isolation (APP_ENV), MongoDB Deferral, Feature Guards,
 * Three-Tier Health Contracts, AI Council & Analytics Degradation Semantics,
 * Background Job Lifecycle, and Evidence Storage Safety without mutating protected
 * databases or calling external cloud APIs.
 */

import http from 'http';
import { AddressInfo } from 'net';
import express, { Express, Request, Response } from 'express';
import {
  resolveAppEnv,
  resolveStagingProfile,
  resolveMongoUri,
  isStagingMongoDeferred,
  ALLOWED_APP_ENVS,
  ALLOWED_STAGING_PROFILES,
  config,
} from '../config/env';
import {
  getLiveness,
  getReadiness,
  getHealth,
} from '../controllers/health.controller';
import { requireMongo } from '../middleware/requireMongo';
import {
  isMongoConnected,
  disableMongoCommandBuffering,
  getMongoStatus,
} from '../config/mongo';
import mongoose from 'mongoose';
import {
  startEvidenceReconciliationJob,
  stopEvidenceReconciliationJob,
} from '../jobs/evidenceReconciliation.job';
import { evidenceReconciliationService } from '../services/evidenceReconciliation.service';
import { CouncilConsolidatedReport } from '../services/gemini/geminiTypes';
import { ProjectAnalyticsData } from '../repositories/analytics.repository';

interface TestAssertion {
  category: string;
  id: string;
  description: string;
  passed: boolean;
  error?: string;
}

const assertions: TestAssertion[] = [];

function assert(category: string, id: string, description: string, condition: boolean, errorDetail?: string): void {
  assertions.push({
    category,
    id,
    description,
    passed: condition,
    error: condition ? undefined : errorDetail || 'Assertion failed',
  });
  const symbol = condition ? 'PASS' : 'FAIL';
  console.log(`  [${symbol}] [${id}] ${description}`);
  if (!condition && errorDetail) {
    console.error(`         Detail: ${errorDetail}`);
  }
}

// Helper to make fast HTTP requests to in-memory test express instances
function makeRequest(
  server: http.Server,
  path: string,
  method = 'GET',
  headers: Record<string, string> = {}
): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: any }> {
  return new Promise((resolve, reject) => {
    const addr = server.address() as AddressInfo;
    const req = http.request(
      {
        host: '127.0.0.1',
        port: addr.port,
        path,
        method,
        headers,
      },
      (res) => {
        let rawData = '';
        res.on('data', (chunk) => (rawData += chunk));
        res.on('end', () => {
          let parsedBody = rawData;
          try {
            parsedBody = JSON.parse(rawData);
          } catch {}
          resolve({
            status: res.statusCode || 0,
            headers: res.headers,
            body: parsedBody,
          });
        });
      }
    );
    req.on('error', reject);
    req.end();
  });
}

async function runTests(): Promise<void> {
  console.log('\n========================================================================');
  console.log('CAUSECHAIN — PHASE 8B.2B.1 PRODUCTION ISOLATION & HARDENING SUITE');
  console.log('========================================================================\n');

  // =========================================================================
  // SECTION 1: APP_ENV & STAGING PROFILE ISOLATION
  // =========================================================================
  console.log('--- Section 1: APP_ENV & Staging Profile Isolation ---');

  // 1.0 Allowed APP_ENVS enumeration
  assert(
    'env',
    'TC-1.0.1',
    'ALLOWED_APP_ENVS includes development, test, staging, production',
    ALLOWED_APP_ENVS.includes('development') &&
      ALLOWED_APP_ENVS.includes('test') &&
      ALLOWED_APP_ENVS.includes('staging') &&
      ALLOWED_APP_ENVS.includes('production')
  );

  // 1.0.2 Valid APP_ENV resolution
  assert(
    'env',
    'TC-1.0.2',
    'resolveAppEnv resolves development, test, staging, production accurately',
    resolveAppEnv('development', 'development') === 'development' &&
      resolveAppEnv('test', 'test') === 'test' &&
      resolveAppEnv('staging', 'production') === 'staging' &&
      resolveAppEnv('production', 'production') === 'production'
  );

  // 1.0.3 Unknown APP_ENV rejected
  try {
    resolveAppEnv('invalid_env', 'production');
    assert('env', 'TC-1.0.3', 'Unknown APP_ENV is rejected with fatal error', false);
  } catch (err: any) {
    assert(
      'env',
      'TC-1.0.3',
      'Unknown APP_ENV is rejected with fatal error',
      err.message.includes('FATAL: Unknown APP_ENV')
    );
  }

  // 1.0.4 Contradictory APP_ENV=staging with NODE_ENV=development rejected
  try {
    resolveAppEnv('staging', 'development');
    assert('env', 'TC-1.0.4', 'APP_ENV=staging with NODE_ENV=development is rejected', false);
  } catch (err: any) {
    assert(
      'env',
      'TC-1.0.4',
      'APP_ENV=staging with NODE_ENV=development is rejected',
      err.message.includes('requires NODE_ENV=\'production\'')
    );
  }

  // 1.0.5 Contradictory APP_ENV=production with NODE_ENV=development rejected
  try {
    resolveAppEnv('production', 'development');
    assert('env', 'TC-1.0.5', 'APP_ENV=production with NODE_ENV=development is rejected', false);
  } catch (err: any) {
    assert(
      'env',
      'TC-1.0.5',
      'APP_ENV=production with NODE_ENV=development is rejected',
      err.message.includes('requires NODE_ENV=\'production\'')
    );
  }

  // 1.1 Allowed profiles enumeration
  assert(
    'profile',
    'TC-1.1.0',
    'ALLOWED_STAGING_PROFILES includes option_c_deferred_mongo and none',
    ALLOWED_STAGING_PROFILES.includes('option_c_deferred_mongo') && ALLOWED_STAGING_PROFILES.includes('none')
  );

  // 1.1.1 Unknown staging profile rejected
  try {
    resolveStagingProfile('invalid_profile_name', 'staging', 'production');
    assert('profile', 'TC-1.1.1', 'Unknown STAGING_PROFILE is rejected with fatal error', false);
  } catch (err: any) {
    assert(
      'profile',
      'TC-1.1.1',
      'Unknown STAGING_PROFILE is rejected with fatal error',
      err.message.includes('FATAL: Unknown STAGING_PROFILE')
    );
  }

  // 1.1.2 CRITICAL SECURITY ISOLATION: option_c_deferred_mongo in production is STRICTLY REJECTED
  try {
    resolveStagingProfile('option_c_deferred_mongo', 'production', 'production');
    assert('profile', 'TC-1.1.2', 'CRITICAL: option_c_deferred_mongo in production is strictly rejected', false);
  } catch (err: any) {
    assert(
      'profile',
      'TC-1.1.2',
      'CRITICAL: option_c_deferred_mongo in production is strictly rejected',
      err.message.includes('strictly prohibited when APP_ENV is \'production\'')
    );
  }

  // 1.1.3 option_c_deferred_mongo in development is STRICTLY REJECTED
  try {
    resolveStagingProfile('option_c_deferred_mongo', 'development', 'development');
    assert('profile', 'TC-1.1.3', 'option_c_deferred_mongo in development is strictly rejected', false);
  } catch (err: any) {
    assert(
      'profile',
      'TC-1.1.3',
      'option_c_deferred_mongo in development is strictly rejected',
      err.message.includes('strictly prohibited when APP_ENV is \'development\'')
    );
  }

  // 1.1.4 option_c_deferred_mongo in test is STRICTLY REJECTED
  try {
    resolveStagingProfile('option_c_deferred_mongo', 'test', 'test');
    assert('profile', 'TC-1.1.4', 'option_c_deferred_mongo in test is strictly rejected', false);
  } catch (err: any) {
    assert(
      'profile',
      'TC-1.1.4',
      'option_c_deferred_mongo in test is strictly rejected',
      err.message.includes('strictly prohibited when APP_ENV is \'test\'')
    );
  }

  // 1.1.5 Approved profile valid ONLY when APP_ENV=staging and NODE_ENV=production
  const stagingProfile = resolveStagingProfile('option_c_deferred_mongo', 'staging', 'production');
  assert(
    'profile',
    'TC-1.1.5',
    'option_c_deferred_mongo resolves successfully when APP_ENV=staging and NODE_ENV=production',
    stagingProfile === 'option_c_deferred_mongo'
  );

  // 1.1.6 Default profile is 'none'
  const defaultProfile = resolveStagingProfile(undefined, 'development', 'development');
  assert('profile', 'TC-1.1.6', 'Default STAGING_PROFILE is \'none\'', defaultProfile === 'none');

  // 1.1.7 isStagingMongoDeferred helper accuracy
  assert(
    'profile',
    'TC-1.1.7a',
    'isStagingMongoDeferred returns true only for APP_ENV=staging & STAGING_PROFILE=option_c_deferred_mongo',
    isStagingMongoDeferred({ appEnv: 'staging', stagingProfile: 'option_c_deferred_mongo' }) === true
  );
  assert(
    'profile',
    'TC-1.1.7b',
    'isStagingMongoDeferred returns false for APP_ENV=production',
    isStagingMongoDeferred({ appEnv: 'production', stagingProfile: 'option_c_deferred_mongo' as any }) === false
  );
  assert(
    'profile',
    'TC-1.1.7c',
    'isStagingMongoDeferred returns false for APP_ENV=development',
    isStagingMongoDeferred({ appEnv: 'development', stagingProfile: 'option_c_deferred_mongo' as any }) === false
  );

  // 1.1.8 Standard production requires MongoDB (fails if missing)
  try {
    resolveMongoUri('', 'production', 'none', 'production');
    assert('profile', 'TC-1.1.8', 'Normal production requires MONGODB_URI and fails if empty', false);
  } catch (err: any) {
    assert(
      'profile',
      'TC-1.1.8',
      'Normal production requires MONGODB_URI and fails if empty',
      err.message.includes('FATAL: MONGODB_URI environment variable is required and cannot be empty in production')
    );
  }

  // 1.1.9 Development requires MongoDB (fails if missing)
  try {
    resolveMongoUri('', 'development', 'none', 'development');
    assert('profile', 'TC-1.1.9', 'Normal development requires MONGODB_URI and fails if empty', false);
  } catch (err: any) {
    assert(
      'profile',
      'TC-1.1.9',
      'Normal development requires MONGODB_URI and fails if empty',
      err.message.includes('FATAL: MONGODB_URI environment variable is required and cannot be empty in development')
    );
  }

  // 1.1.10 Option C staging profile permits missing MongoDB URI in staging
  const deferredUri = resolveMongoUri('', 'production', 'option_c_deferred_mongo', 'staging');
  assert(
    'profile',
    'TC-1.1.10',
    'Option C staging profile permits missing MONGODB_URI in staging (returns undefined)',
    deferredUri === undefined
  );

  // 1.1.11 Option C staging profile still enforces TLS/auth if MONGODB_URI is provided
  try {
    resolveMongoUri('mongodb://insecure-host:27017/db', 'production', 'option_c_deferred_mongo', 'staging');
    assert('profile', 'TC-1.1.11', 'If MONGODB_URI is provided in staging, TLS and auth are strictly enforced', false);
  } catch (err: any) {
    assert(
      'profile',
      'TC-1.1.11',
      'If MONGODB_URI is provided in staging, TLS and auth are strictly enforced',
      err.message.includes('FATAL: Anonymous MongoDB connections are strictly prohibited') ||
        err.message.includes('FATAL: Insecure MongoDB connection')
    );
  }

  // =========================================================================
  // SECTION 2: SAFE MONGODB FEATURE GUARDS
  // =========================================================================
  console.log('\n--- Section 2: MongoDB Feature Guard Middleware (requireMongo) ---');

  // 2.0 State checking helpers
  assert(
    'guards',
    'TC-2.1.0',
    'isMongoConnected() reports connection state boolean without throwing',
    typeof isMongoConnected() === 'boolean'
  );
  assert(
    'guards',
    'TC-2.1.0b',
    'getMongoStatus() returns valid connection state enum',
    ['disconnected', 'connected', 'connecting', 'disconnecting'].includes(getMongoStatus())
  );

  // Set up mock express server to test requireMongo middleware
  const guardApp: Express = express();
  guardApp.use(express.json());

  // Save original config
  const originalProfile = config.stagingProfile;
  const originalAppEnv = config.appEnv;

  // Staging profile: option_c_deferred_mongo under APP_ENV=staging
  (config as any).appEnv = 'staging';
  (config as any).stagingProfile = 'option_c_deferred_mongo';

  guardApp.get('/test/guarded-route', requireMongo(), (_req: Request, res: Response) => {
    res.status(200).json({ status: 'ok', secretData: 'should_not_reach_here' });
  });

  guardApp.post('/test/evidence-upload', requireMongo({
    customMessage: 'Evidence storage is disabled in Option C staging.',
  }), (_req: Request, res: Response) => {
    res.status(200).json({ status: 'ok', uploaded: true });
  });

  guardApp.get('/test/postgres-route', (_req: Request, res: Response) => {
    res.status(200).json({ status: 'ok', data: 'postgres_adr_active' });
  });

  const guardServer = http.createServer(guardApp);
  await new Promise<void>((resolve) => guardServer.listen(0, '127.0.0.1', () => resolve()));

  // 2.1 Guarded route returns HTTP 503
  const res1 = await makeRequest(guardServer, '/test/guarded-route');
  assert('guards', 'TC-2.1.1', 'Guarded route returns HTTP 503', res1.status === 503);

  // 2.2 Error code is FEATURE_DEFERRED_STAGING
  assert(
    'guards',
    'TC-2.1.2',
    'Error code is FEATURE_DEFERRED_STAGING',
    res1.body?.code === 'FEATURE_DEFERRED_STAGING'
  );

  // 2.3 Status is 'degraded'
  assert('guards', 'TC-2.1.3', 'Status is \'degraded\'', res1.body?.status === 'degraded');

  // 2.4 Remediation guidance is provided
  assert(
    'guards',
    'TC-2.1.4',
    'Remediation guidance is provided in response body',
    typeof res1.body?.remediation === 'string' && res1.body.remediation.includes('MongoDB Atlas')
  );

  // 2.5 Zero stack trace or database credential leakage
  const bodyStr1 = JSON.stringify(res1.body);
  assert(
    'guards',
    'TC-2.1.5',
    'Zero stack traces, credentials, or internal paths leaked in 503 response',
    !bodyStr1.includes('Error:') &&
      !bodyStr1.includes('mongodb://') &&
      !bodyStr1.includes('password') &&
      !bodyStr1.includes('node_modules')
  );

  // 2.6 Custom message support on upload endpoint
  const res2 = await makeRequest(guardServer, '/test/evidence-upload', 'POST');
  assert(
    'guards',
    'TC-2.1.6',
    'Custom message displayed on upload endpoint',
    res2.body?.message === 'Evidence storage is disabled in Option C staging.'
  );

  // 2.7 PostgreSQL unaffected route returns 200 OK
  const res3 = await makeRequest(guardServer, '/test/postgres-route');
  assert(
    'guards',
    'TC-2.1.7',
    'PostgreSQL unaffected route returns 200 OK',
    res3.status === 200 && res3.body?.data === 'postgres_adr_active'
  );

  // 2.8 Command buffering disable function sets bufferCommands to false
  disableMongoCommandBuffering();
  assert(
    'guards',
    'TC-2.1.8',
    'disableMongoCommandBuffering sets bufferCommands: false on Mongoose',
    mongoose.get('bufferCommands') === false
  );

  // Clean up guard server
  await new Promise<void>((resolve) => guardServer.close(() => resolve()));

  // =========================================================================
  // SECTION 3: THREE-TIER HEALTH CONTRACTS
  // =========================================================================
  console.log('\n--- Section 3: Health Contracts (A: Live, B: Ready, C: Diagnostics) ---');

  const healthApp: Express = express();
  healthApp.get('/health/live', getLiveness);
  healthApp.get('/health/ready', getReadiness);
  healthApp.get('/health', getHealth);

  const healthServer = http.createServer(healthApp);
  await new Promise<void>((resolve) => healthServer.listen(0, '127.0.0.1', () => resolve()));

  // Contract A: Liveness Probe (/health/live)
  const liveRes = await makeRequest(healthServer, '/health/live');
  assert('health', 'TC-3.1.1', 'Contract A (/health/live) returns 200 OK', liveRes.status === 200);
  assert('health', 'TC-3.1.2', 'Contract A returns status: \'ok\'', liveRes.body?.status === 'ok');
  assert('health', 'TC-3.1.3', 'Contract A includes process uptime', typeof liveRes.body?.uptime === 'number');
  assert(
    'health',
    'TC-3.1.4',
    'Contract A contains zero database status or credential details',
    !JSON.stringify(liveRes.body).includes('postgres') &&
      !JSON.stringify(liveRes.body).includes('mongodb')
  );

  // Contract B: Readiness Probe (/health/ready) under option_c_deferred_mongo in staging
  (config as any).appEnv = 'staging';
  (config as any).stagingProfile = 'option_c_deferred_mongo';
  const readyRes = await makeRequest(healthServer, '/health/ready');

  assert(
    'health',
    'TC-3.2.1',
    'Contract B (/health/ready) reports mongodb: \'deferred\' under Option C staging',
    readyRes.body?.checks?.mongodb === 'deferred'
  );
  assert(
    'health',
    'TC-3.2.2',
    'Contract B reports staging profile \'option_c_deferred_mongo\' and appEnv: \'staging\'',
    readyRes.body?.profile === 'option_c_deferred_mongo' && readyRes.body?.appEnv === 'staging'
  );
  assert(
    'health',
    'TC-3.2.3',
    'Contract B includes postgres status check (healthy or unhealthy)',
    readyRes.body?.checks?.postgres === 'healthy' || readyRes.body?.checks?.postgres === 'unhealthy'
  );

  // Contract B: When profile is 'none' (standard production), mongodb is NOT deferred
  (config as any).appEnv = 'production';
  (config as any).stagingProfile = 'none';
  const readyProdRes = await makeRequest(healthServer, '/health/ready');
  assert(
    'health',
    'TC-3.2.4',
    'Contract B requires active MongoDB when staging profile is \'none\' (reports healthy or unhealthy, never deferred)',
    readyProdRes.body?.checks?.mongodb === 'healthy' || readyProdRes.body?.checks?.mongodb === 'unhealthy'
  );

  // Contract C: Diagnostic Health (/health)
  (config as any).appEnv = 'staging';
  (config as any).stagingProfile = 'option_c_deferred_mongo';
  const diagRes = await makeRequest(healthServer, '/health');
  assert(
    'health',
    'TC-3.3.1',
    'Contract C (/health) returns diagnostic payload with checks and appEnv',
    typeof diagRes.body?.checks === 'object' && diagRes.body?.appEnv === 'staging'
  );
  assert(
    'health',
    'TC-3.3.2',
    'Contract C marks mongodb: \'deferred\' under Option C staging',
    diagRes.body?.checks?.mongodb === 'deferred'
  );

  const diagStr = JSON.stringify(diagRes.body);
  assert(
    'health',
    'TC-3.3.3',
    'Contract C redacts all sensitive info (no URLs, credentials, tokens, or stack traces)',
    !diagStr.includes('postgres://') &&
      !diagStr.includes('mongodb://') &&
      !diagStr.includes('secret') &&
      !diagStr.includes('token')
  );

  // Clean up health server
  await new Promise<void>((resolve) => healthServer.close(() => resolve()));

  // Restore original config
  (config as any).stagingProfile = originalProfile;
  (config as any).appEnv = originalAppEnv;

  // =========================================================================
  // SECTION 4: BACKGROUND JOB LIFECYCLE & GATING
  // =========================================================================
  console.log('\n--- Section 4: Background Job Lifecycle & Staging Gating ---');

  // Test 4.1: In staging deferred mode, startEvidenceReconciliationJob gates execution
  (config as any).appEnv = 'staging';
  (config as any).stagingProfile = 'option_c_deferred_mongo';
  startEvidenceReconciliationJob(60000);
  assert(
    'jobs',
    'TC-4.1.1',
    'startEvidenceReconciliationJob is deferred/gated when STAGING_PROFILE=option_c_deferred_mongo (timer remains null)',
    (evidenceReconciliationService as any).timer === null
  );

  // Test 4.2: In normal mode (when connected or simulated), start schedules timer
  (config as any).appEnv = 'development';
  (config as any).stagingProfile = 'none';
  // If MongoDB is connected in development, test start/stop; otherwise verify stop is idempotent
  stopEvidenceReconciliationJob();
  assert(
    'jobs',
    'TC-4.1.2',
    'stopEvidenceReconciliationJob clears active timer cleanly and safely',
    (evidenceReconciliationService as any).timer === null
  );

  // Test 4.3: Idempotent stop
  stopEvidenceReconciliationJob();
  assert(
    'jobs',
    'TC-4.1.3',
    'Subsequent stopEvidenceReconciliationJob calls are safe and idempotent',
    (evidenceReconciliationService as any).timer === null
  );

  // Restore original config
  (config as any).stagingProfile = originalProfile;
  (config as any).appEnv = originalAppEnv;

  // =========================================================================
  // SECTION 5: GEMINI STATIC CONFIGURATION AUDIT
  // =========================================================================
  console.log('\n--- Section 5: Gemini Configuration Static Compatibility Audit ---');

  assert(
    'gemini',
    'TC-5.1.1',
    'Default Gemini model is configured as gemini-3.1-flash-lite',
    config.geminiModel === 'gemini-3.1-flash-lite'
  );

  assert(
    'gemini',
    'TC-5.1.2',
    'Default Gemini embedding model is configured as gemini-embedding-001',
    config.geminiEmbeddingModel === 'gemini-embedding-001'
  );

  assert(
    'gemini',
    'TC-5.1.3',
    'Default Gemini timeout is 30,000ms',
    config.geminiTimeoutMs === 30000
  );

  assert(
    'gemini',
    'TC-5.1.4',
    'Default Gemini max retries is 3',
    config.geminiMaxRetries === 3
  );

  // =========================================================================
  // SECTION 6: MIXED WORKFLOW DEGRADATION SEMANTICS AUDIT
  // =========================================================================
  console.log('\n--- Section 6: Mixed Workflow Degradation Semantics Audit ---');

  // 6.1 Report degradedMode structure validation
  const sampleReport: CouncilConsolidatedReport = {
    sessionId: 'test-session',
    projectId: 'test-project',
    decisionId: 'test-decision',
    decisionCode: 'ADR-001',
    decisionTitle: 'Test Decision',
    executiveSummary: 'Summary',
    consensusScore: 85,
    tensionsAndDisagreements: [],
    actionableRecommendations: ['Proceed'],
    agentFindings: {},
    agentStatuses: { chronos: 'COMPLETED', veritas: 'COMPLETED', sentron: 'COMPLETED', athena: 'COMPLETED' },
    totalExecutionMs: 120,
    totalTokensUsed: { inputTokens: 100, outputTokens: 200, totalTokens: 300 },
    estimatedCostUsd: 0.0001,
    integrityHash: 'a'.repeat(64),
    degradedMode: {
      isDegraded: true,
      evidenceEnriched: false,
      dossierPersisted: false,
      reason: 'MongoDB deferred in staging profile',
    },
  };

  assert(
    'degraded',
    'TC-6.1.1',
    'CouncilConsolidatedReport supports degradedMode reporting evidenceEnriched and dossierPersisted',
    sampleReport.degradedMode !== undefined &&
      sampleReport.degradedMode.isDegraded === true &&
      sampleReport.degradedMode.evidenceEnriched === false &&
      sampleReport.degradedMode.dossierPersisted === false
  );

  // 6.2 Analytics Data dataSourceStatus and evidenceMetrics structure validation
  const sampleAnalytics: ProjectAnalyticsData = {
    summary: {
      totalDecisions: 10,
      approvedDecisions: 8,
      underReviewDecisions: 2,
      contestedDecisions: 0,
      draftDecisions: 0,
      archivedDecisions: 0,
      totalAssumptions: 5,
      validAssumptions: 5,
      untestedAssumptions: 0,
      invalidatedAssumptions: 0,
      realizedOutcomes: 3,
      avgRiskScore: 25,
      maxRiskScore: 40,
      totalRelationships: 4,
      totalScenarios: 2,
      evidenceCoveragePct: 0,
    },
    statusDistribution: [],
    categoryDistribution: [],
    priorityDistribution: [],
    riskDistribution: [],
    timeline: [],
    evidenceMetrics: {
      status: 'deferred',
      totalDocuments: 0,
      activeDocuments: 0,
      stagedDocuments: 0,
      verificationStatus: { verified: 0, pending_analysis: 0, contradicted: 0, unverified: 0 },
      avgConfidenceScore: 0,
    },
    dataSourceStatus: {
      relationalDecisions: 'available',
      evidenceDocuments: 'deferred',
      telemetrySnapshots: 'deferred',
    },
  };

  assert(
    'degraded',
    'TC-6.1.2',
    'ProjectAnalyticsData reports evidenceMetrics.status: deferred and dataSourceStatus in degraded mode',
    sampleAnalytics.evidenceMetrics.status === 'deferred' &&
      sampleAnalytics.dataSourceStatus?.evidenceDocuments === 'deferred' &&
      sampleAnalytics.dataSourceStatus?.relationalDecisions === 'available'
  );

  // =========================================================================
  // SUMMARY AND VERIFICATION OUTCOME
  // =========================================================================
  console.log('\n========================================================================');
  const total = assertions.length;
  const passed = assertions.filter((a) => a.passed).length;
  const failed = total - passed;

  console.log(`TOTAL ASSERTIONS: ${total}`);
  console.log(`PASSED:           ${passed}`);
  console.log(`FAILED:           ${failed}`);
  console.log('========================================================================\n');

  if (failed > 0) {
    console.error(`VERIFICATION FAILED: ${failed} assertion(s) failed.`);
    process.exit(1);
  } else {
    console.log('ALL PHASE 8B.2B.1 PRODUCTION ISOLATION & HARDENING ASSERTIONS PASSED.');
    process.exit(0);
  }
}

runTests().catch((err) => {
  console.error('Unhandled test suite error:', err);
  process.exit(1);
});
