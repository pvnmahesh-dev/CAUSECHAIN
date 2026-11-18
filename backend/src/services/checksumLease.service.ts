import { ChecksumLeaseModel, ChecksumOperationType } from '../models/checksumLease.model';
import { IClock, systemClock } from '../utils/clock';
import { IFencingGuard } from './storage/fileStorage.interface';

export { IFencingGuard };

export class StaleFencingTokenError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StaleFencingTokenError';
  }
}

export interface ChecksumLeaseContext {
  checksum: string;
  ownerId: string;
  fencingToken: number;
  guard: IFencingGuard;
  assertValid: () => Promise<void>;
  isValid: () => Promise<boolean>;
}

export class ChecksumLeaseService {
  constructor(private readonly clock: IClock = systemClock) {}

  /**
   * Atomically acquires or extends a database-backed lease on a SHA-256 checksum.
   * If an active lease is held by another worker, returns false without blocking.
   * If the previous lease expired (TTL elapsed), safely takes over ownership and increments fencing_token.
   */
  async acquireLease(
    checksum: string,
    ownerId: string,
    operationType: ChecksumOperationType = 'reconciliation',
    leaseDurationMs = 30000
  ): Promise<boolean> {
    const guard = await this.acquireLeaseWithGuard(checksum, ownerId, operationType, leaseDurationMs);
    return guard !== null;
  }

  /**
   * Atomically acquires a database-backed lease and returns an IFencingGuard holding
   * the monotonically incrementing fencing token.
   * If held by another active worker, returns null.
   */
  async acquireLeaseWithGuard(
    checksum: string,
    ownerId: string,
    operationType: ChecksumOperationType = 'reconciliation',
    leaseDurationMs = 30000
  ): Promise<IFencingGuard | null> {
    const sanitizedChecksum = checksum.toLowerCase().trim();
    const now = this.clock.now();
    const expiresAt = new Date(now.getTime() + leaseDurationMs);

    let fencingToken: number | null = null;

    try {
      // Step 1: Attempt to take over an expired lease or renew an existing lease owned by this worker
      const updated = await ChecksumLeaseModel.findOneAndUpdate(
        {
          checksum_sha256: sanitizedChecksum,
          $or: [
            { expires_at: { $lte: now } },
            { owner_id: ownerId },
          ],
        },
        {
          $set: {
            owner_id: ownerId,
            expires_at: expiresAt,
            operation_type: operationType,
            acquired_at: now,
          },
          $inc: { fencing_token: 1 },
        },
        { new: true }
      ).exec();

      if (updated) {
        fencingToken = updated.fencing_token;
      } else {
        // Step 2: If no document existed for this checksum, insert a fresh lease with fencing_token = 1
        const created = await ChecksumLeaseModel.create({
          checksum_sha256: sanitizedChecksum,
          owner_id: ownerId,
          expires_at: expiresAt,
          operation_type: operationType,
          acquired_at: now,
          fencing_token: 1,
        });
        fencingToken = created.fencing_token;
      }
    } catch (err: any) {
      if (err.code === 11000 || err.message?.includes('E11000')) {
        // Document was concurrently created or is currently locked by another active worker
        return null;
      }
      throw err;
    }

    if (fencingToken === null) {
      return null;
    }

    return this.createGuard(sanitizedChecksum, ownerId, fencingToken);
  }

  /**
   * Creates an IFencingGuard bound to a specific checksum, owner, and fencing token.
   */
  createGuard(checksum: string, ownerId: string, fencingToken: number): IFencingGuard {
    const sanitizedChecksum = checksum.toLowerCase().trim();
    return {
      checksum: sanitizedChecksum,
      ownerId,
      fencingToken,
      isValid: () => this.isFencingTokenValid(sanitizedChecksum, ownerId, fencingToken),
      assertValid: () => this.assertFencingToken(sanitizedChecksum, ownerId, fencingToken),
    };
  }

  /**
   * Verifies that the current worker STILL owns a valid, unexpired lease on the checksum
   * with the exact fencing token.
   */
  async isFencingTokenValid(
    checksum: string,
    ownerId: string,
    fencingToken: number
  ): Promise<boolean> {
    const sanitizedChecksum = checksum.toLowerCase().trim();
    const now = this.clock.now();

    const active = await ChecksumLeaseModel.findOne({
      checksum_sha256: sanitizedChecksum,
      owner_id: ownerId,
      fencing_token: fencingToken,
      expires_at: { $gt: now },
    }).exec();

    return active !== null;
  }

