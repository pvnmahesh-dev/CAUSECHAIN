import { PrismaClient } from '@prisma/client';
import prisma from '../config/database';
import { IFileStorageService } from './storage/fileStorage.interface';
import { localFileStorageService } from './storage/localFileStorage.service';
import {
  evidenceDocumentRepository,
  EvidenceDocumentRepository,
} from '../repositories/mongo/evidenceDocument.repository';
import {
  decisionRepository,
  DecisionRepository,
} from '../repositories/decision.repository';
import { IClock, systemClock } from '../utils/clock';
import { ChecksumLeaseService, checksumLeaseService, IFencingGuard } from './checksumLease.service';

export interface DeletionResult {
  status: 'reference_unlinked' | 'quarantined' | 'not_found';
  mongoEvidenceId: string;
  checksumSha256?: string;
  remainingCommittedRefs: number;
  fileAction: 'preserved_shared' | 'quarantined' | 'none';
  quarantinePath?: string;
}

export interface PurgeResult {
  purged: boolean;
  reason:
    | 'permanent_purge_completed'
    | 'restored_concurrent_reference'
    | 'cooling_window_active'
    | 'database_unavailable_preserved'
    | 'file_not_found';
  remainingRefs?: number;
}

export interface DeletionTestHooks {
  beforeQuarantineRename?: (checksum: string) => Promise<void>;
}

export interface PurgeTestHooks {
  beforePurgeFile?: (checksumSha256: string) => Promise<void>;
}

export class EvidenceDeletionService {
  constructor(
    private readonly storageService: IFileStorageService = localFileStorageService,
    private readonly evidenceDocRepo: EvidenceDocumentRepository = evidenceDocumentRepository,
    private readonly decisionRepo: DecisionRepository = decisionRepository,
    private readonly db: PrismaClient = prisma,
    private readonly clock: IClock = systemClock,
    private readonly checksumLease: ChecksumLeaseService = checksumLeaseService
  ) {}

  /**
   * Phase 1: Removes the decision evidence reference in PostgreSQL and moves the physical
   * file to quarantine ONLY if zero committed references remain across the entire system.
   * Uses database-backed checksum leases to prevent check-and-act race conditions against concurrent uploads.
   */
  async requestEvidenceDeletion(
    decisionId: string,
    mongoEvidenceId: string,
    testHooks?: DeletionTestHooks
  ): Promise<DeletionResult> {
    const mongoDoc = await this.evidenceDocRepo.findById(mongoEvidenceId);
    if (!mongoDoc) {
      return {
        status: 'not_found',
        mongoEvidenceId,
        remainingCommittedRefs: 0,
        fileAction: 'none',
      };
    }

    const checksum = mongoDoc.checksum_sha256;
    const workerId = `del_${this.clock.now().getTime()}_${Math.random().toString(36).slice(2, 8)}`;

    // Acquire distributed database-backed checksum lease (TTL: 30s) with bounded wait
    const leaseStartTime = this.clock.now().getTime();
    let guard: IFencingGuard | null = null;
    while (!guard) {
      guard = await this.checksumLease.acquireLeaseWithGuard(checksum, workerId, 'deletion', 30000);
      if (guard) break;
      if (this.clock.now().getTime() - leaseStartTime > 10000) {
        break;
      }
      await new Promise((r) => setTimeout(r, 20));
    }

    try {
      // Step 1: Remove PostgreSQL reference in an ACID transaction
      await this.db.$transaction(async (tx) => {
        await tx.decisionEvidenceRef.deleteMany({
          where: {
            decisionId,
            mongoEvidenceId,
          },
        });
      });

      // Step 2: Unlink decision from MongoDB document
      await this.evidenceDocRepo.unlinkDecision(mongoEvidenceId, decisionId);

      // Step 3: Check committed reference count in PostgreSQL (Authoritative check)
      let remainingCommittedRefs = 0;
      try {
        remainingCommittedRefs = await this.decisionRepo.countReferencesByChecksum(checksum);
      } catch (dbErr: any) {
        // Non-Destructive Preservation: If PostgreSQL fails or times out,
        // preserve file without modification.
        console.warn(
          `[WARN_EVIDENCE_CLEANUP_DEFERRED] PostgreSQL check failed during deletion for '${checksum}': ${dbErr.message}. Preserving file.`
        );
        return {
          status: 'reference_unlinked',
          mongoEvidenceId,
          checksumSha256: checksum,
          remainingCommittedRefs: -1,
          fileAction: 'preserved_shared',
        };
      }

      if (remainingCommittedRefs > 0) {
        // Step 4a: File is still referenced by other decisions; preserve it on disk
        return {
          status: 'reference_unlinked',
          mongoEvidenceId,
          checksumSha256: checksum,
          remainingCommittedRefs,
          fileAction: 'preserved_shared',
        };
      }

      // Synchronization Barrier / Controlled Test Hook
      if (testHooks?.beforeQuarantineRename) {
        await testHooks.beforeQuarantineRename(checksum);
      }

      // Step 4b: Zero references observed.
      // CRITICAL CHECK-AND-ACT GUARD:
      // 1. Verify worker STILL owns the lease with its specific fencing token
      const leaseValid = guard ? await guard.isValid() : await this.checksumLease.isLeaseValid(checksum, workerId);
      if (!leaseValid) {
        console.warn(
          `[Deletion Stale Worker] Worker '${workerId}' lost lease on checksum '${checksum}'. Aborting quarantine rename.`
        );
        return {
          status: 'reference_unlinked',
          mongoEvidenceId,
          checksumSha256: checksum,
          remainingCommittedRefs: -1,
          fileAction: 'preserved_shared',
        };
      }

      // 2. Re-verify PostgreSQL reference count under lease to catch concurrent commits
      const recheckCount = await this.decisionRepo.countReferencesByChecksum(checksum);
      if (recheckCount > 0) {
        console.warn(
          `[Deletion Race Prevented] New reference committed for '${checksum}' before quarantine rename. Preserving file.`
        );
        return {
          status: 'reference_unlinked',
          mongoEvidenceId,
          checksumSha256: checksum,
          remainingCommittedRefs: recheckCount,
          fileAction: 'preserved_shared',
        };
      }

      // Atomically move file to quarantine directory (.quarantine/{checksum}_{timestamp}_{nonce}.quarantine)
      // Passing fencing guard guarantees atomic pre-rename verification and post-rename rollback
      const quarantinePath = await this.storageService.quarantineFile(
        mongoDoc.storage_path,
        checksum,
        guard || undefined
      );
      await this.evidenceDocRepo.markQuarantined(mongoEvidenceId);

      return {
        status: 'quarantined',
        mongoEvidenceId,
        checksumSha256: checksum,
        remainingCommittedRefs: 0,
        fileAction: quarantinePath ? 'quarantined' : 'none',
        quarantinePath,
      };
    } finally {
      await this.checksumLease.releaseLease(checksum, workerId, guard?.fencingToken);
    }
  }

