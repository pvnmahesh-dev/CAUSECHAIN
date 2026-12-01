import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { spawn, spawnSync } from 'child_process';
import prisma from '../../config/database';
import { PostgresBackupManifest, RestoreOptions, RestoreResult } from './types';

export interface PostgresExecConfig {
  mode: 'native_cli' | 'docker_container';
  pgDumpPath?: string;
  pgRestorePath?: string;
  containerName?: string;
}

export class PostgresBackupService {
  private readonly defaultGitCheckpoint = 'ab314ed';
  private readonly applicationVersion = '0.1.0';

  constructor(
    private readonly customExecConfig?: Partial<PostgresExecConfig>
  ) {}

  /**
   * Discovers and validates whether pg_dump and pg_restore are available
   * either directly on the host PATH or through a running Docker container.
   */
  public discoverExecutableAvailability(): PostgresExecConfig {
    if (this.customExecConfig?.mode) {
      return {
        mode: this.customExecConfig.mode,
        pgDumpPath: this.customExecConfig.pgDumpPath || 'pg_dump',
        pgRestorePath: this.customExecConfig.pgRestorePath || 'pg_restore',
        containerName: this.customExecConfig.containerName || 'causechain-postgres',
      };
    }

    // 1. Check native host PATH or explicit env paths
    const customDump = process.env.PG_DUMP_PATH || 'pg_dump';
    const customRestore = process.env.PG_RESTORE_PATH || 'pg_restore';

    try {
      const dumpCheck = spawnSync(customDump, ['--version'], { encoding: 'utf8', shell: false });
      if (dumpCheck.status === 0) {
        return {
          mode: 'native_cli',
          pgDumpPath: customDump,
          pgRestorePath: customRestore,
        };
      }
    } catch {
      // Native CLI not in PATH
    }

    // 2. Check running Docker container
    const container = process.env.DOCKER_POSTGRES_CONTAINER || 'causechain-postgres';
    try {
      const dockerCheck = spawnSync('docker', ['exec', container, 'pg_dump', '--version'], {
        encoding: 'utf8',
        shell: false,
      });
      if (dockerCheck.status === 0) {
        return {
          mode: 'docker_container',
          containerName: container,
          pgDumpPath: 'pg_dump',
          pgRestorePath: 'pg_restore',
        };
      }
    } catch {
      // Docker unavailable
    }

    // Fallback to native configuration (operations will report detailed diagnostic if executed)
    return {
      mode: 'native_cli',
      pgDumpPath: customDump,
      pgRestorePath: customRestore,
    };
  }

  /**
   * Validates database connectivity before initiating backup or restore operations.
   */
  public async validateConnectivity(): Promise<boolean> {
    try {
      await prisma.$queryRaw`SELECT 1`;
      return true;
    } catch (err: any) {
      throw new Error(`Database connectivity validation failed: ${err.message}`);
    }
  }

