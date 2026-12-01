/**
 * CAUSECHAIN — Phase 8B.2C.1B Prisma Dual-Connection Verification Suite
 *
 * Verifies:
 * 1. Runtime URL resolution (DATABASE_URL pooled connection with strict TLS).
 * 2. Direct migration URL resolution (DIRECT_URL direct compute connection).
 * 3. Reconciled MIGRATION_DATABASE_URL backward compatibility and priority.
 * 4. Missing and malformed URL handling for both paths without credential leakage.
 * 5. Production TLS enforcement (sslmode=verify-full / verify-ca, bypass rejection).
 * 6. Superuser role restrictions and least-privilege enforcement.
 * 7. Prisma schema datasource contract (url and directUrl declarations).
 * 8. Error handler secret sanitization on Prisma initialization failures.
 *
 * RESTRICTION: Zero database connections or network calls permitted.
 */

import fs from 'fs';
import path from 'path';
import { Request, Response } from 'express';
import {
  resolveDatabaseUrl,
  resolveDirectDatabaseUrl,
  resolveMigrationDatabaseUrl,
} from '../config/env';
import { errorHandler } from '../middleware/errorHandler';
import { Prisma } from '../lib/prisma';

interface TestAssertion {
  category: string;
  id: string;
  description: string;
  passed: boolean;
  error?: string;
}

const assertions: TestAssertion[] = [];

