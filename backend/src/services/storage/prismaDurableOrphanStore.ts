/**
 * CAUSECHAIN: PRISMA-BACKED DURABLE ORPHAN STORAGE STORE
 *
 * Implements genuine PostgreSQL-backed orphan object persistence using Prisma.
 * Guarantees crash survival across process restarts, multi-worker concurrency safety
 * via row-level locks (FOR UPDATE SKIP LOCKED), monotonic fencing token increments,
 * and fail-closed stale token rejection.
 *
 * Security Invariants:
 * 1. Zero process-local Map reliance for production persistence.
 * 2. Atomic worker claims via PostgreSQL transactions and FOR UPDATE SKIP LOCKED.
 * 3. Strict fencing token validation: Stale worker claims throw StaleFencingTokenError.
 * 4. Idempotent registration: Prevents duplicate records on composite key [provider, bucket, object_key].
 * 5. Expired worker leases are automatically reclaimable by active workers.
 */

import { PrismaClient } from '../../lib/prisma';
import prismaDefault from '../../config/database';
import {
  IDurableOrphanStore,
  DurableOrphanRecord,
  CreateDurableOrphanInput,
  OrphanObjectStatus,
  StaleFencingTokenError,
} from './durableOrphanRecovery.service';
import { logger } from '../../utils/logger';

interface RawOrphanRow {
  id: string;
  provider: string;
  bucket: string;
  objectKey: string;
  projectId: string | null;
  evidenceId: string | null;
  expectedSha256: string;
  actualSha256: string | null;
  objectSizeBytes: bigint | number | string;
  status: OrphanObjectStatus;
  detectedAt: Date;
  lastAttemptAt: Date | null;
  nextAttemptAt: Date | null;
  attemptCount: number;
  leaseOwner: string | null;
  leaseExpiresAt: Date | null;
  fencingToken: number | bigint;
  lastErrorCode: string | null;
  lastErrorMessage: string | null;
  resolvedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

function mapRowToRecord(row: RawOrphanRow): DurableOrphanRecord {
  return {
    id: row.id,
    provider: row.provider,
    bucket: row.bucket,
    objectKey: row.objectKey,
    projectId: row.projectId || undefined,
    evidenceId: row.evidenceId || undefined,
    expectedSha256: row.expectedSha256,
    actualSha256: row.actualSha256 || undefined,
    objectSizeBytes: Number(row.objectSizeBytes || 0),
    status: row.status,
    detectedAt: new Date(row.detectedAt),
    lastAttemptAt: row.lastAttemptAt ? new Date(row.lastAttemptAt) : undefined,
    nextAttemptAt: row.nextAttemptAt ? new Date(row.nextAttemptAt) : undefined,
    attemptCount: Number(row.attemptCount || 0),
    leaseOwner: row.leaseOwner || undefined,
    leaseExpiresAt: row.leaseExpiresAt ? new Date(row.leaseExpiresAt) : undefined,
    fencingToken: Number(row.fencingToken || 1),
    lastErrorCode: row.lastErrorCode || undefined,
    lastErrorMessage: row.lastErrorMessage || undefined,
    resolvedAt: row.resolvedAt ? new Date(row.resolvedAt) : undefined,
    createdAt: new Date(row.createdAt),
    updatedAt: new Date(row.updatedAt),
  };
}

export class PrismaDurableOrphanStore implements IDurableOrphanStore {
  private readonly client: PrismaClient;

  constructor(customPrisma?: PrismaClient) {
    this.client = customPrisma || prismaDefault;
  }