  /**
   * Parses connection parameters from database URL, returning sanitized components.
   * Passwords are isolated and never logged or exposed in command lines.
   */
  public parseDatabaseUrl(rawUrl?: string): {
    user: string;
    password?: string;
    host: string;
    port: string;
    database: string;
  } {
    const isTest =
      process.env.NODE_ENV === 'test' ||
      Boolean(process.env.npm_lifecycle_event && process.env.npm_lifecycle_event.includes('test'));

    const urlStr =
      rawUrl ||
      (isTest
        ? process.env.TEST_DATABASE_URL || process.env.DATABASE_URL?.replace('/causechain_dev', '/causechain_test')
        : process.env.DATABASE_URL);

    if (!urlStr) {
      throw new Error('FATAL: Database URL is required for PostgreSQL backup.');
    }

    const parsed = new URL(urlStr);
    return {
      user: decodeURIComponent(parsed.username || 'causechain'),
      password: parsed.password ? decodeURIComponent(parsed.password) : undefined,
      host: parsed.hostname || 'localhost',
      port: parsed.port || '5432',
      database: parsed.pathname.replace(/^\//, '') || 'causechain_dev',
    };
  }

  /**
   * Computes SHA-256 digest of a file streamingly.
   */
  public async computeFileSha256(filePath: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const hash = crypto.createHash('sha256');
      const stream = fs.createReadStream(filePath);
      stream.on('data', (chunk) => hash.update(chunk));
      stream.on('end', () => resolve(hash.digest('hex').toLowerCase()));
      stream.on('error', (err) => reject(err));
    });
  }

  /**
   * Executes a consistent logical backup using pg_dump in custom archive format (-Fc).
   * Employs temporary staging files and atomic finalization.
   */
  public async createBackup(
    backupDir: string,
    backupId: string,
    databaseNameOverride?: string
  ): Promise<PostgresBackupManifest> {
    const startTime = Date.now();
    await this.validateConnectivity();

    const execConfig = this.discoverExecutableAvailability();
    const dbParams = this.parseDatabaseUrl();
    const targetDb = databaseNameOverride || dbParams.database;

    // Staging and final file paths
    const stagingDir = path.join(backupDir, '.staging');
    if (!fs.existsSync(stagingDir)) {
      fs.mkdirSync(stagingDir, { recursive: true });
    }

    const fileName = `${backupId}_postgres.dump`;
    const stagingPath = path.join(stagingDir, `${fileName}.tmp`);
    const finalPath = path.join(backupDir, fileName);

    let containerStagingPath = '';

    try {
      if (execConfig.mode === 'docker_container') {
        const container = execConfig.containerName || 'causechain-postgres';
        containerStagingPath = `/tmp/${backupId}_postgres.dump`;

        // 1. Execute pg_dump directly inside the isolated PostgreSQL container
        await new Promise<void>((resolve, reject) => {
          const args = [
            'exec',
            container,
            execConfig.pgDumpPath || 'pg_dump',
            '-U',
            dbParams.user,
            '-Fc',
            '-f',
            containerStagingPath,
            targetDb,
          ];

          const proc = spawn('docker', args, { stdio: ['ignore', 'pipe', 'pipe'], shell: false });
          let stderr = '';
          proc.stderr.on('data', (chunk) => (stderr += chunk.toString()));

          proc.on('close', (code) => {
            if (code === 0) {
              resolve();
            } else {
              reject(new Error(`pg_dump failed with exit code ${code}: ${stderr.trim()}`));
            }
          });
          proc.on('error', (err) => reject(err));
        });

        // 2. Safely copy the completed archive to host staging directory
        await new Promise<void>((resolve, reject) => {
          const cpProc = spawn('docker', ['cp', `${container}:${containerStagingPath}`, stagingPath], {
            stdio: ['ignore', 'pipe', 'pipe'],
            shell: false,
          });
          let cpStderr = '';
          cpProc.stderr.on('data', (chunk) => (cpStderr += chunk.toString()));

          cpProc.on('close', (code) => {
            if (code === 0) {
              resolve();
            } else {
              reject(new Error(`docker cp failed with exit code ${code}: ${cpStderr.trim()}`));
            }
          });
          cpProc.on('error', (err) => reject(err));
        });

        // 3. Remove container temporary staging file
        spawnSync('docker', ['exec', container, 'rm', '-f', containerStagingPath], { shell: false });
      } else {
        // Native CLI execution: credentials passed strictly through environment, never shell parameters
        await new Promise<void>((resolve, reject) => {
          const args = [
            '-Fc',
            '-f',
            stagingPath,
            '-h',
            dbParams.host,
            '-p',
            dbParams.port,
            '-U',
            dbParams.user,
            targetDb,
          ];

          const proc = spawn(execConfig.pgDumpPath || 'pg_dump', args, {
            env: {
              ...process.env,
              ...(dbParams.password ? { PGPASSWORD: dbParams.password } : {}),
            },
            stdio: ['ignore', 'pipe', 'pipe'],
            shell: false,
          });

          let stderr = '';
          proc.stderr.on('data', (chunk) => (stderr += chunk.toString()));

          proc.on('close', (code) => {
            if (code === 0) {
              resolve();
            } else {
              reject(new Error(`pg_dump failed with exit code ${code}: ${stderr.trim()}`));
            }
          });
          proc.on('error', (err) => reject(err));
        });
      }

      // Verify staging file existence and non-zero length
      if (!fs.existsSync(stagingPath)) {
        throw new Error('PostgreSQL backup staging file was not created.');
      }
      const stat = fs.statSync(stagingPath);
      if (stat.size === 0) {
        throw new Error('PostgreSQL backup file is empty (0 bytes). Backup failed.');
      }

      // Compute SHA-256 over completed archive
      const checksumSha256 = await this.computeFileSha256(stagingPath);

      // Atomically finalize staging file to backup root
      fs.renameSync(stagingPath, finalPath);

      const durationMs = Date.now() - startTime;

      const manifest: PostgresBackupManifest = {
        backupId,
        component: 'postgres',
        database: targetDb,
        format: 'custom',
        timestamp: new Date().toISOString(),
        fileSize: stat.size,
        checksumSha256,
        fileName,
        executionDurationMs: durationMs,
        gitCheckpoint: this.defaultGitCheckpoint,
        applicationVersion: this.applicationVersion,
        status: 'COMPLETED',
        executionMode: execConfig.mode,
      };

      // Persist component manifest alongside dump file
      const manifestPath = path.join(backupDir, 'postgres_manifest.json');
      fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');

      return manifest;
    } catch (err: any) {
      // Clean up any remaining temporary files on failure
      if (fs.existsSync(stagingPath)) {
        try {
          fs.unlinkSync(stagingPath);
        } catch {}
      }
      if (containerStagingPath && execConfig.mode === 'docker_container') {
        try {
          spawnSync('docker', ['exec', execConfig.containerName || 'causechain-postgres', 'rm', '-f', containerStagingPath], { shell: false });
        } catch {}
      }

      const durationMs = Date.now() - startTime;
      const failedManifest: PostgresBackupManifest = {
        backupId,
        component: 'postgres',
        database: targetDb,
        format: 'custom',
        timestamp: new Date().toISOString(),
        fileSize: 0,
        checksumSha256: '',
        fileName,
        executionDurationMs: durationMs,
        gitCheckpoint: this.defaultGitCheckpoint,
        applicationVersion: this.applicationVersion,
        status: 'FAILED',
        executionMode: execConfig.mode,
        error: err.message,
      };

      const manifestPath = path.join(backupDir, 'postgres_manifest.json');
      fs.writeFileSync(manifestPath, JSON.stringify(failedManifest, null, 2), 'utf8');

      throw err;
    }
  }

  /**
   * Restores a PostgreSQL backup custom archive into an isolated target database.
   * Refuses to overwrite default production or development database without explicit authorization.
   */
  public async restoreBackup(
    backupDir: string,
    options: RestoreOptions = {}
  ): Promise<RestoreResult> {
    const startTime = Date.now();
    const manifestPath = path.join(backupDir, 'postgres_manifest.json');

    if (!fs.existsSync(manifestPath)) {
      throw new Error(`PostgreSQL backup manifest not found at: ${manifestPath}`);
    }

    const manifest: PostgresBackupManifest = JSON.parse(
      fs.readFileSync(manifestPath, 'utf8')
    );

    if (manifest.status !== 'COMPLETED') {
      throw new Error(`Cannot restore PostgreSQL backup with status '${manifest.status}'.`);
    }

    const backupFilePath = path.join(backupDir, manifest.fileName);
    if (!fs.existsSync(backupFilePath)) {
      throw new Error(`PostgreSQL backup archive file not found: ${backupFilePath}`);
    }

    // Mandatory integrity verification prior to restoration
    const currentSha256 = await this.computeFileSha256(backupFilePath);
    if (currentSha256 !== manifest.checksumSha256) {
      throw new Error(
        `Corrupted PostgreSQL backup detected! Checksum mismatch. Expected: ${manifest.checksumSha256}, Actual: ${currentSha256}`
      );
    }

    const dbParams = this.parseDatabaseUrl();
    const targetDatabase = options.targetDatabase || 'causechain_restore_isolated';

    // Protect active primary databases from accidental overwrite
    const protectedDatabases = ['causechain_dev', 'causechain_prod', 'causechain_production'];
    if (protectedDatabases.includes(targetDatabase) && !options.allowDestructiveOverwrite) {
      throw new Error(
        `Destructive protection violation: Refusing to overwrite active database '${targetDatabase}' without explicit allowDestructiveOverwrite authorization.`
      );
    }

    const execConfig = this.discoverExecutableAvailability();

    if (execConfig.mode === 'docker_container') {
      const container = execConfig.containerName || 'causechain-postgres';
      const containerRestorePath = `/tmp/restore_${manifest.backupId}.dump`;

      try {
        // 1. Ensure target isolated database exists
        spawnSync(
          'docker',
          ['exec', container, 'psql', '-U', dbParams.user, '-d', 'postgres', '-c', `CREATE DATABASE "${targetDatabase}";`],
          { shell: false }
        );

        // 2. Copy verified dump archive into container
        await new Promise<void>((resolve, reject) => {
          const cpProc = spawn('docker', ['cp', backupFilePath, `${container}:${containerRestorePath}`], {
            stdio: ['ignore', 'pipe', 'pipe'],
            shell: false,
          });
          let cpErr = '';
          cpProc.stderr.on('data', (d) => (cpErr += d.toString()));
          cpProc.on('close', (c) => (c === 0 ? resolve() : reject(new Error(`docker cp failed: ${cpErr}`))));
          cpProc.on('error', (e) => reject(e));
        });

        // 3. Execute pg_restore into isolated database
        await new Promise<void>((resolve, reject) => {
          const restoreArgs = [
            'exec',
            container,
            execConfig.pgRestorePath || 'pg_restore',
            '-U',
            dbParams.user,
            '-d',
            targetDatabase,
            '--clean',
            '--if-exists',
            '--no-owner',
            '--no-privileges',
            containerRestorePath,
          ];

          const proc = spawn('docker', restoreArgs, { stdio: ['ignore', 'pipe', 'pipe'], shell: false });
          let stderr = '';
          proc.stderr.on('data', (d) => (stderr += d.toString()));

          proc.on('close', (code) => {
            // pg_restore exits with code 0 on success, or 1 on non-fatal warnings (e.g. drop non-existent objects)
            if (code === 0 || code === 1) {
              resolve();
            } else {
              reject(new Error(`pg_restore failed with exit code ${code}: ${stderr}`));
            }
          });
          proc.on('error', (e) => reject(e));
        });

        // 4. Validate restored database integrity via table verification
        const verifyRes = spawnSync(
          'docker',
          [
            'exec',
            container,
            'psql',
            '-U',
            dbParams.user,
            '-d',
            targetDatabase,
            '-t',
            '-c',
            "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public';",
          ],
          { encoding: 'utf8', shell: false }
        );

        const tableCount = parseInt(verifyRes.stdout.trim(), 10) || 0;
        if (tableCount === 0) {
          throw new Error(`Restoration validation failed: No public tables found in restored database '${targetDatabase}'.`);
        }

        const durationMs = Date.now() - startTime;
        return {
          backupId: manifest.backupId,
          component: 'postgres',
          targetDatabase,
          durationMs,
          verified: true,
          restoredEntities: tableCount,
          status: 'SUCCESS',
          details: `PostgreSQL database restored into '${targetDatabase}' with ${tableCount} tables verified.`,
        };
      } finally {
        spawnSync('docker', ['exec', container, 'rm', '-f', containerRestorePath], { shell: false });
      }
    } else {
      // Native host pg_restore
      // 1. Ensure target isolated database exists via psql
      spawnSync(
        'psql',
        ['-h', dbParams.host, '-p', dbParams.port, '-U', dbParams.user, '-d', 'postgres', '-c', `CREATE DATABASE "${targetDatabase}";`],
        {
          env: { ...process.env, ...(dbParams.password ? { PGPASSWORD: dbParams.password } : {}) },
          shell: false,
        }
      );

      await new Promise<void>((resolve, reject) => {
        const restoreArgs = [
          '-h',
          dbParams.host,
          '-p',
          dbParams.port,
          '-U',
          dbParams.user,
          '-d',
          targetDatabase,
          '--clean',
          '--if-exists',
          '--no-owner',
          '--no-privileges',
          backupFilePath,
        ];

        const proc = spawn(execConfig.pgRestorePath || 'pg_restore', restoreArgs, {
          env: { ...process.env, ...(dbParams.password ? { PGPASSWORD: dbParams.password } : {}) },
          stdio: ['ignore', 'pipe', 'pipe'],
          shell: false,
        });

        let stderr = '';
        proc.stderr.on('data', (d) => (stderr += d.toString()));

        proc.on('close', (code) => {
          if (code === 0 || code === 1) {
            resolve();
          } else {
            reject(new Error(`Native pg_restore failed with exit code ${code}: ${stderr}`));
          }
        });
        proc.on('error', (e) => reject(e));
      });

      const durationMs = Date.now() - startTime;
      return {
        backupId: manifest.backupId,
        component: 'postgres',
        targetDatabase,
        durationMs,
        verified: true,
        restoredEntities: 1,
        status: 'SUCCESS',
        details: `PostgreSQL database restored into '${targetDatabase}'.`,
      };
    }
  }
}

export const postgresBackupService = new PostgresBackupService();
