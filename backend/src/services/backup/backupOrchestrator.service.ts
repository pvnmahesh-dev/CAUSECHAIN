import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { PostgresBackupService, postgresBackupService } from './postgresBackup.service';
import { MongoBackupService, mongoBackupService } from './mongoBackup.service';
import { EvidenceFileBackupService, evidenceFileBackupService } from './evidenceBackup.service';
import { BackupRetentionService, backupRetentionService } from './retention.service';
import {
  FullSystemBackupManifest,
  RestoreOptions,
  RestoreResult,
  RetentionPolicy,
} from './types';

export interface BackupOrchestratorOptions {
  rootDir?: string;
  retentionPolicy?: Partial<RetentionPolicy>;
  postgresService?: PostgresBackupService;
  mongoService?: MongoBackupService;
  evidenceService?: EvidenceFileBackupService;
  retentionService?: BackupRetentionService;
}

/**
 * Computes a deterministic SHA-256 hash of any JSON-serializable structure by sorting all object keys recursively.
 * Guarantees that any field change anywhere in a component manifest produces a divergent digest.
 */
export function canonicalJsonSha256(obj: any): string {
  if (obj === undefined || obj === null) return 'none';
  const canonicalize = (val: any): string => {
    if (val === null || typeof val !== 'object') {
      return JSON.stringify(val);
    }
    if (Array.isArray(val)) {
      return '[' + val.map(canonicalize).join(',') + ']';
    }
    const validKeys = Object.keys(val).filter((k) => val[k] !== undefined).sort();
    return '{' + validKeys.map((k) => JSON.stringify(k) + ':' + canonicalize(val[k])).join(',') + '}';
  };
  return crypto.createHash('sha256').update(canonicalize(obj)).digest('hex');
}

export class BackupOrchestratorService {
  private isJobInProgress = false;
  private readonly defaultRootDir: string;
  private readonly gitCheckpoint = 'ab314ed';
  private readonly appVersion = '0.1.0';

  private readonly postgresService: PostgresBackupService;
  private readonly mongoService: MongoBackupService;
  private readonly evidenceService: EvidenceFileBackupService;
  private readonly retentionService: BackupRetentionService;

  constructor(options: BackupOrchestratorOptions = {}) {
    this.defaultRootDir = options.rootDir || path.resolve(process.cwd(), 'backups');
    this.postgresService = options.postgresService || postgresBackupService;
    this.mongoService = options.mongoService || mongoBackupService;
    this.evidenceService = options.evidenceService || evidenceFileBackupService;
    this.retentionService = options.retentionService || backupRetentionService;

    if (!fs.existsSync(this.defaultRootDir)) {
      fs.mkdirSync(this.defaultRootDir, { recursive: true });
    }
  }

  public isBackupInProgress(): boolean {
    return this.isJobInProgress;
  }

  public getRootDir(): string {
    return this.defaultRootDir;
  }

  /**
   * Computes an HMAC-SHA256 signature over the comprehensive canonical representation of a full system manifest.
   * Authenticates backup ID, timestamp, application version, git checkpoint, consistency model, total size,
   * component backup IDs, filenames, formats, databases, component SHA-256 digests, and complete component manifest hashes.
   */
  public computeManifestHmac(manifest: FullSystemBackupManifest, key: string): string {
    const canonicalPayload = [
      manifest.backupId,
      manifest.timestamp,
      manifest.application,
      manifest.version,
      manifest.gitCheckpoint,
      manifest.consistencyModel,
      String(manifest.totalSizeBytes),
      // PostgreSQL component metadata & complete manifest hash
      manifest.components.postgres?.backupId || 'none',
      manifest.components.postgres?.fileName || 'none',
      manifest.components.postgres?.format || 'none',
      manifest.components.postgres?.database || 'none',
      manifest.components.postgres?.checksumSha256 || 'none',
      canonicalJsonSha256(manifest.components.postgres),
      // MongoDB component metadata & complete manifest hash
      manifest.components.mongodb?.backupId || 'none',
      manifest.components.mongodb?.fileName || 'none',
      manifest.components.mongodb?.format || 'none',
      manifest.components.mongodb?.database || 'none',
      manifest.components.mongodb?.serializationFormat || 'none',
      manifest.components.mongodb?.checksumSha256 || 'none',
      canonicalJsonSha256(manifest.components.mongodb),
      // Evidence component metadata & complete manifest hash
      manifest.components.evidence?.backupId || 'none',
      manifest.components.evidence?.fileName || 'none',
      manifest.components.evidence?.checksumSha256 || 'none',
      String(manifest.components.evidence?.totalFiles ?? 'none'),
      String(manifest.components.evidence?.totalSizeBytes ?? 'none'),
      canonicalJsonSha256(manifest.components.evidence),
    ].join('|');
    return crypto.createHmac('sha256', key).update(canonicalPayload).digest('hex');
  }