function assert(
  category: string,
  id: string,
  description: string,
  condition: boolean,
  errorDetail?: string
): void {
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

async function runDualConnectionSuite(): Promise<boolean> {
  console.log('\n========================================================================');
  console.log('   CAUSECHAIN — PHASE 8B.2C.1B PRISMA DUAL-CONNECTION AUDIT SUITE       ');
  console.log('========================================================================\n');

  // =========================================================================
  // SECTION 1: RUNTIME DATABASE_URL RESOLUTION & SECURITY
  // =========================================================================
  console.log('--- Section 1: Runtime DATABASE_URL Resolution & TLS Invariants ---');

  // 1.1 Valid pooled runtime URL accepted
  const validPooledUrl =
    'postgresql://causechain_app:StrongAppPass123!@ep-demo-pooler.us-east-2.aws.neon.tech/causechain_staging?sslmode=verify-full&pgbouncer=true&connection_limit=5';
  const resolvedPooled = resolveDatabaseUrl(validPooledUrl, 'production');
  assert(
    'runtime_url',
    'TC-1.1',
    'Valid pooled runtime URL with sslmode=verify-full and pgbouncer=true accepted',
    resolvedPooled === validPooledUrl
  );

  // 1.2 sslmode=verify-ca accepted for runtime
  const validCaUrl =
    'postgresql://causechain_app:StrongAppPass123!@ep-demo-pooler.us-east-2.aws.neon.tech/causechain_staging?sslmode=verify-ca&pgbouncer=true';
  const resolvedCa = resolveDatabaseUrl(validCaUrl, 'production');
  assert(
    'runtime_url',
    'TC-1.2',
    'Runtime URL with sslmode=verify-ca accepted in production',
    resolvedCa === validCaUrl
  );

  // 1.3 Missing DATABASE_URL rejected in production
  let threwMissingRuntime = false;
  try {
    resolveDatabaseUrl('', 'production');
  } catch (err: any) {
    threwMissingRuntime = err.message.includes('DATABASE_URL environment variable is required');
  }
  assert(
    'runtime_url',
    'TC-1.3',
    'Empty or missing DATABASE_URL strictly rejected in production',
    threwMissingRuntime
  );

  // 1.4 Malformed DATABASE_URL rejected without leaking input URL
  let threwMalformedRuntime = false;
  let leakedSecretInRuntimeError = false;
  const rawMalformedWithSecret = 'postgresql://causechain_app:SUPER_SECRET_PASSWORD@broken-host:999999/db';
  try {
    resolveDatabaseUrl(rawMalformedWithSecret, 'production');
  } catch (err: any) {
    threwMalformedRuntime = err.message.includes('Malformed DATABASE_URL format');
    leakedSecretInRuntimeError = err.message.includes('SUPER_SECRET_PASSWORD');
  }
  assert(
    'runtime_url',
    'TC-1.4',
    'Malformed DATABASE_URL rejected without leaking credentials in error message',
    threwMalformedRuntime && !leakedSecretInRuntimeError
  );

  // 1.5 Non-PostgreSQL protocol rejected
  let threwInvalidProtocol = false;
  try {
    resolveDatabaseUrl('mysql://causechain_app:Pass123@db.prod.internal:3306/db?sslmode=verify-full', 'production');
  } catch (err: any) {
    threwInvalidProtocol = err.message.includes("Invalid database protocol 'mysql:'");
  }
  assert(
    'runtime_url',
    'TC-1.5',
    'Non-PostgreSQL protocol strictly rejected for runtime DATABASE_URL',
    threwInvalidProtocol
  );

  // 1.6 Missing sslmode rejected in production
  let threwNoTls = false;
  try {
    resolveDatabaseUrl('postgresql://causechain_app:Pass123@db.prod.internal:5432/db', 'production');
  } catch (err: any) {
    threwNoTls = err.message.includes('sslmode=verify-full') || err.message.includes('strict certificate verification');
  }
  assert(
    'runtime_url',
    'TC-1.6',
    'Missing sslmode in production DATABASE_URL rejected',
    threwNoTls
  );

  // 1.7 sslmode=require rejected by default without break-glass flag
  const prevWeak = process.env.ALLOW_WEAK_SSLMODE;
  delete process.env.ALLOW_WEAK_SSLMODE;
  let threwRequire = false;
  try {
    resolveDatabaseUrl('postgresql://causechain_app:Pass123@db.prod.internal:5432/db?sslmode=require', 'production');
  } catch (err: any) {
    threwRequire = err.message.includes("Production mandates 'sslmode=verify-full'");
  } finally {
    if (prevWeak !== undefined) process.env.ALLOW_WEAK_SSLMODE = prevWeak;
  }
  assert(
    'runtime_url',
    'TC-1.7',
    'sslmode=require rejected by default for runtime URL without ALLOW_WEAK_SSLMODE=true',
    threwRequire
  );

  // 1.8 Insecure TLS bypass rejected
  let threwBypass = false;
  try {
    resolveDatabaseUrl(
      'postgresql://causechain_app:Pass123@db.prod.internal:5432/db?sslmode=verify-full&rejectUnauthorized=false',
      'production'
    );
  } catch (err: any) {
    threwBypass = err.message.includes('Insecure TLS bypass detected');
  }
  assert(
    'runtime_url',
    'TC-1.8',
    'Insecure TLS bypass (rejectUnauthorized=false) rejected for runtime URL',
    threwBypass
  );

  // 1.9 Superuser role rejected for application runtime
  let threwSuperuser = false;
  try {
    resolveDatabaseUrl('postgresql://postgres:AdminPass123@db.prod.internal:5432/db?sslmode=verify-full', 'production');
  } catch (err: any) {
    threwSuperuser = err.message.includes('least-privilege application user');
  }
  assert(
    'runtime_url',
    'TC-1.9',
    'Default superuser (postgres) rejected for application runtime DATABASE_URL',
    threwSuperuser
  );

  // =========================================================================
  // SECTION 2: DIRECT_URL RESOLUTION & MIGRATION CONTRACT
  // =========================================================================
  console.log('\n--- Section 2: DIRECT_URL Resolution & Migration Contract ---');

  // 2.1 Valid direct compute URL accepted from DIRECT_URL
  const validDirectUrl =
    'postgresql://causechain_migrator:Migr@tePass123!@ep-demo.us-east-2.aws.neon.tech/causechain_staging?sslmode=verify-full';
  const resolvedDirect = resolveDirectDatabaseUrl(validDirectUrl, 'production');
  assert(
    'direct_url',
    'TC-2.1',
    'Valid direct compute URL with sslmode=verify-full accepted',
    resolvedDirect === validDirectUrl
  );

  // 2.2 sslmode=verify-ca accepted for direct URL
  const validDirectCa =
    'postgresql://causechain_migrator:Migr@tePass123!@ep-demo.us-east-2.aws.neon.tech/causechain_staging?sslmode=verify-ca';
  const resolvedDirectCa = resolveDirectDatabaseUrl(validDirectCa, 'production');
  assert(
    'direct_url',
    'TC-2.2',
    'Direct URL with sslmode=verify-ca accepted in production',
    resolvedDirectCa === validDirectCa
  );

  // 2.3 Backward compatibility: resolves from legacy MIGRATION_DATABASE_URL when DIRECT_URL is unset
  const prevDirect = process.env.DIRECT_URL;
  const prevMigrate = process.env.MIGRATION_DATABASE_URL;
  delete process.env.DIRECT_URL;
  process.env.MIGRATION_DATABASE_URL = validDirectUrl;
  const resolvedFromLegacy = resolveDirectDatabaseUrl(undefined, 'production');
  assert(
    'direct_url',
    'TC-2.3',
    'resolveDirectDatabaseUrl falls back to MIGRATION_DATABASE_URL when DIRECT_URL is unset',
    resolvedFromLegacy === validDirectUrl
  );

  // 2.4 Priority: DIRECT_URL takes precedence over MIGRATION_DATABASE_URL
  const primaryDirectUrl =
    'postgresql://causechain_migrator:PrimaryPass@ep-primary.aws.neon.tech/db?sslmode=verify-full';
  const secondaryLegacyUrl =
    'postgresql://causechain_migrator:SecondaryPass@ep-secondary.aws.neon.tech/db?sslmode=verify-full';
  process.env.DIRECT_URL = primaryDirectUrl;
  process.env.MIGRATION_DATABASE_URL = secondaryLegacyUrl;
  const resolvedPrecedence = resolveDirectDatabaseUrl(undefined, 'production');
  assert(
    'direct_url',
    'TC-2.4',
    'DIRECT_URL takes strict precedence over MIGRATION_DATABASE_URL',
    resolvedPrecedence === primaryDirectUrl
  );

  // Cleanup env overrides
  if (prevDirect !== undefined) process.env.DIRECT_URL = prevDirect;
  else delete process.env.DIRECT_URL;
  if (prevMigrate !== undefined) process.env.MIGRATION_DATABASE_URL = prevMigrate;
  else delete process.env.MIGRATION_DATABASE_URL;

  // 2.5 Optional direct URL returns undefined when isRequired=false
  const resolvedOptionalEmpty = resolveDirectDatabaseUrl('', 'production', false);
  assert(
    'direct_url',
    'TC-2.5',
    'Unset DIRECT_URL returns undefined when isRequired=false (server runtime)',
    resolvedOptionalEmpty === undefined
  );

  // 2.6 Mandatory direct URL throws when isRequired=true
  let threwRequiredDirect = false;
  try {
    resolveDirectDatabaseUrl('', 'production', true);
  } catch (err: any) {
    threwRequiredDirect = err.message.includes('DIRECT_URL environment variable is required');
  }
  assert(
    'direct_url',
    'TC-2.6',
    'Missing DIRECT_URL throws fatal error when isRequired=true (migration execution)',
    threwRequiredDirect
  );

  // 2.7 Malformed DIRECT_URL rejected without leaking credentials
  let threwMalformedDirect = false;
  let leakedSecretInDirectError = false;
  const rawMalformedDirect = 'postgresql://migrator:MIGRATION_SECRET_KEY@invalid-port:999999/db';
  try {
    resolveDirectDatabaseUrl(rawMalformedDirect, 'production');
  } catch (err: any) {
    threwMalformedDirect = err.message.includes('Malformed DIRECT_URL format');
    leakedSecretInDirectError = err.message.includes('MIGRATION_SECRET_KEY');
  }
  assert(
    'direct_url',
    'TC-2.7',
    'Malformed DIRECT_URL rejected without leaking secret in error message',
    threwMalformedDirect && !leakedSecretInDirectError
  );

  // 2.8 Non-PostgreSQL protocol rejected for DIRECT_URL
  let threwInvalidDirectProtocol = false;
  try {
    resolveDirectDatabaseUrl('sqlite://migrator:Pass@localhost/db?sslmode=verify-full', 'production');
  } catch (err: any) {
    threwInvalidDirectProtocol = err.message.includes("Invalid database protocol 'sqlite:' in DIRECT_URL");
  }
  assert(
    'direct_url',
    'TC-2.8',
    'Non-PostgreSQL protocol rejected for DIRECT_URL',
    threwInvalidDirectProtocol
  );

  // 2.9 Missing sslmode rejected for DIRECT_URL in production
  let threwDirectNoTls = false;
  try {
    resolveDirectDatabaseUrl('postgresql://migrator:Pass@ep-demo.neon.tech/db', 'production');
  } catch (err: any) {
    threwDirectNoTls = err.message.includes('sslmode=verify-full') || err.message.includes('strict certificate verification');
  }
  assert(
    'direct_url',
    'TC-2.9',
    'Missing sslmode in production DIRECT_URL rejected',
    threwDirectNoTls
  );

  // 2.10 sslmode=require rejected by default for DIRECT_URL
  delete process.env.ALLOW_WEAK_SSLMODE;
  let threwDirectRequire = false;
  try {
    resolveDirectDatabaseUrl('postgresql://migrator:Pass@ep-demo.neon.tech/db?sslmode=require', 'production');
  } catch (err: any) {
    threwDirectRequire = err.message.includes("Production mandates 'sslmode=verify-full'");
  }
  assert(
    'direct_url',
    'TC-2.10',
    'sslmode=require rejected by default for DIRECT_URL without ALLOW_WEAK_SSLMODE=true',
    threwDirectRequire
  );

  // 2.11 Insecure TLS bypass rejected for DIRECT_URL
  let threwDirectBypass = false;
  try {
    resolveDirectDatabaseUrl(
      'postgresql://migrator:Pass@ep-demo.neon.tech/db?sslmode=verify-full&sslaccept=accept_invalid_certs',
      'production'
    );
  } catch (err: any) {
    threwDirectBypass = err.message.includes('Insecure TLS bypass detected in DIRECT_URL');
  }
  assert(
    'direct_url',
    'TC-2.11',
    'Insecure TLS bypass (sslaccept=accept_invalid_certs) rejected for DIRECT_URL',
    threwDirectBypass
  );

  // 2.12 Default superuser rejected for DIRECT_URL
  let threwDirectSuperuser = false;
  try {
    resolveDirectDatabaseUrl('postgresql://root:RootPass@ep-demo.neon.tech/db?sslmode=verify-full', 'production');
  } catch (err: any) {
    threwDirectSuperuser = err.message.includes('dedicated migration user');
  }
  assert(
    'direct_url',
    'TC-2.12',
    'Default superuser (root) rejected for DIRECT_URL',
    threwDirectSuperuser
  );

  // 2.13 Reconciled resolveMigrationDatabaseUrl delegates to resolveDirectDatabaseUrl
  const resolvedReconciled = resolveMigrationDatabaseUrl(validDirectUrl, 'production');
  assert(
    'direct_url',
    'TC-2.13',
    'resolveMigrationDatabaseUrl successfully reconciles with resolveDirectDatabaseUrl',
    resolvedReconciled === validDirectUrl
  );

  // =========================================================================
  // SECTION 3: PRISMA 7 CONFIGURATION & DATASOURCE CONTRACT VERIFICATION
  // =========================================================================
  console.log('\n--- Section 3: Prisma 7 Configuration & Datasource Contract Verification ---');

  const schemaPath = path.resolve(__dirname, '..', '..', 'prisma', 'schema.prisma');
  assert(
    'prisma_schema',
    'TC-3.1',
    'Prisma schema exists at backend/prisma/schema.prisma',
    fs.existsSync(schemaPath)
  );

  const schemaContent = fs.readFileSync(schemaPath, 'utf8');

  // 3.2 Prisma 7 schema specifies provider = "postgresql" and modern prisma-client generator
  const hasPostgresProvider = /provider\s*=\s*"postgresql"/.test(schemaContent);
  const hasModernGenerator = /provider\s*=\s*"prisma-client"/.test(schemaContent);
  assert(
    'prisma_schema',
    'TC-3.2',
    'Prisma schema datasource defines provider = "postgresql" and modern prisma-client generator',
    hasPostgresProvider && hasModernGenerator
  );

  // 3.3 prisma.config.ts exists and defines DIRECT_URL migration contract
  const configPath = path.resolve(__dirname, '..', '..', 'prisma.config.ts');
  const hasPrismaConfig = fs.existsSync(configPath);
  const configContent = hasPrismaConfig ? fs.readFileSync(configPath, 'utf8') : '';
  const definesDirectUrl = configContent.includes('DIRECT_URL') && configContent.includes('env("DIRECT_URL")');
  assert(
    'prisma_schema',
    'TC-3.3',
    'prisma.config.ts exists and defines url = env("DIRECT_URL") for migrations',
    hasPrismaConfig && definesDirectUrl
  );

  // 3.4 Runtime DATABASE_URL is resolved by application runtime adapter in config/database.ts
  const dbConfigPath = path.resolve(__dirname, '..', 'config', 'database.ts');
  const dbConfigContent = fs.readFileSync(dbConfigPath, 'utf8');
  const usesRuntimeDatabaseUrl = dbConfigContent.includes('DATABASE_URL') && dbConfigContent.includes('PrismaPg');
  assert(
    'prisma_schema',
    'TC-3.4',
    'Application database service configures PrismaPg adapter with pooled DATABASE_URL',
    usesRuntimeDatabaseUrl
  );

  // =========================================================================
  // SECTION 4: ERROR HANDLER SANITIZATION & SECRET LEAK PREVENTION
  // =========================================================================
  console.log('\n--- Section 4: Error Handler Sanitization & Secret Leak Prevention ---');

  // 4.1 PrismaClientInitializationError is sanitized to generic message
  const fakeInitError = new Prisma.PrismaClientInitializationError(
    'Can\'t reach database server at `ep-secret-pooler.aws.neon.tech` with password `SuperSecretPass123`',
    '6.4.1'
  );

  let capturedStatusCode = 0;
  let capturedResponseBody: any = null;

  const mockReq: Partial<Request> = {};
  const mockRes: Partial<Response> = {
    status(code: number) {
      capturedStatusCode = code;
      return this as Response;
    },
    json(body: any) {
      capturedResponseBody = body;
      return this as Response;
    },
  };

  errorHandler(fakeInitError, mockReq as Request, mockRes as Response, () => {});

  const is503 = capturedStatusCode === 503;
  const isMessageSanitized =
    capturedResponseBody &&
    capturedResponseBody.message === 'Database connection initialization failed.' &&
    !JSON.stringify(capturedResponseBody).includes('SuperSecretPass123') &&
    !JSON.stringify(capturedResponseBody).includes('ep-secret-pooler');

  assert(
    'sanitization',
    'TC-4.1',
    'PrismaClientInitializationError returns sanitized HTTP 503 with zero credential disclosure',
    is503 && isMessageSanitized
  );

  // =========================================================================
  // SUMMARY OF TEST RESULTS
  // =========================================================================
  const total = assertions.length;
  const passed = assertions.filter((a) => a.passed).length;
  const failed = assertions.filter((a) => !a.passed).length;

  console.log('\n========================================================================');
  console.log(`TOTAL ASSERTIONS: ${total}`);
  console.log(`PASSED: ${passed}`);
  console.log(`FAILED: ${failed}`);
  console.log('========================================================================\n');

  return failed === 0;
}

// Execute standalone runner
runDualConnectionSuite().then((success) => {
  if (!success) {
    process.exit(1);
  }
  process.exit(0);
}).catch((err) => {
  console.error('Fatal test runner execution failure:', err);
  process.exit(1);
});
