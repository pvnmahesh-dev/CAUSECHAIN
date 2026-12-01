/**
 * CAUSECHAIN — Pre-Migration Environment Validation Guard
 *
 * Enforces strict production TLS (sslmode=verify-full strictly mandatory; verify-ca and weak TLS rejected),
 * credential verification, and protocol validation on DIRECT_URL before allowing any Prisma CLI migration
 * or schema operation to spawn.
 *
 * Shell-Free Process Architecture:
 * Directly invokes process.execPath (Node) targeting the resolved Prisma CLI entrypoint (build/index.js)
 * with shell: false. Eliminates all shell interpreters (cmd.exe, npx.cmd, PowerShell, bash, sh),
 * completely removing command injection vectors, argument parsing quirks, and shell metacharacter expansion.
 * Operates identically and safely across Windows and Unix platforms.
 *
 * Invariants:
 * 1. Loads environment variables deterministically using repository convention.
 * 2. Validates DIRECT_URL via resolveDirectDatabaseUrl with isRequired=true and strictMigrationTls=true.
 * 3. Enforces strict TLS (sslmode=verify-full only; rejects verify-ca and ALLOW_WEAK_SSLMODE bypasses).
 * 4. Fails closed (exit code 1) on any validation failure BEFORE spawning child processes.
 * 5. Passes the exact validated DIRECT_URL to Prisma CLI child process via explicit environment inheritance.
 * 6. Redacts all sensitive credentials from console logs and error output.
 * 7. Preserves working directory, explicit schema path, and child process exit code.
 *
 * RESTRICTION: Zero database connections or network requests permitted during validation.
 */

import { spawnSync, SpawnSyncReturns } from 'child_process';
import path from 'path';
import fs from 'fs';
import dotenv from 'dotenv';
import { resolveDirectDatabaseUrl } from '../config/env';

// Determine authoritative .env path matching env.ts convention
const envCandidate = path.resolve(process.cwd(), '.env');
const backendEnvCandidate = path.resolve(process.cwd(), 'backend', '.env');
const resolvedEnvPath = fs.existsSync(envCandidate)
  ? envCandidate
  : fs.existsSync(backendEnvCandidate)
  ? backendEnvCandidate
  : path.resolve(__dirname, '../../.env');
dotenv.config({ path: resolvedEnvPath });

/**
 * Resolves the installed Prisma package's CLI entrypoint JavaScript file
 * using authoritative package metadata resolution rather than hardcoded paths.
 */
export function resolvePrismaCliEntrypoint(cwd?: string): string {
  const searchRoot = cwd || path.resolve(__dirname, '../..');

  let pkgJsonPath: string | undefined;
  try {
    pkgJsonPath = require.resolve('prisma/package.json', { paths: [searchRoot] });
  } catch {
    try {
      pkgJsonPath = require.resolve('prisma/package.json');
    } catch {
      const candidate = path.resolve(searchRoot, 'node_modules', 'prisma', 'package.json');
      if (fs.existsSync(candidate)) {
        pkgJsonPath = candidate;
      }
    }
  }

  if (!pkgJsonPath || !fs.existsSync(pkgJsonPath)) {
    throw new Error('FATAL: Could not resolve installed "prisma" package metadata.');
  }

  const pkgDir = path.dirname(pkgJsonPath);
  const pkgContent = JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8'));

  let relBinPath: string | undefined;
  if (typeof pkgContent.bin === 'string') {
    relBinPath = pkgContent.bin;
  } else if (pkgContent.bin && typeof pkgContent.bin === 'object' && pkgContent.bin.prisma) {
    relBinPath = pkgContent.bin.prisma;
  } else if (typeof pkgContent.main === 'string') {
    relBinPath = pkgContent.main;
  }

  if (!relBinPath) {
    throw new Error('FATAL: "prisma" package.json does not declare a valid CLI binary or entrypoint.');
  }

  const resolvedEntrypoint = path.resolve(pkgDir, relBinPath);
  if (!fs.existsSync(resolvedEntrypoint)) {
    throw new Error(`FATAL: Resolved Prisma CLI entrypoint does not exist on disk: ${resolvedEntrypoint}`);
  }

  return resolvedEntrypoint;
}

export interface MigrationGuardOptions {
  rawUrl?: string;
  nodeEnv?: string;
  args?: string[];
  spawnFn?: (command: string, args: string[], options: any) => SpawnSyncReturns<Buffer>;
  cwd?: string;
  nodeExecPath?: string;
  prismaCliPath?: string;
  logger?: {
    log: (...args: any[]) => void;
    error: (...args: any[]) => void;
  };
}