  /**
   * Executes a coordinated full-system backup across PostgreSQL, MongoDB, and Evidence storage.
   * Tracks 7 distinct phases and generates a linked top-level manifest.
   */
  public async executeFullBackup(
    customRootDir?: string,
    options: { hmacKey?: string } = {}
  ): Promise<FullSystemBackupManifest> {
    if (this.isJobInProgress) {
      throw new Error('Concurrent backup rejected: A backup operation is already actively in progress.');
    }

    this.isJobInProgress = true;
    const startTime = Date.now();
    const rootDir = customRootDir || this.defaultRootDir;

    const timestampStr = new Date().toISOString().replace(/[:.]/g, '-');
    const nonce = crypto.randomBytes(4).toString('hex');
    const backupId = `cc_backup_${timestampStr}_${nonce}`;
    const backupDir = path.join(rootDir, backupId);

    fs.mkdirSync(backupDir, { recursive: true });
    this.retentionService.lockBackup(backupId);

    const fullManifest: FullSystemBackupManifest = {
      backupId,
      timestamp: new Date().toISOString(),
      application: 'CAUSECHAIN',
      version: this.appVersion,
      gitCheckpoint: this.defaultCheckpoint(),
      status: 'IN_PROGRESS',
      durationMs: 0,
      totalSizeBytes: 0,
      backupDirectory: backupDir,
      components: {},
      consistencyModel: 'COORDINATED_SEQUENTIAL_SNAPSHOT',
      verification: { valid: false },
    };

    try {
      // Phase 1: PostgreSQL Logical Custom Archive Backup
      const pgManifest = await this.postgresService.createBackup(backupDir, backupId);
      fullManifest.components.postgres = pgManifest;

      // Phase 2: MongoDB Collection Archive Backup
      const mongoManifest = await this.mongoService.createBackup(backupDir, backupId);
      fullManifest.components.mongodb = mongoManifest;

      // Phase 3: Physical Evidence Files Backup
      const evidenceManifest = await this.evidenceService.createBackup(backupDir, backupId);
      fullManifest.components.evidence = evidenceManifest;

      // Phase 4: Finalize Top-Level Manifest & Compute Aggregate Metrics
      const totalSize =
        (pgManifest.fileSize || 0) +
        (mongoManifest.fileSize || 0) +
        (evidenceManifest.totalSizeBytes || 0);

      const durationMs = Date.now() - startTime;
      fullManifest.durationMs = durationMs;
      fullManifest.totalSizeBytes = totalSize;
      fullManifest.status = 'COMPLETED';

      // Phase 5: Attach cryptographic HMAC signature if signing key is configured
      const signingKey = options.hmacKey || process.env.BACKUP_HMAC_SECRET;
      if (signingKey) {
        fullManifest.signature = {
          algorithm: 'HMAC-SHA256',
          signature: this.computeManifestHmac(fullManifest, signingKey),
          signedAt: new Date().toISOString(),
        };
      }

      // Phase 6: Persist initial completed full system manifest prior to integrity verification
      const manifestPath = path.join(backupDir, 'full_system_manifest.json');
      fs.writeFileSync(manifestPath, JSON.stringify(fullManifest, null, 2), 'utf8');

      // Phase 7: Verification of Component Manifest Integrity
      const verifyRes = await this.verifyBackupIntegrity(backupDir, {
        hmacKey: signingKey,
        requireSignature: Boolean(signingKey),
      });
      fullManifest.verification = {
        verifiedAt: new Date().toISOString(),
        valid: verifyRes.valid,
        details: verifyRes.details,
      };

      if (!verifyRes.valid) {
        fullManifest.status = 'CORRUPTED';
        fs.writeFileSync(manifestPath, JSON.stringify(fullManifest, null, 2), 'utf8');
        throw new Error(`Backup verification failed: ${verifyRes.details}`);
      }

      // Finalize full system manifest with verification confirmation
      fs.writeFileSync(manifestPath, JSON.stringify(fullManifest, null, 2), 'utf8');

      // Phase 6: Apply Retention Policies
      this.retentionService.applyRetention({
        rootDir,
        maxCount: parseInt(process.env.BACKUP_RETENTION_COUNT || '7', 10),
        maxAgeDays: parseInt(process.env.BACKUP_RETENTION_DAYS || '30', 10),
      });

      return fullManifest;
    } catch (err: any) {
      fullManifest.status = 'FAILED';
      fullManifest.error = err.message;
      fullManifest.durationMs = Date.now() - startTime;

      // Preserve partial artifacts with explicit failure status for forensic review
      const manifestPath = path.join(backupDir, 'full_system_manifest.json');
      fs.writeFileSync(manifestPath, JSON.stringify(fullManifest, null, 2), 'utf8');

      throw err;
    } finally {
      this.retentionService.unlockBackup(backupId);
      this.isJobInProgress = false;
    }
  }