  /**
   * Idempotently records an orphan object into PostgreSQL.
   * If an active record already exists, it is preserved without duplication.
   * If an existing record was previously RESOLVED, it is safely re-activated to DETECTED.
   */
  async recordOrphan(input: CreateDurableOrphanInput): Promise<DurableOrphanRecord> {
    const provider = input.provider || 'r2';
    const bucket = input.bucket;
    const objectKey = input.objectKey;
    const expectedSha256 = input.expectedSha256.toLowerCase().trim();
    const sizeBytes = input.objectSizeBytes || 0;
    const reason = input.reason || null;
    const projectId = input.projectId || null;
    const evidenceId = input.evidenceId || null;

    logger.info(
      `[PrismaDurableOrphanStore] Persisting orphan record: ${provider}:${bucket}:${objectKey} (${expectedSha256.substring(0, 16)}...)`
    );

    const rows = await this.client.$queryRawUnsafe<RawOrphanRow[]>(
      `
      INSERT INTO orphan_storage_objects (
        provider,
        bucket,
        object_key,
        project_id,
        evidence_id,
        expected_sha256,
        object_size_bytes,
        status,
        last_error_message,
        fencing_token,
        attempt_count,
        detected_at,
        created_at,
        updated_at
      )
      VALUES (
        $1,
        $2,
        $3,
        $4::uuid,
        $5::uuid,
        $6,
        $7::bigint,
        'DETECTED'::"OrphanObjectStatus",
        $8,
        1,
        0,
        NOW(),
        NOW(),
        NOW()
      )
      ON CONFLICT (provider, bucket, object_key)
      DO UPDATE SET
        status = CASE
          WHEN orphan_storage_objects.status = 'RESOLVED' THEN 'DETECTED'::"OrphanObjectStatus"
          ELSE orphan_storage_objects.status
        END,
        detected_at = CASE
          WHEN orphan_storage_objects.status = 'RESOLVED' THEN NOW()
          ELSE orphan_storage_objects.detected_at
        END,
        attempt_count = CASE
          WHEN orphan_storage_objects.status = 'RESOLVED' THEN orphan_storage_objects.attempt_count + 1
          ELSE orphan_storage_objects.attempt_count
        END,
        last_error_message = COALESCE($8, orphan_storage_objects.last_error_message),
        updated_at = NOW()
      RETURNING
        id,
        provider,
        bucket,
        object_key AS "objectKey",
        project_id AS "projectId",
        evidence_id AS "evidenceId",
        expected_sha256 AS "expectedSha256",
        actual_sha256 AS "actualSha256",
        object_size_bytes AS "objectSizeBytes",
        status,
        detected_at AS "detectedAt",
        last_attempt_at AS "lastAttemptAt",
        next_attempt_at AS "nextAttemptAt",
        attempt_count AS "attemptCount",
        lease_owner AS "leaseOwner",
        lease_expires_at AS "leaseExpiresAt",
        fencing_token AS "fencingToken",
        last_error_code AS "lastErrorCode",
        last_error_message AS "lastErrorMessage",
        resolved_at AS "resolvedAt",
        created_at AS "createdAt",
        updated_at AS "updatedAt";
      `,
      provider,
      bucket,
      objectKey,
      projectId,
      evidenceId,
      expectedSha256,
      sizeBytes,
      reason
    );

    if (!rows || rows.length === 0) {
      throw new Error(`Failed to persist or retrieve orphan record for key: ${objectKey}`);
    }

    return mapRowToRecord(rows[0]);
  }

