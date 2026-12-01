/**
 * CAUSECHAIN — Phase 8B.2C.2.6 Shell-Free Pre-Migration Validation Wrapper Verification Suite
 *
 * Verifies:
 * 1. Fail-closed rejection on missing DIRECT_URL, invalid protocol, missing hostname, unauthenticated credentials, and superuser.
 * 2. Strict Neon TLS policy for migration execution:
 *    - sslmode=verify-full strictly accepted.
 *    - sslmode=verify-ca strictly rejected for migration execution.
 *    - sslmode=require strictly rejected even when ALLOW_WEAK_SSLMODE=true.
 * 3. Secret redaction on malformed inputs and validation rejections.
 * 4. Shell-Free Process Invocation Architecture:
 *    - Executable is strictly process.execPath (Node) with shell: false.
 *    - Zero invocation of cmd.exe, npx.cmd, PowerShell, bash, or sh.
 *    - Authoritative resolution of installed Prisma CLI entrypoint (build/index.js).
 *    - Arguments containing spaces remain distinct, unmerged array elements.
 *    - Arguments containing %PATH%, &, |, ^, !, quotes, and parentheses are passed literally without shell expansion.
 *    - Environment inheritance preserves validated DIRECT_URL and ambient variables.
 *    - Explicit schema path injection without duplicate flags.
 *    - Entrypoint resolution failure fails closed before spawning child.
 * 5. Child process exit code, spawn error, and signal propagation.
 *
 * RESTRICTION: Zero database connections, zero network requests, and zero real Prisma spawns.
 * Uses mock spawn functions to verify fail-closed semantics offline.
 */

import { SpawnSyncReturns } from 'child_process';
import path from 'path';
import {
  runMigrationGuard,
  resolvePrismaCliEntrypoint,
} from '../scripts/validateMigrationEnv';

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

interface MockSpawnCall {
  command: string;
  args: string[];
  options: any;
}

function createMockSpawner(behavior: {
  status?: number | null;
  signal?: NodeJS.Signals | null;
  error?: Error;
}) {
  const calls: MockSpawnCall[] = [];
  const spawnFn = (
    command: string,
    args: string[],
    options: any
  ): SpawnSyncReturns<Buffer> => {
    calls.push({ command, args, options });
    return {
      pid: 12345,
      output: [Buffer.from(''), Buffer.from(''), Buffer.from('')],
      stdout: Buffer.from(''),
      stderr: Buffer.from(''),
      status: behavior.status !== undefined ? behavior.status : 0,
      signal: behavior.signal !== undefined ? behavior.signal : null,
      error: behavior.error,
    };
  };
  return { calls, spawnFn };
}

function createSilentLogger() {
  const logs: string[] = [];
  const errors: string[] = [];
  const logger = {
    log: (...args: any[]) => {
      logs.push(args.map(String).join(' '));
    },
    error: (...args: any[]) => {
      errors.push(args.map(String).join(' '));
    },
  };
  return { logs, errors, logger };
}

