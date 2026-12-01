/**
 * CAUSECHAIN: DURABLE R2 ORPHAN RECOVERY SUBSYSTEM
 *
 * Replaces the in-memory process-local orphan journal with durable PostgreSQL-backed
 * recovery tracking. Survives process crashes, container restarts, and redeployments.
 *
 * Invariants:
 * 1. Monotonically increasing fencing tokens on every claim prevent split-brain workers.
 * 2. Stale worker leases expire automatically after leaseDurationMs.
 * 3. Valid evidence protection: an object is NEVER deleted if referenced in PostgreSQL or MongoDB.
 * 4. Permanent checksum inconsistencies transition to QUARANTINED, not silent deletion.
 * 5. Safe non-database in-memory double provided for deterministic testing.
 */

import crypto from 'crypto';
import { Readable } from 'stream';
import { ICloudStorageAdapter } from './fileStorage.interface';
import { logger } from '../../utils/logger';

export type OrphanObjectStatus =
  | 'DETECTED'
  | 'CLAIMED'
  | 'RECONCILING'
  | 'RESOLVED'
  | 'RETRY_PENDING'
  | 'QUARANTINED';

export interface DurableOrphanRecord {
  id: string;
  provider: string;
  bucket: string;
  objectKey: string;
  projectId?: string;
  evidenceId?: string;
  expectedSha256: string;
  actualSha256?: string;
  objectSizeBytes: number;
  status: OrphanObjectStatus;
  detectedAt: Date;
  lastAttemptAt?: Date;
  nextAttemptAt?: Date;
  attemptCount: number;
  leaseOwner?: string;
  leaseExpiresAt?: Date;
  fencingToken: number;
  lastErrorCode?: string;
  lastErrorMessage?: string;
  resolvedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateDurableOrphanInput {
  provider?: string;
  bucket: string;
  objectKey: string;
  projectId?: string;
  evidenceId?: string;
  expectedSha256: string;
  objectSizeBytes?: number;
  reason?: string;
}

export class StaleFencingTokenError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StaleFencingTokenError';
  }
}

export interface IDurableOrphanStore {
  recordOrphan(input: CreateDurableOrphanInput): Promise<DurableOrphanRecord>;
  claimOrphans(workerId: string, limit: number, leaseDurationMs: number): Promise<DurableOrphanRecord[]>;
  advanceState(
    recordId: string,
    workerId: string,
    fencingToken: number,
    newState: OrphanObjectStatus,
    errorDetails?: { code?: string; message?: string }
  ): Promise<boolean>;
  findById(id: string): Promise<DurableOrphanRecord | null>;
  findByKey(provider: string, bucket: string, objectKey: string): Promise<DurableOrphanRecord | null>;
  getAll(): Promise<DurableOrphanRecord[]>;
}

/**
 * In-memory test double and fallback implementing IDurableOrphanStore with
 * full atomic concurrency semantics, fencing token generation, and lease timeouts.
 */
export class InMemoryDurableOrphanStore implements IDurableOrphanStore {
  private records: Map<string, DurableOrphanRecord> = new Map(); // key = provider:bucket:objectKey

  async recordOrphan(input: CreateDurableOrphanInput): Promise<DurableOrphanRecord> {
    const provider = input.provider || 'r2';
    const compositeKey = `${provider}:${input.bucket}:${input.objectKey}`;
    const now = new Date();

    const existing = this.records.get(compositeKey);
    if (existing) {
      if (existing.status === 'RESOLVED') {
        // Re-detecting resolved object: reset to DETECTED with incremented attempt
        existing.status = 'DETECTED';
        existing.detectedAt = now;
        existing.attemptCount += 1;
        existing.updatedAt = now;
      }
      return existing;
    }

    const record: DurableOrphanRecord = {
      id: crypto.randomUUID(),
      provider,
      bucket: input.bucket,
      objectKey: input.objectKey,
      projectId: input.projectId,
      evidenceId: input.evidenceId,
      expectedSha256: input.expectedSha256.toLowerCase().trim(),
      objectSizeBytes: input.objectSizeBytes || 0,
      status: 'DETECTED',
      detectedAt: now,
      attemptCount: 0,
      fencingToken: 1,
      lastErrorMessage: input.reason,
      createdAt: now,
      updatedAt: now,
    };

    this.records.set(compositeKey, record);
    return record;
  }