  /**
   * Atomically claims eligible orphan records inside a PostgreSQL transaction.
   * Utilizes 'FOR UPDATE SKIP LOCKED' to prevent multi-worker contention and deadlocks.
   * Monotonically increments fencing_token on every claim.
   */
  async claimOrphans(
    workerId: string,
    limit = 10,
    leaseDurationMs = 30000
  ): Promise<DurableOrphanRecord[]> {
    return await this.client.$transaction(async (tx) => {
      const now = new Date();
      const leaseExpiresAt = new Date(now.getTime() + leaseDurationMs);

      // Step 1: Select candidate IDs using row-level locking with SKIP LOCKED
      const candidates = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        `
        SELECT id
        FROM orphan_storage_objects
        WHERE (
          (status IN ('DETECTED', 'RETRY_PENDING') AND (next_attempt_at IS NULL OR next_attempt_at <= $1))
          OR
          (status IN ('CLAIMED', 'RECONCILING') AND lease_expires_at IS NOT NULL AND lease_expires_at <= $1)
        )
        ORDER BY detected_at ASC
        LIMIT $2::int
        FOR UPDATE SKIP LOCKED;
        `,
        now,
        limit
      );

      if (!candidates || candidates.length === 0) {
        return [];
      }

      const candidateIds = candidates.map((c) => c.id);

      // Step 2: Atomically claim rows and increment fencing tokens
      const claimedRows = await tx.$queryRawUnsafe<RawOrphanRow[]>(
        `
        UPDATE orphan_storage_objects
        SET
          status = 'CLAIMED'::"OrphanObjectStatus",
          lease_owner = $1,
          lease_expires_at = $2,
          fencing_token = fencing_token + 1,
          last_attempt_at = $3,
          attempt_count = attempt_count + 1,
          updated_at = $3
        WHERE id = ANY($4::uuid[])
        RETURNING
          id,
          provider,
          bucket,
          object_key AS "objectKey",
          project_id AS "projectId",
          evidence_id AS "evidenceId",
          expected_sha256 AS "expectedSha256",
          actual_sha256 AS "actualSha256",
          object_size_bytes AS "objectSizeBytes",
          status,
          detected_at AS "detectedAt",
          last_attempt_at AS "lastAttemptAt",
          next_attempt_at AS "nextAttemptAt",
          attempt_count AS "attemptCount",
          lease_owner AS "leaseOwner",
          lease_expires_at AS "leaseExpiresAt",
          fencing_token AS "fencingToken",
          last_error_code AS "lastErrorCode",
          last_error_message AS "lastErrorMessage",
          resolved_at AS "resolvedAt",
          created_at AS "createdAt",
          updated_at AS "updatedAt";
        `,
        workerId,
        leaseExpiresAt,
        now,
        candidateIds
      );

      return claimedRows.map(mapRowToRecord);
    });
  }

  /**
   * Advances the state of an orphan record verifying fencing token and lease ownership.
   * Throws StaleFencingTokenError fail-closed if worker claim is expired or superseded.
   */
  async advanceState(
    recordId: string,
    workerId: string,
    fencingToken: number,
    newState: OrphanObjectStatus,
    errorDetails?: { code?: string; message?: string }
  ): Promise<boolean> {
    return await this.client.$transaction(async (tx) => {
      // Step 1: Validate fencing token and lease owner under row lock
      const existing = await tx.$queryRawUnsafe<
        Array<{
          id: string;
          fencingToken: number | bigint;
          leaseOwner: string | null;
          status: OrphanObjectStatus;
          attemptCount: number;
        }>
      >(
        `
        SELECT
          id,
          fencing_token AS "fencingToken",
          lease_owner AS "leaseOwner",
          status,
          attempt_count AS "attemptCount"
        FROM orphan_storage_objects
        WHERE id = $1::uuid
        FOR UPDATE;
        `,
        recordId
      );

      if (!existing || existing.length === 0) {
        return false;
      }

      const current = existing[0];
      const currentToken = Number(current.fencingToken);

      if (currentToken !== fencingToken) {
        throw new StaleFencingTokenError(
          `Fencing token mismatch for orphan '${recordId}': expected ${currentToken}, got ${fencingToken}`
        );
      }

      if (current.leaseOwner !== workerId) {
        throw new StaleFencingTokenError(
          `Lease owner mismatch for orphan '${recordId}': held by '${current.leaseOwner}', claimed by '${workerId}'`
        );
      }

      // Step 2: Compute transition parameters
      const now = new Date();
      let resolvedAt: Date | null = null;
      let nextAttemptAt: Date | null = null;
      let clearLease = false;

      if (newState === 'RESOLVED') {
        resolvedAt = now;
        clearLease = true;
      } else if (newState === 'RETRY_PENDING') {
        clearLease = true;
        const attempts = Number(current.attemptCount || 1);
        const backoffSec = Math.min(3600, 5 * Math.pow(2, Math.min(attempts, 10)));
        nextAttemptAt = new Date(now.getTime() + backoffSec * 1000);
      } else if (newState === 'QUARANTINED') {
        clearLease = true;
      }

      const updateRows = await tx.$queryRawUnsafe<Array<{ id: string }>>(
        `
        UPDATE orphan_storage_objects
        SET
          status = $2::"OrphanObjectStatus",
          resolved_at = $3,
          next_attempt_at = $4,
          lease_owner = CASE WHEN $5::boolean THEN NULL ELSE lease_owner END,
          lease_expires_at = CASE WHEN $5::boolean THEN NULL ELSE lease_expires_at END,
          last_error_code = COALESCE($6, last_error_code),
          last_error_message = COALESCE($7, last_error_message),
          updated_at = $8
        WHERE id = $1::uuid AND fencing_token = $9 AND lease_owner = $10
        RETURNING id;
        `,
        recordId,
        newState,
        resolvedAt,
        nextAttemptAt,
        clearLease,
        errorDetails?.code || null,
        errorDetails?.message || null,
        now,
        fencingToken,
        workerId
      );

      return updateRows.length > 0;
    });
  }