async function runTestSuite(): Promise<boolean> {
  console.log('\n========================================================================');
  console.log('   CAUSECHAIN — SHELL-FREE PRE-MIGRATION VALIDATION WRAPPER AUDIT SUITE ');
  console.log('========================================================================\n');

  // Preserve and isolate environment flags
  const origAllowWeak = process.env.ALLOW_WEAK_SSLMODE;
  const origAllowSuperuser = process.env.ALLOW_SUPERUSER_DB;
  delete process.env.ALLOW_WEAK_SSLMODE;
  delete process.env.ALLOW_SUPERUSER_DB;

  try {
    // =========================================================================
    // SECTION 1: FAIL-CLOSED PRE-MIGRATION SECURITY CHECKS
    // =========================================================================
    console.log('--- Section 1: Fail-Closed Security Validation Checks ---');

    // 1.1 Missing DIRECT_URL (empty string) fails closed
    {
      const { calls, spawnFn } = createMockSpawner({ status: 0 });
      const { logger } = createSilentLogger();
      const result = runMigrationGuard({
        rawUrl: '',
        nodeEnv: 'production',
        spawnFn,
        logger,
      });

      assert(
        'fail_closed',
        'TC-1.1',
        'Missing DIRECT_URL (empty string) fails closed before running Prisma CLI',
        result.success === false &&
          result.exitCode === 1 &&
          result.childSpawned === false &&
          calls.length === 0 &&
          (result.error?.includes('DIRECT_URL') ?? false)
      );
    }

    // 1.2 Invalid protocol (mysql://) fails closed
    {
      const { calls, spawnFn } = createMockSpawner({ status: 0 });
      const { logger } = createSilentLogger();
      const result = runMigrationGuard({
        rawUrl: 'mysql://user:pass@ep-demo.neon.tech:3306/db?sslmode=verify-full',
        nodeEnv: 'production',
        spawnFn,
        logger,
      });

      assert(
        'fail_closed',
        'TC-1.2',
        'Invalid protocol (mysql://) fails closed before running Prisma CLI',
        result.success === false &&
          result.exitCode === 1 &&
          result.childSpawned === false &&
          calls.length === 0 &&
          (result.error?.includes('Invalid database protocol') ?? false)
      );
    }

    // 1.3 Missing database hostname fails closed
    {
      const { calls, spawnFn } = createMockSpawner({ status: 0 });
      const { logger } = createSilentLogger();
      const result = runMigrationGuard({
        rawUrl: 'postgresql:///dbname?sslmode=verify-full',
        nodeEnv: 'production',
        spawnFn,
        logger,
      });

      assert(
        'fail_closed',
        'TC-1.3',
        'Missing database hostname fails closed before running Prisma CLI',
        result.success === false &&
          result.exitCode === 1 &&
          result.childSpawned === false &&
          calls.length === 0 &&
          (result.error?.includes('valid database hostname') ?? false)
      );
    }

    // 1.4 Missing authenticated credentials fails closed
    {
      const { calls, spawnFn } = createMockSpawner({ status: 0 });
      const { logger } = createSilentLogger();
      const result = runMigrationGuard({
        rawUrl: 'postgresql://ep-demo.neon.tech:5432/dbname?sslmode=verify-full',
        nodeEnv: 'production',
        spawnFn,
        logger,
      });

      assert(
        'fail_closed',
        'TC-1.4',
        'Missing authenticated credentials fails closed before running Prisma CLI',
        result.success === false &&
          result.exitCode === 1 &&
          result.childSpawned === false &&
          calls.length === 0 &&
          (result.error?.includes('authenticated credentials') ?? false)
      );
    }

    // 1.5 Missing or disabled TLS (sslmode=disable) fails closed
    {
      const { calls, spawnFn } = createMockSpawner({ status: 0 });
      const { logger } = createSilentLogger();
      const result = runMigrationGuard({
        rawUrl:
          'postgresql://causechain_migrator:ValidPass123!@ep-demo.neon.tech/db?sslmode=disable',
        nodeEnv: 'production',
        spawnFn,
        logger,
      });

      assert(
        'fail_closed',
        'TC-1.5',
        'Missing/disabled TLS (sslmode=disable) fails closed in production',
        result.success === false &&
          result.exitCode === 1 &&
          result.childSpawned === false &&
          calls.length === 0 &&
          (result.error?.includes('sslmode=verify-full') ?? false)
      );
    }

    // 1.6 Insecure certificate bypass flag fails closed
    {
      const { calls, spawnFn } = createMockSpawner({ status: 0 });
      const { logger } = createSilentLogger();
      const result = runMigrationGuard({
        rawUrl:
          'postgresql://causechain_migrator:ValidPass123!@ep-demo.neon.tech/db?sslmode=verify-full&sslaccept=accept_invalid_certs',
        nodeEnv: 'production',
        spawnFn,
        logger,
      });

      assert(
        'fail_closed',
        'TC-1.6',
        'Insecure TLS certificate bypass flag fails closed in production',
        result.success === false &&
          result.exitCode === 1 &&
          result.childSpawned === false &&
          calls.length === 0 &&
          (result.error?.includes('Insecure TLS bypass detected') ?? false)
      );
    }

    // 1.7 Default superuser (postgres) fails closed without ALLOW_SUPERUSER_DB
    {
      const { calls, spawnFn } = createMockSpawner({ status: 0 });
      const { logger } = createSilentLogger();
      const result = runMigrationGuard({
        rawUrl:
          'postgresql://postgres:SuperPass123!@ep-demo.neon.tech/db?sslmode=verify-full',
        nodeEnv: 'production',
        spawnFn,
        logger,
      });

      assert(
        'fail_closed',
        'TC-1.7',
        'Disallowed superuser (postgres) fails closed before running Prisma CLI',
        result.success === false &&
          result.exitCode === 1 &&
          result.childSpawned === false &&
          calls.length === 0 &&
          (result.error?.includes('dedicated migration user') ?? false)
      );
    }

    // =========================================================================
    // SECTION 2: STRICT NEON MIGRATION TLS INVARIANTS
    // =========================================================================
    console.log('\n--- Section 2: Strict Neon Migration TLS Invariants ---');

    const validDirectUrl =
      'postgresql://causechain_migrator:StrongMigPass123!@ep-demo.us-east-2.aws.neon.tech/causechain_staging?sslmode=verify-full';

    // 2.1 Strict sslmode=verify-full is accepted
    {
      const { calls, spawnFn } = createMockSpawner({ status: 0 });
      const { logger } = createSilentLogger();
      const result = runMigrationGuard({
        rawUrl: validDirectUrl,
        nodeEnv: 'production',
        args: ['migrate', 'status'],
        spawnFn,
        logger,
      });

      assert(
        'strict_tls',
        'TC-2.1',
        'Strict sslmode=verify-full is accepted and allows child process to spawn',
        result.success === true &&
          result.exitCode === 0 &&
          result.childSpawned === true &&
          calls.length === 1 &&
          result.validatedUrl === validDirectUrl
      );
    }

    // 2.2 sslmode=verify-ca is strictly rejected for migration execution
    {
      const caUrl =
        'postgresql://causechain_migrator:StrongMigPass123!@ep-demo.us-east-2.aws.neon.tech/causechain_staging?sslmode=verify-ca';
      const { calls, spawnFn } = createMockSpawner({ status: 0 });
      const { logger } = createSilentLogger();
      const result = runMigrationGuard({
        rawUrl: caUrl,
        nodeEnv: 'production',
        args: ['migrate', 'status'],
        spawnFn,
        logger,
      });

      assert(
        'strict_tls',
        'TC-2.2',
        'sslmode=verify-ca is strictly rejected for migration execution (child not spawned)',
        result.success === false &&
          result.exitCode === 1 &&
          result.childSpawned === false &&
          calls.length === 0 &&
          (result.error?.includes('verify-full') ?? false)
      );
    }

    // 2.3 sslmode=require is rejected for migration execution
    {
      const requireUrl =
        'postgresql://causechain_migrator:StrongMigPass123!@ep-demo.us-east-2.aws.neon.tech/causechain_staging?sslmode=require';
      const { calls, spawnFn } = createMockSpawner({ status: 0 });
      const { logger } = createSilentLogger();
      const result = runMigrationGuard({
        rawUrl: requireUrl,
        nodeEnv: 'production',
        args: ['migrate', 'status'],
        spawnFn,
        logger,
      });

      assert(
        'strict_tls',
        'TC-2.3',
        'sslmode=require is strictly rejected for migration execution',
        result.success === false &&
          result.exitCode === 1 &&
          result.childSpawned === false &&
          calls.length === 0 &&
          (result.error?.includes('verify-full') ?? false)
      );
    }

    // 2.4 ALLOW_WEAK_SSLMODE=true CANNOT bypass strict verify-full mandate for migrations
    {
      process.env.ALLOW_WEAK_SSLMODE = 'true';
      const requireUrl =
        'postgresql://causechain_migrator:StrongMigPass123!@ep-demo.us-east-2.aws.neon.tech/causechain_staging?sslmode=require';
      const { calls, spawnFn } = createMockSpawner({ status: 0 });
      const { logger } = createSilentLogger();
      const result = runMigrationGuard({
        rawUrl: requireUrl,
        nodeEnv: 'production',
        args: ['migrate', 'status'],
        spawnFn,
        logger,
      });
      delete process.env.ALLOW_WEAK_SSLMODE;

      assert(
        'strict_tls',
        'TC-2.4',
        'ALLOW_WEAK_SSLMODE=true cannot bypass strict verify-full mandate for migrations',
        result.success === false &&
          result.exitCode === 1 &&
          result.childSpawned === false &&
          calls.length === 0 &&
          (result.error?.includes('cannot be used for migration operations') ?? false)
      );
    }

    // =========================================================================
    // SECTION 3: SECRET REDACTION & LOG SANITIZATION
    // =========================================================================
    console.log('\n--- Section 3: Secret Redaction & Log Sanitization ---');

    // 3.1 Malformed connection string with raw password fails without leaking secret
    {
      const sensitivePassword = 'SuperSecretUnescapedPassword999!';
      const malformedUrl = `postgresql://causechain_migrator:${sensitivePassword}@::invalid-host-format::/dbname?sslmode=verify-full`;
      const { calls, spawnFn } = createMockSpawner({ status: 0 });
      const { errors, logs, logger } = createSilentLogger();
      const result = runMigrationGuard({
        rawUrl: malformedUrl,
        nodeEnv: 'production',
        spawnFn,
        logger,
      });

      const allOutput = [...logs, ...errors, result.error || ''].join(' ');
      const leaksSecret = allOutput.includes(sensitivePassword);

      assert(
        'secret_redaction',
        'TC-3.1',
        'Malformed connection string fails closed without leaking password in logs or error',
        result.success === false &&
          result.exitCode === 1 &&
          result.childSpawned === false &&
          calls.length === 0 &&
          !leaksSecret
      );
    }

    // 3.2 Security rejection does not echo sensitive password or credentials
    {
      const sensitivePassword = 'SuperSecretPasswordForAudit!';
      const failingUrl = `postgresql://causechain_migrator:${sensitivePassword}@ep-demo.neon.tech/db?sslmode=disable`;
      const { calls, spawnFn } = createMockSpawner({ status: 0 });
      const { errors, logs, logger } = createSilentLogger();
      const result = runMigrationGuard({
        rawUrl: failingUrl,
        nodeEnv: 'production',
        spawnFn,
        logger,
      });

      const allOutput = [...logs, ...errors, result.error || ''].join(' ');
      const leaksSecret = allOutput.includes(sensitivePassword);

      assert(
        'secret_redaction',
        'TC-3.2',
        'Security rejection does not echo secret password in stdout or stderr',
        result.success === false &&
          result.exitCode === 1 &&
          result.childSpawned === false &&
          calls.length === 0 &&
          !leaksSecret
      );
    }

    // =========================================================================
    // SECTION 4: SHELL-FREE PROCESS INVOCATION & METACHARACTER SAFETY
    // =========================================================================
    console.log('\n--- Section 4: Shell-Free Process Invocation Architecture ---');

    // 4.1 Invoked executable is process.execPath and shell: false is strictly enforced
    {
      const { calls, spawnFn } = createMockSpawner({ status: 0 });
      const { logger } = createSilentLogger();
      const result = runMigrationGuard({
        rawUrl: validDirectUrl,
        nodeEnv: 'production',
        args: ['migrate', 'status'],
        spawnFn,
        logger,
      });

      const invocation = calls[0];
      const isExecPath = invocation?.command === process.execPath;
      const isShellFalse = invocation?.options?.shell === false;

      assert(
        'shell_free',
        'TC-4.1',
        'Invoked executable is process.execPath (Node) and shell is strictly false',
        result.success === true &&
          calls.length === 1 &&
          isExecPath &&
          isShellFalse
      );
    }

    // 4.2 No shell executable (cmd.exe, powershell, npx.cmd, sh, bash) is ever invoked
    {
      const { calls, spawnFn } = createMockSpawner({ status: 0 });
      const { logger } = createSilentLogger();
      runMigrationGuard({
        rawUrl: validDirectUrl,
        nodeEnv: 'production',
        args: ['migrate', 'status'],
        spawnFn,
        logger,
      });

      const invokedCmd = (calls[0]?.command || '').toLowerCase();
      const disallowedShells = ['cmd.exe', 'cmd', 'powershell.exe', 'powershell', 'pwsh', 'npx.cmd', 'sh', 'bash'];
      const invokedShell = disallowedShells.some((s) => invokedCmd.endsWith(s));

      assert(
        'shell_free',
        'TC-4.2',
        'No shell executable (cmd.exe, powershell, npx.cmd, sh, bash) is invoked',
        !invokedShell
      );
    }

    // 4.3 resolvePrismaCliEntrypoint resolves the authoritative Prisma CLI build/index.js
    {
      const resolved = resolvePrismaCliEntrypoint();
      const isBuildIndexJs = resolved.endsWith(path.join('prisma', 'build', 'index.js'));

      assert(
        'shell_free',
        'TC-4.3',
        'resolvePrismaCliEntrypoint resolves authoritative prisma/build/index.js entrypoint',
        isBuildIndexJs
      );
    }

    // 4.4 Arguments containing spaces remain distinct, unmerged array elements
    {
      const argWithSpace = '--schema=C:\\Project Files\\schema.prisma';
      const { calls, spawnFn } = createMockSpawner({ status: 0 });
      const { logger } = createSilentLogger();
      runMigrationGuard({
        rawUrl: validDirectUrl,
        nodeEnv: 'production',
        args: ['migrate', 'status', argWithSpace],
        spawnFn,
        logger,
      });

      const argsList = calls[0]?.args || [];
      const hasLiteralSpacedArg = argsList.includes(argWithSpace);

      assert(
        'shell_free',
        'TC-4.4',
        'Arguments containing spaces remain distinct, unmerged array elements without quoting artifacts',
        hasLiteralSpacedArg
      );
    }

    // 4.5 Shell metacharacters (%PATH%, &, |, ^, !, quotes, parentheses) are passed literally without expansion
    {
      const specialArgs = [
        '--tag=%PATH%',
        '--label=alpha&beta',
        '--pipe=x|y',
        '--caret=^carets^',
        '--exclaim=!not!',
        '--quote="quoted"',
        '--paren=(parenthetical)',
      ];

      const { calls, spawnFn } = createMockSpawner({ status: 0 });
      const { logger } = createSilentLogger();
      runMigrationGuard({
        rawUrl: validDirectUrl,
        nodeEnv: 'production',
        args: ['migrate', 'status', ...specialArgs],
        spawnFn,
        logger,
      });

      const spawnedArgs = calls[0]?.args || [];
      const allPreservedLiterally = specialArgs.every((arg) => spawnedArgs.includes(arg));

      assert(
        'shell_free',
        'TC-4.5',
        'Shell metacharacters (%PATH%, &, |, ^, !, quotes, parens) are passed as literal argv elements',
        allPreservedLiterally
      );
    }

    // 4.6 Child process receives inherited environment with validated DIRECT_URL
    {
      const { calls, spawnFn } = createMockSpawner({ status: 0 });
      const { logger } = createSilentLogger();
      const testEnvMarker = 'causechain-guard-marker-' + Date.now();
      process.env.TEST_GUARD_MARKER = testEnvMarker;

      const result = runMigrationGuard({
        rawUrl: validDirectUrl,
        nodeEnv: 'production',
        args: ['migrate', 'deploy'],
        spawnFn,
        logger,
      });

      delete process.env.TEST_GUARD_MARKER;

      const invokedEnv = calls[0]?.options?.env;
      const directUrlInChild = invokedEnv?.DIRECT_URL;
      const markerInChild = invokedEnv?.TEST_GUARD_MARKER;

      assert(
        'shell_free',
        'TC-4.6',
        'Child process receives inherited environment with validated DIRECT_URL and ambient vars',
        result.success === true &&
          calls.length === 1 &&
          directUrlInChild === validDirectUrl &&
          markerInChild === testEnvMarker
      );
    }

    // 4.7 Explicit schema path is injected into spawn arguments when omitted
    {
      const { calls, spawnFn } = createMockSpawner({ status: 0 });
      const { logger } = createSilentLogger();
      const result = runMigrationGuard({
        rawUrl: validDirectUrl,
        nodeEnv: 'production',
        args: ['migrate', 'deploy'],
        spawnFn,
        logger,
      });

      const spawnedArgs = calls[0]?.args || [];
      const hasSchema = spawnedArgs.some(
        (a) => a.startsWith('--schema=') && a.endsWith('schema.prisma')
      );

      assert(
        'shell_free',
        'TC-4.7',
        'Prisma arguments include explicit schema path pointing to backend schema',
        result.success === true && hasSchema
      );
    }

    // 4.8 User-provided --schema parameter is preserved without duplication
    {
      const { calls, spawnFn } = createMockSpawner({ status: 0 });
      const { logger } = createSilentLogger();
      const customSchema = '--schema=/custom/path/schema.prisma';
      const result = runMigrationGuard({
        rawUrl: validDirectUrl,
        nodeEnv: 'production',
        args: ['migrate', 'status', customSchema],
        spawnFn,
        logger,
      });

      const spawnedArgs = calls[0]?.args || [];
      const schemaCount = spawnedArgs.filter((a) => a.startsWith('--schema')).length;
      const hasCustomSchema = spawnedArgs.includes(customSchema);

      assert(
        'shell_free',
        'TC-4.8',
        'User-provided --schema is preserved without injecting duplicate schema path',
        result.success === true &&
          schemaCount === 1 &&
          hasCustomSchema
      );
    }

    // 4.9 Failure to resolve Prisma CLI entrypoint fails closed before spawning child
    {
      const { calls, spawnFn } = createMockSpawner({ status: 0 });
      const { logger } = createSilentLogger();
      const result = runMigrationGuard({
        rawUrl: validDirectUrl,
        nodeEnv: 'production',
        args: ['migrate', 'status'],
        prismaCliPath: '/nonexistent/path/to/prisma/cli.js',
        cwd: '/nonexistent/directory',
        spawnFn,
        logger,
      });

      assert(
        'shell_free',
        'TC-4.9',
        'Failure in Prisma CLI entrypoint resolution fails closed (child process not spawned)',
        result.success === false &&
          result.exitCode === 1 &&
          result.childSpawned === false &&
          calls.length === 0
      );
    }

    // =========================================================================
    // SECTION 5: CHILD PROCESS EXIT CODE & ERROR PROPAGATION
    // =========================================================================
    console.log('\n--- Section 5: Child Process Exit Code & Error Propagation ---');

    // 5.1 Child process non-zero exit code (e.g. 42) propagates faithfully
    {
      const { calls, spawnFn } = createMockSpawner({ status: 42 });
      const { logger } = createSilentLogger();
      const result = runMigrationGuard({
        rawUrl: validDirectUrl,
        nodeEnv: 'production',
        args: ['migrate', 'status'],
        spawnFn,
        logger,
      });

      assert(
        'exit_code_propagation',
        'TC-5.1',
        'Child process non-zero exit code (42) propagates faithfully to caller',
        result.success === false &&
          result.exitCode === 42 &&
          result.childSpawned === true &&
          calls.length === 1
      );
    }

    // 5.2 Child process spawn error propagates exit code 1
    {
      const { calls, spawnFn } = createMockSpawner({
        status: null,
        error: new Error('spawnSync ENOENT: node not found'),
      });
      const { logger } = createSilentLogger();
      const result = runMigrationGuard({
        rawUrl: validDirectUrl,
        nodeEnv: 'production',
        args: ['migrate', 'status'],
        spawnFn,
        logger,
      });

      assert(
        'exit_code_propagation',
        'TC-5.2',
        'Child process spawn error propagates exit code 1 with error details',
        result.success === false &&
          result.exitCode === 1 &&
          result.childSpawned === true &&
          calls.length === 1 &&
          (result.error?.includes('ENOENT') ?? false)
      );
    }

    // 5.3 Child process terminated by signal returns exit code 1
    {
      const { calls, spawnFn } = createMockSpawner({
        status: null,
        signal: 'SIGTERM',
      });
      const { logger } = createSilentLogger();
      const result = runMigrationGuard({
        rawUrl: validDirectUrl,
        nodeEnv: 'production',
        args: ['migrate', 'status'],
        spawnFn,
        logger,
      });

      assert(
        'exit_code_propagation',
        'TC-5.3',
        'Child process terminated by signal propagates exit code 1',
        result.success === false &&
          result.exitCode === 1 &&
          result.childSpawned === true &&
          calls.length === 1
      );
    }
  } finally {
    // Restore environment flags
    if (origAllowWeak !== undefined) {
      process.env.ALLOW_WEAK_SSLMODE = origAllowWeak;
    } else {
      delete process.env.ALLOW_WEAK_SSLMODE;
    }
    if (origAllowSuperuser !== undefined) {
      process.env.ALLOW_SUPERUSER_DB = origAllowSuperuser;
    } else {
      delete process.env.ALLOW_SUPERUSER_DB;
    }
  }

  // =========================================================================
  // SUMMARY & RESULTS EVALUATION
  // =========================================================================
  const total = assertions.length;
  const passed = assertions.filter((a) => a.passed).length;
  const failed = assertions.filter((a) => !a.passed);

  console.log('\n========================================================================');
  console.log(`   AUDIT RESULTS: ${passed}/${total} assertions passed`);
  console.log('========================================================================');

  if (failed.length > 0) {
    console.error(`\n❌ ${failed.length} assertion(s) failed:`);
    failed.forEach((f) => {
      console.error(`   - [${f.id}] ${f.description}: ${f.error}`);
    });
    return false;
  }

  console.log('✅ ALL SHELL-FREE PRE-MIGRATION VALIDATION WRAPPER INVARIANTS VERIFIED.');
  return true;
}

if (require.main === module) {
  runTestSuite()
    .then((success) => {
      process.exit(success ? 0 : 1);
    })
    .catch((err) => {
      console.error('Unhandled suite error:', err);
      process.exit(1);
    });
}

export { runTestSuite };