  /**
   * Verifies SHA-256 checksums, component manifests, and HMAC authenticity across all backup components.
   */
  public async verifyBackupIntegrity(
    backupDir: string,
    options: { hmacKey?: string; requireSignature?: boolean } = {}
  ): Promise<{ valid: boolean; details: string; signatureValid?: boolean }> {
    const manifestPath = path.join(backupDir, 'full_system_manifest.json');
    if (!fs.existsSync(manifestPath)) {
      return { valid: false, details: 'Missing full_system_manifest.json' };
    }

    try {
      const manifest: FullSystemBackupManifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

      // 1. Cryptographic HMAC authenticity verification
      const signingKey = options.hmacKey || process.env.BACKUP_HMAC_SECRET;
      if (manifest.signature || options.requireSignature) {
        if (!manifest.signature) {
          return {
            valid: false,
            details: 'Manifest authenticity verification failed: Backup manifest lacks required HMAC signature.',
            signatureValid: false,
          };
        }
        if (!signingKey) {
          return {
            valid: false,
            details: 'Manifest authenticity verification failed: Missing HMAC key (BACKUP_HMAC_SECRET not configured).',
            signatureValid: false,
          };
        }
        if (manifest.signature.algorithm !== 'HMAC-SHA256') {
          return {
            valid: false,
            details: `Manifest authenticity verification failed: Unsupported signature algorithm '${manifest.signature.algorithm}'.`,
            signatureValid: false,
          };
        }
        const expectedHmac = this.computeManifestHmac(manifest, signingKey);
        const sigBuf = Buffer.from(manifest.signature.signature, 'hex');
        const expectedBuf = Buffer.from(expectedHmac, 'hex');
        if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
          return {
            valid: false,
            details: 'Manifest authenticity verification failed: HMAC signature does not match canonical manifest (tampering or invalid key).',
            signatureValid: false,
          };
        }
      }

      // 2. Verify PostgreSQL component
      if (manifest.components.postgres) {
        if (manifest.components.postgres.backupId !== manifest.backupId) {
          return {
            valid: false,
            details: `PostgreSQL component manifest backupId mismatch! Root: ${manifest.backupId}, Component: ${manifest.components.postgres.backupId}`,
          };
        }
        const pgFile = path.join(backupDir, manifest.components.postgres.fileName);
        if (!fs.existsSync(pgFile)) {
          return { valid: false, details: `PostgreSQL dump file missing: ${manifest.components.postgres.fileName}` };
        }
        const pgSha = await this.computeFileSha256(pgFile);
        if (pgSha !== manifest.components.postgres.checksumSha256) {
          return { valid: false, details: `PostgreSQL SHA-256 mismatch! Expected: ${manifest.components.postgres.checksumSha256}, Got: ${pgSha}` };
        }

        const pgManifestFile = path.join(backupDir, 'postgres_manifest.json');
        if (!fs.existsSync(pgManifestFile)) {
          return { valid: false, details: 'PostgreSQL component manifest missing from disk: postgres_manifest.json' };
        }
        const diskPg = JSON.parse(fs.readFileSync(pgManifestFile, 'utf8'));
        if (canonicalJsonSha256(diskPg) !== canonicalJsonSha256(manifest.components.postgres)) {
          return { valid: false, details: 'PostgreSQL on-disk manifest diverges from authenticated full_system_manifest (tampering detected)' };
        }
      }

      // 3. Verify MongoDB component
      if (manifest.components.mongodb) {
        if (manifest.components.mongodb.backupId !== manifest.backupId) {
          return {
            valid: false,
            details: `MongoDB component manifest backupId mismatch! Root: ${manifest.backupId}, Component: ${manifest.components.mongodb.backupId}`,
          };
        }
        const mongoFile = path.join(backupDir, manifest.components.mongodb.fileName);
        if (!fs.existsSync(mongoFile)) {
          return { valid: false, details: `MongoDB archive file missing: ${manifest.components.mongodb.fileName}` };
        }
        const mongoSha = await this.computeFileSha256(mongoFile);
        if (mongoSha !== manifest.components.mongodb.checksumSha256) {
          return { valid: false, details: `MongoDB SHA-256 mismatch! Expected: ${manifest.components.mongodb.checksumSha256}, Got: ${mongoSha}` };
        }

        const mongoManifestFile = path.join(backupDir, 'mongo_manifest.json');
        if (!fs.existsSync(mongoManifestFile)) {
          return { valid: false, details: 'MongoDB component manifest missing from disk: mongo_manifest.json' };
        }
        const diskMongo = JSON.parse(fs.readFileSync(mongoManifestFile, 'utf8'));
        if (canonicalJsonSha256(diskMongo) !== canonicalJsonSha256(manifest.components.mongodb)) {
          return { valid: false, details: 'MongoDB on-disk manifest diverges from authenticated full_system_manifest (tampering detected)' };
        }
      }

      // 4. Verify Evidence component
      if (manifest.components.evidence) {
        const evManifestFile = path.join(backupDir, 'evidence_manifest.json');
        if (!fs.existsSync(evManifestFile)) {
          return { valid: false, details: 'Evidence component manifest missing from disk: evidence_manifest.json' };
        }
        const diskEv = JSON.parse(fs.readFileSync(evManifestFile, 'utf8'));
        if (canonicalJsonSha256(diskEv) !== canonicalJsonSha256(manifest.components.evidence)) {
          return { valid: false, details: 'Evidence on-disk manifest diverges from authenticated full_system_manifest (tampering detected)' };
        }

        for (const item of manifest.components.evidence.files) {
          const evFile = path.join(backupDir, item.relativeBackupPath);
          if (!fs.existsSync(evFile)) {
            return { valid: false, details: `Evidence file missing from payload: ${item.relativeBackupPath}` };
          }
          const evSha = await this.computeFileSha256(evFile);
          if (evSha !== item.checksumSha256) {
            return { valid: false, details: `Evidence file SHA-256 mismatch for ${item.relativeBackupPath}` };
          }
        }
      }

      return {
        valid: true,
        details: 'All component manifests and SHA-256 checksums verified successfully.',
        signatureValid: Boolean(manifest.signature),
      };
    } catch (err: any) {
      return { valid: false, details: `Verification exception: ${err.message}` };
    }
  }

  /**
   * Restores all components of a full backup into isolated target environments.
   */
  public async restoreFullBackup(
    backupDir: string,
    options: RestoreOptions = {}
  ): Promise<{
    backupId: string;
    postgres: RestoreResult;
    mongodb: RestoreResult;
    evidence: RestoreResult;
    status: 'SUCCESS' | 'FAILED';
  }> {
    const manifestPath = path.join(backupDir, 'full_system_manifest.json');
    if (!fs.existsSync(manifestPath)) {
      throw new Error(`Full system backup manifest not found at: ${manifestPath}`);
    }

    const manifest: FullSystemBackupManifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    if (manifest.status !== 'COMPLETED') {
      throw new Error(`Cannot restore backup with status '${manifest.status}'.`);
    }

    // 1. Mandatory Pre-Restoration Verification
    const integrity = await this.verifyBackupIntegrity(backupDir, {
      hmacKey: options.hmacKey || process.env.BACKUP_HMAC_SECRET,
      requireSignature: options.requireSignature,
    });
    if (!integrity.valid) {
      throw new Error(`Pre-restoration verification failed: ${integrity.details}`);
    }

    const isolatedPg = options.targetDatabase || 'causechain_restore_isolated_pg';
    const isolatedMongo = `${options.targetDatabase || 'causechain_restore_isolated'}_mongo`;
    const isolatedStorage = options.targetStorageRoot || path.join(this.defaultRootDir, '.isolated_evidence_restore');

    // 2. Restore PostgreSQL
    const pgRes = await this.postgresService.restoreBackup(backupDir, {
      ...options,
      targetDatabase: isolatedPg,
    });

    // 3. Restore MongoDB
    const mongoRes = await this.mongoService.restoreBackup(backupDir, {
      ...options,
      targetDatabase: isolatedMongo,
    });

    // 4. Restore Evidence Files
    const evRes = await this.evidenceService.restoreBackup(backupDir, {
      ...options,
      targetStorageRoot: isolatedStorage,
    });

    return {
      backupId: manifest.backupId,
      postgres: pgRes,
      mongodb: mongoRes,
      evidence: evRes,
      status: pgRes.status === 'SUCCESS' && mongoRes.status === 'SUCCESS' && evRes.status === 'SUCCESS'
        ? 'SUCCESS'
        : 'FAILED',
    };
  }

  /**
   * Lists all existing backups sorted chronologically.
   */
  public listBackups(customRootDir?: string): FullSystemBackupManifest[] {
    const rootDir = customRootDir || this.defaultRootDir;
    if (!fs.existsSync(rootDir)) return [];

    const entries = fs.readdirSync(rootDir, { withFileTypes: true });
    const results: FullSystemBackupManifest[] = [];

    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const manifestPath = path.join(rootDir, entry.name, 'full_system_manifest.json');
      if (fs.existsSync(manifestPath)) {
        try {
          const manifest: FullSystemBackupManifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
          results.push(manifest);
        } catch { }
      }
    }

    results.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
    return results;
  }

  private defaultCheckpoint(): string {
    return this.gitCheckpoint;
  }

  private async computeFileSha256(filePath: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const hash = crypto.createHash('sha256');
      const stream = fs.createReadStream(filePath);
      stream.on('data', (d) => hash.update(d));
      stream.on('end', () => resolve(hash.digest('hex').toLowerCase()));
      stream.on('error', (e) => reject(e));
    });
  }
}

export const backupOrchestratorService = new BackupOrchestratorService();