  async findById(id: string): Promise<DurableOrphanRecord | null> {
    const rows = await this.client.$queryRawUnsafe<RawOrphanRow[]>(
      `
      SELECT
        id,
        provider,
        bucket,
        object_key AS "objectKey",
        project_id AS "projectId",
        evidence_id AS "evidenceId",
        expected_sha256 AS "expectedSha256",
        actual_sha256 AS "actualSha256",
        object_size_bytes AS "objectSizeBytes",
        status,
        detected_at AS "detectedAt",
        last_attempt_at AS "lastAttemptAt",
        next_attempt_at AS "nextAttemptAt",
        attempt_count AS "attemptCount",
        lease_owner AS "leaseOwner",
        lease_expires_at AS "leaseExpiresAt",
        fencing_token AS "fencingToken",
        last_error_code AS "lastErrorCode",
        last_error_message AS "lastErrorMessage",
        resolved_at AS "resolvedAt",
        created_at AS "createdAt",
        updated_at AS "updatedAt"
      FROM orphan_storage_objects
      WHERE id = $1::uuid;
      `,
      id
    );
    return rows && rows.length > 0 ? mapRowToRecord(rows[0]) : null;
  }

  async findByKey(
    provider: string,
    bucket: string,
    objectKey: string
  ): Promise<DurableOrphanRecord | null> {
    const rows = await this.client.$queryRawUnsafe<RawOrphanRow[]>(
      `
      SELECT
        id,
        provider,
        bucket,
        object_key AS "objectKey",
        project_id AS "projectId",
        evidence_id AS "evidenceId",
        expected_sha256 AS "expectedSha256",
        actual_sha256 AS "actualSha256",
        object_size_bytes AS "objectSizeBytes",
        status,
        detected_at AS "detectedAt",
        last_attempt_at AS "lastAttemptAt",
        next_attempt_at AS "nextAttemptAt",
        attempt_count AS "attemptCount",
        lease_owner AS "leaseOwner",
        lease_expires_at AS "leaseExpiresAt",
        fencing_token AS "fencingToken",
        last_error_code AS "lastErrorCode",
        last_error_message AS "lastErrorMessage",
        resolved_at AS "resolvedAt",
        created_at AS "createdAt",
        updated_at AS "updatedAt"
      FROM orphan_storage_objects
      WHERE provider = $1 AND bucket = $2 AND object_key = $3;
      `,
      provider,
      bucket,
      objectKey
    );
    return rows && rows.length > 0 ? mapRowToRecord(rows[0]) : null;
  }

  async getAll(): Promise<DurableOrphanRecord[]> {
    const rows = await this.client.$queryRawUnsafe<RawOrphanRow[]>(
      `
      SELECT
        id,
        provider,
        bucket,
        object_key AS "objectKey",
        project_id AS "projectId",
        evidence_id AS "evidenceId",
        expected_sha256 AS "expectedSha256",
        actual_sha256 AS "actualSha256",
        object_size_bytes AS "objectSizeBytes",
        status,
        detected_at AS "detectedAt",
        last_attempt_at AS "lastAttemptAt",
        next_attempt_at AS "nextAttemptAt",
        attempt_count AS "attemptCount",
        lease_owner AS "leaseOwner",
        lease_expires_at AS "leaseExpiresAt",
        fencing_token AS "fencingToken",
        last_error_code AS "lastErrorCode",
        last_error_message AS "lastErrorMessage",
        resolved_at AS "resolvedAt",
        created_at AS "createdAt",
        updated_at AS "updatedAt"
      FROM orphan_storage_objects
      ORDER BY detected_at ASC;
      `
    );
    return rows.map(mapRowToRecord);
  }
}
export default PrismaDurableOrphanStore;