  async claimOrphans(workerId: string, limit = 10, leaseDurationMs = 30000): Promise<DurableOrphanRecord[]> {
    const now = new Date();
    const claimed: DurableOrphanRecord[] = [];

    for (const record of this.records.values()) {
      if (claimed.length >= limit) break;

      const isEligible =
        (record.status === 'DETECTED' || record.status === 'RETRY_PENDING') &&
        (!record.nextAttemptAt || record.nextAttemptAt <= now);

      const isExpiredLease =
        (record.status === 'CLAIMED' || record.status === 'RECONCILING') &&
        record.leaseExpiresAt &&
        record.leaseExpiresAt <= now;

      if (isEligible || isExpiredLease) {
        record.status = 'CLAIMED';
        record.leaseOwner = workerId;
        record.leaseExpiresAt = new Date(now.getTime() + leaseDurationMs);
        record.fencingToken += 1; // Monotonically increment fencing token on every claim
        record.lastAttemptAt = now;
        record.attemptCount += 1;
        record.updatedAt = now;
        claimed.push({ ...record });
      }
    }

    return claimed;
  }

  async advanceState(
    recordId: string,
    workerId: string,
    fencingToken: number,
    newState: OrphanObjectStatus,
    errorDetails?: { code?: string; message?: string }
  ): Promise<boolean> {
    const now = new Date();
    for (const record of this.records.values()) {
      if (record.id === recordId) {
        // Enforce fencing token check: Stale worker claims are strictly rejected
        if (record.fencingToken !== fencingToken) {
          throw new StaleFencingTokenError(
            `Fencing token mismatch for orphan '${recordId}': expected ${record.fencingToken}, got ${fencingToken}`
          );
        }

        if (record.leaseOwner !== workerId) {
          throw new StaleFencingTokenError(
            `Lease owner mismatch for orphan '${recordId}': held by '${record.leaseOwner}', claimed by '${workerId}'`
          );
        }

        record.status = newState;
        record.updatedAt = now;

        if (newState === 'RESOLVED') {
          record.resolvedAt = now;
          record.leaseOwner = undefined;
          record.leaseExpiresAt = undefined;
        } else if (newState === 'RETRY_PENDING') {
          // Exponential backoff: base 5s * 2^attempts, max 1 hour
          const backoffSec = Math.min(3600, 5 * Math.pow(2, Math.min(record.attemptCount, 10)));
          record.nextAttemptAt = new Date(now.getTime() + backoffSec * 1000);
          record.leaseOwner = undefined;
          record.leaseExpiresAt = undefined;
        } else if (newState === 'QUARANTINED') {
          record.leaseOwner = undefined;
          record.leaseExpiresAt = undefined;
        }

        if (errorDetails) {
          record.lastErrorCode = errorDetails.code;
          record.lastErrorMessage = errorDetails.message;
        }

        return true;
      }
    }
    return false;
  }

  async findById(id: string): Promise<DurableOrphanRecord | null> {
    for (const r of this.records.values()) {
      if (r.id === id) return { ...r };
    }
    return null;
  }

  async findByKey(provider: string, bucket: string, objectKey: string): Promise<DurableOrphanRecord | null> {
    const composite = `${provider}:${bucket}:${objectKey}`;
    const r = this.records.get(composite);
    return r ? { ...r } : null;
  }

  async getAll(): Promise<DurableOrphanRecord[]> {
    return Array.from(this.records.values()).map((r) => ({ ...r }));
  }
}

export interface ReconcileOptions {
  workerId: string;
  batchSize?: number;
  leaseDurationMs?: number;
}

export interface ReconcileResult {
  processed: number;
  resolved: number;
  quarantined: number;
  retried: number;
  failed: number;
}

export class DurableOrphanRecoveryService {
  constructor(
    private readonly store: IDurableOrphanStore = new InMemoryDurableOrphanStore(),
    private readonly storageAdapter?: ICloudStorageAdapter
  ) { }

  public getStore(): IDurableOrphanStore {
    return this.store;
  }

  /**
   * Records a detected orphan object into durable storage.
   */
  async recordOrphan(input: CreateDurableOrphanInput): Promise<DurableOrphanRecord> {
    logger.warn(
      `[DurableOrphanRecovery] Recording orphan object: ${input.bucket}/${input.objectKey} (Expected: ${input.expectedSha256.substring(0, 16)}...)`
    );
    return this.store.recordOrphan(input);
  }