export interface MigrationGuardResult {
  success: boolean;
  exitCode: number;
  childSpawned: boolean;
  validatedUrl?: string;
  error?: string;
}

/**
 * Validates DIRECT_URL security invariants and conditionally spawns the Prisma CLI
 * using direct, shell-free Node execution.
 */
export function runMigrationGuard(options: MigrationGuardOptions = {}): MigrationGuardResult {
  const logger = options.logger || console;
  const nodeEnv = options.nodeEnv || process.env.NODE_ENV || 'production';
  const rawUrl =
    options.rawUrl !== undefined
      ? options.rawUrl
      : process.env.DIRECT_URL || process.env.MIGRATION_DATABASE_URL;

  logger.log('========================================================================');
  logger.log(' [MIGRATION-GUARD] Validating Migration Environment & Direct Connection ');
  logger.log('========================================================================');

  let validatedUrl: string | undefined;
  try {
    // Enforce isRequired = true and strictMigrationTls = true for migration operations
    validatedUrl = resolveDirectDatabaseUrl(rawUrl, nodeEnv, true, true);
    if (!validatedUrl) {
      throw new Error('FATAL: DIRECT_URL validation produced an empty URL.');
    }
    logger.log('  ✅ DIRECT_URL TLS and security validation verified successfully.');
    logger.log('  🔒 Strict TLS mode enforced: sslmode=verify-full (verify-ca and weak TLS rejected).');
  } catch (err: any) {
    // Never echo credentials or input URL in error output
    const sanitizedError = err.message || 'Unknown migration validation failure.';
    logger.error(`  ❌ [GUARD FATAL] Pre-migration validation failed closed: ${sanitizedError}`);
    logger.error('  🛑 Aborting execution. Prisma CLI will NOT be spawned.');
    return {
      success: false,
      exitCode: 1,
      childSpawned: false,
      error: sanitizedError,
    };
  }

  // Inherit environment with explicitly verified DIRECT_URL
  const childEnv: NodeJS.ProcessEnv = {
    ...process.env,
    DIRECT_URL: validatedUrl,
  };

  const backendRoot = options.cwd || path.resolve(__dirname, '../..');
  const schemaPath = path.resolve(backendRoot, 'prisma', 'schema.prisma');
  const userArgs = options.args || process.argv.slice(2);
  const subArgs = userArgs.length > 0 ? userArgs : ['migrate', 'status'];

  const finalPrismaArgs = [...subArgs];
  if (!subArgs.some((a) => a.startsWith('--schema'))) {
    finalPrismaArgs.push(`--schema=${schemaPath}`);
  }

  // Resolve Prisma CLI entrypoint and Node executable path
  let prismaCliPath: string;
  try {
    prismaCliPath = options.prismaCliPath || resolvePrismaCliEntrypoint(backendRoot);
    if (!fs.existsSync(prismaCliPath)) {
      throw new Error(`FATAL: Resolved Prisma CLI entrypoint does not exist on disk: ${prismaCliPath}`);
    }
  } catch (resErr: any) {
    const resMsg = resErr.message || 'Failed to resolve Prisma CLI entrypoint.';
    logger.error(`  ❌ [GUARD FATAL] Prisma resolution failed: ${resMsg}`);
    return {
      success: false,
      exitCode: 1,
      childSpawned: false,
      error: resMsg,
    };
  }

  const nodeExecutable = options.nodeExecPath || process.execPath;
  const spawnExecutor = options.spawnFn || spawnSync;

  // Direct, shell-free process invocation: node <prismaCliPath> <subArgs...>
  const spawnArgs = [prismaCliPath, ...finalPrismaArgs];
  const spawnOptions = {
    stdio: 'inherit' as const,
    env: childEnv,
    cwd: backendRoot,
    shell: false,
  };

  logger.log(`  🚀 Spawning Prisma CLI (shell-free): ${nodeExecutable} ${spawnArgs.join(' ')}`);

  const result = spawnExecutor(nodeExecutable, spawnArgs, spawnOptions);

  if (result.error) {
    logger.error(`  ❌ Failed to spawn Prisma CLI process: ${result.error.message}`);
    return {
      success: false,
      exitCode: 1,
      childSpawned: true,
      validatedUrl,
      error: result.error.message,
    };
  }

  if (result.signal) {
    logger.error(`  ⚠️ Prisma CLI process terminated by signal: ${result.signal}`);
  }

  const exitCode = result.status !== null ? result.status : (result.signal ? 1 : 0);
  const success = exitCode === 0;

  return {
    success,
    exitCode,
    childSpawned: true,
    validatedUrl,
  };
}

// Standalone CLI execution entry point
if (require.main === module) {
  const result = runMigrationGuard();
  process.exit(result.exitCode);
}