  /**
   * Throws StaleFencingTokenError if the worker's lease has expired or was preempted.
   */
  async assertFencingToken(
    checksum: string,
    ownerId: string,
    fencingToken: number
  ): Promise<void> {
    const valid = await this.isFencingTokenValid(checksum, ownerId, fencingToken);
    if (!valid) {
      throw new StaleFencingTokenError(
        `StaleFencingTokenError: Worker '${ownerId}' with fencing token ${fencingToken} lost lease on '${checksum}'. Lease has expired or was acquired by another worker.`
      );
    }
  }

  /**
   * Legacy validity check (by owner only). For strict safety, prefer isFencingTokenValid.
   */
  async isLeaseValid(checksum: string, ownerId: string): Promise<boolean> {
    const sanitizedChecksum = checksum.toLowerCase().trim();
    const now = this.clock.now();

    const active = await ChecksumLeaseModel.findOne({
      checksum_sha256: sanitizedChecksum,
      owner_id: ownerId,
      expires_at: { $gt: now },
    }).exec();

    return active !== null;
  }

  /**
   * Extends the expiry of an active lease held by the current worker.
   */
  async renewLease(checksum: string, ownerId: string, leaseDurationMs = 30000): Promise<boolean> {
    const sanitizedChecksum = checksum.toLowerCase().trim();
    const now = this.clock.now();
    const expiresAt = new Date(now.getTime() + leaseDurationMs);

    const renewed = await ChecksumLeaseModel.findOneAndUpdate(
      {
        checksum_sha256: sanitizedChecksum,
        owner_id: ownerId,
        expires_at: { $gt: now },
      },
      {
        $set: { expires_at: expiresAt },
      },
      { new: true }
    ).exec();

    return renewed !== null;
  }

  /**
   * Safely releases a lease by expiring it immediately.
   * If fencingToken is provided, guarantees that a stale worker cannot release
   * a lease acquired by another worker with a higher or different fencing token.
   */
  async releaseLease(
    checksum: string,
    ownerId: string,
    fencingToken?: number
  ): Promise<boolean> {
    const sanitizedChecksum = checksum.toLowerCase().trim();
    const now = this.clock.now();

    const query: any = { checksum_sha256: sanitizedChecksum, owner_id: ownerId };
    if (fencingToken !== undefined) {
      query.fencing_token = fencingToken;
    }

    const result = await ChecksumLeaseModel.updateOne(
      query,
      {
        $set: {
          expires_at: new Date(0),
          released_at: now,
        },
      }
    ).exec();

    return result.modifiedCount > 0;
  }

  /**
   * Executes a callback within a managed distributed checksum lease.
   * Guaranteed fencing guard and safe release upon completion.
   */
  async withLease<T>(
    checksum: string,
    ownerId: string,
    operationType: ChecksumOperationType,
    action: (context: ChecksumLeaseContext) => Promise<T>,
    options?: {
      leaseDurationMs?: number;
      maxWaitMs?: number;
      retryIntervalMs?: number;
    }
  ): Promise<T> {
    const leaseDurationMs = options?.leaseDurationMs ?? 30000;
    const maxWaitMs = options?.maxWaitMs ?? 0;
    const retryIntervalMs = options?.retryIntervalMs ?? 50;

    const startTime = this.clock.now().getTime();
    let guard: IFencingGuard | null = null;

    while (!guard) {
      guard = await this.acquireLeaseWithGuard(checksum, ownerId, operationType, leaseDurationMs);
      if (guard) break;

      const elapsed = this.clock.now().getTime() - startTime;
      if (elapsed >= maxWaitMs) {
        throw new Error(
          `ChecksumLeaseTimeout: Could not acquire lease for checksum '${checksum}' after ${elapsed}ms (held by another worker).`
        );
      }

      await new Promise((resolve) => setTimeout(resolve, retryIntervalMs));
    }

    const context: ChecksumLeaseContext = {
      checksum,
      ownerId,
      fencingToken: guard.fencingToken,
      guard,
      isValid: () => guard!.isValid(),
      assertValid: () => guard!.assertValid(),
    };

    try {
      return await action(context);
    } finally {
      try {
        await this.releaseLease(checksum, ownerId, guard.fencingToken);
      } catch (err: any) {
        console.warn(`[ChecksumLeaseService] Failed to release lease for '${checksum}': ${err.message}`);
      }
    }
  }
}

export const checksumLeaseService = new ChecksumLeaseService();