  /**
   * Executes a safe reconciliation sweep over pending orphan records.
   *
   * Security Invariant: Valid evidence protection.
   * If isReferencedInDb returns true, the object is immediately marked RESOLVED.
   * Active evidence is NEVER deleted.
   */
  async runReconciliationSweep(
    options: ReconcileOptions,
    isReferencedInDb: (checksumSha256: string, storagePath?: string) => Promise<boolean>
  ): Promise<ReconcileResult> {
    const { workerId, batchSize = 10, leaseDurationMs = 30000 } = options;
    const claimed = await this.store.claimOrphans(workerId, batchSize, leaseDurationMs);

    const result: ReconcileResult = {
      processed: claimed.length,
      resolved: 0,
      quarantined: 0,
      retried: 0,
      failed: 0,
    };

    for (const orphan of claimed) {
      try {
        // Step 1: Advance to RECONCILING
        await this.store.advanceState(orphan.id, workerId, orphan.fencingToken, 'RECONCILING');

        // Step 2: VALID EVIDENCE PROTECTION
        // Check if authoritative database (PostgreSQL or MongoDB) holds an active reference
        const isReferenced = await isReferencedInDb(orphan.expectedSha256, orphan.objectKey);
        if (isReferenced) {
          logger.info(
            `[DurableOrphanRecovery] Valid evidence protection: object '${orphan.objectKey}' is actively referenced in database. Marking RESOLVED.`
          );
          await this.store.advanceState(orphan.id, workerId, orphan.fencingToken, 'RESOLVED');
          result.resolved += 1;
          continue;
        }

        // Step 3: Inspect object on cloud storage adapter if provided
        if (this.storageAdapter) {
          const meta = await this.storageAdapter.headObject(orphan.objectKey);
          if (!meta) {
            // Object is already gone from cloud storage: mark RESOLVED
            await this.store.advanceState(orphan.id, workerId, orphan.fencingToken, 'RESOLVED');
            result.resolved += 1;
            continue;
          }

          // Verify SHA-256 integrity before touching the file
          const stream = await this.storageAdapter.getObjectStream(orphan.objectKey);
          const computedHash = await this.computeStreamSha256(stream);

          if (computedHash.toLowerCase() !== orphan.expectedSha256.toLowerCase()) {
            // Integrity mismatch: Do not delete! Move to QUARANTINED for forensic analysis
            logger.error(
              `[DurableOrphanRecovery] Checksum mismatch for orphan '${orphan.objectKey}'. Expected: ${orphan.expectedSha256}, Got: ${computedHash}. Quarantining.`
            );
            await this.store.advanceState(orphan.id, workerId, orphan.fencingToken, 'QUARANTINED', {
              code: 'CHECKSUM_MISMATCH',
              message: `Computed SHA-256 ${computedHash} does not match expected ${orphan.expectedSha256}`,
            });
            result.quarantined += 1;
            continue;
          }

          // Unreferenced and matching: Delete uncommitted staging or dangling artifact
          await this.storageAdapter.deleteObject(orphan.objectKey);
          await this.store.advanceState(orphan.id, workerId, orphan.fencingToken, 'RESOLVED');
          result.resolved += 1;
        } else {
          // Without storage adapter, mark resolved after database check confirms no dangling ref
          await this.store.advanceState(orphan.id, workerId, orphan.fencingToken, 'RESOLVED');
          result.resolved += 1;
        }
      } catch (err: any) {
        if (err instanceof StaleFencingTokenError) {
          logger.warn(`[DurableOrphanRecovery] Stale worker claim detected: ${err.message}`);
          result.failed += 1;
        } else {
          logger.error(`[DurableOrphanRecovery] Transient error reconciling '${orphan.objectKey}': ${err.message}`);
          await this.store.advanceState(orphan.id, workerId, orphan.fencingToken, 'RETRY_PENDING', {
            code: 'TRANSIENT_FAILURE',
            message: err.message,
          });
          result.retried += 1;
        }
      }
    }

    return result;
  }

  private async computeStreamSha256(stream: Readable): Promise<string> {
    const hash = crypto.createHash('sha256');
    for await (const chunk of stream) {
      hash.update(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
    }
    return hash.digest('hex');
  }
}

export { PrismaDurableOrphanStore } from './prismaDurableOrphanStore';