  /**
   * Phase 2: Purges a quarantined file after the cooling period (default 24 hours),
   * ONLY after performing a final pre-purge PostgreSQL reference check under an active checksum lease.
   */
  async purgeQuarantinedFile(
    quarantinePath: string,
    checksumSha256: string,
    quarantinedAt: Date,
    coolingWindowHours = 24,
    projectId?: string,
    extension = 'pdf',
    testHooks?: PurgeTestHooks
  ): Promise<PurgeResult> {
    const elapsedMs = this.clock.now().getTime() - quarantinedAt.getTime();
    const requiredMs = coolingWindowHours * 60 * 60 * 1000;

    // Step 1: Enforce cooling window
    if (elapsedMs < requiredMs) {
      return {
        purged: false,
        reason: 'cooling_window_active',
      };
    }

    const workerId = `purge_${this.clock.now().getTime()}_${Math.random().toString(36).slice(2, 8)}`;
    const leaseStartTime = this.clock.now().getTime();
    let guard: IFencingGuard | null = null;
    while (!guard) {
      guard = await this.checksumLease.acquireLeaseWithGuard(checksumSha256, workerId, 'purge', 30000);
      if (guard) break;
      if (this.clock.now().getTime() - leaseStartTime > 10000) {
        break;
      }
      await new Promise((r) => setTimeout(r, 20));
    }

    try {
      // Step 2: Final Pre-Purge PostgreSQL Reference Check
      let currentRefs = 0;
      try {
        currentRefs = await this.decisionRepo.countReferencesByChecksum(checksumSha256);
      } catch (dbErr: any) {
        console.warn(
          `[WARN_EVIDENCE_CLEANUP_DEFERRED] PostgreSQL check failed before purge for '${checksumSha256}': ${dbErr.message}. Preserving file.`
        );
        return {
          purged: false,
          reason: 'database_unavailable_preserved',
        };
      }

      if (currentRefs > 0) {
        // A new reference appeared during cooling window (e.g. concurrent upload)
        // Restore file to active storage!
        if (projectId) {
          const fileStillQuarantined = await this.storageService.fileExists(quarantinePath);
          if (fileStillQuarantined) {
            await this.storageService.restoreQuarantinedFile(
              quarantinePath,
              projectId,
              checksumSha256,
              extension
            );
          }
        }
        return {
          purged: false,
          reason: 'restored_concurrent_reference',
          remainingRefs: currentRefs,
        };
      }

      // Synchronization Barrier / Controlled Test Hook
      if (testHooks?.beforePurgeFile) {
        await testHooks.beforePurgeFile(checksumSha256);
      }

      // Step 3: CRITICAL CHECK-AND-ACT GUARD
      // 1. Verify worker STILL holds valid lease with its specific fencing token
      const leaseValid = guard ? await guard.isValid() : await this.checksumLease.isLeaseValid(checksumSha256, workerId);
      if (!leaseValid) {
        console.warn(
          `[Purge Stale Worker] Worker '${workerId}' lost lease on checksum '${checksumSha256}'. Aborting permanent file purge.`
        );
        return {
          purged: false,
          reason: 'database_unavailable_preserved',
        };
      }

      // 2. Re-verify PostgreSQL reference count under lease
      const finalRefs = await this.decisionRepo.countReferencesByChecksum(checksumSha256);
      if (finalRefs > 0) {
        console.warn(
          `[Purge Race Prevented] Concurrent reference appeared for '${checksumSha256}' before purge. Restoring file.`
        );
        if (projectId) {
          const fileStillQuarantined = await this.storageService.fileExists(quarantinePath);
          if (fileStillQuarantined) {
            await this.storageService.restoreQuarantinedFile(
              quarantinePath,
              projectId,
              checksumSha256,
              extension
            );
          }
        }
        return {
          purged: false,
          reason: 'restored_concurrent_reference',
          remainingRefs: finalRefs,
        };
      }

      // Zero references verified under active lease. Permanently purge from disk.
      // Passing fencing guard and checksum guarantees cross-process lock and atomic pre-unlink verification
      await this.storageService.purgeQuarantinedFile(quarantinePath, guard || undefined, checksumSha256);

      return {
        purged: true,
        reason: 'permanent_purge_completed',
        remainingRefs: 0,
      };
    } finally {
      await this.checksumLease.releaseLease(checksumSha256, workerId, guard?.fencingToken);
    }
  }
}

export const evidenceDeletionService = new EvidenceDeletionService();
