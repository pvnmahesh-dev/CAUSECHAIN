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
import { ChecksumLeaseService, checksumLeaseService } from './checksumLease.service';

export interface ReconciliationReport {
  sweptStagedCount: number;
  promotedCount: number;
  quarantinedOrphanCount: number;
  failedRecoveryCount: number;
  preservedCount: number;
  errors: string[];
}

export interface ReconciliationTestHooks {
  beforeDestructiveCleanup?: (docId: string, workerId: string) => Promise<void>;
  beforePromotion?: (docId: string, workerId: string) => Promise<void>;
}

export class EvidenceReconciliationService {
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly storageService: IFileStorageService = localFileStorageService,
    private readonly evidenceDocRepo: EvidenceDocumentRepository = evidenceDocumentRepository,
    private readonly decisionRepo: DecisionRepository = decisionRepository,
    private readonly db: PrismaClient = prisma,
    private readonly clock: IClock = systemClock,
    private readonly checksumLease: ChecksumLeaseService = checksumLeaseService
  ) {}

  /**
   * Starts a background recurring reconciliation sweep.
   */
  startScheduled(intervalMs = 5 * 60 * 1000): void {
    if (this.timer) return;
    this.timer = setInterval(async () => {
      try {
        await this.runReconciliationSweep();
      } catch (err: any) {
        console.error('[EvidenceReconciliationService] Scheduled sweep error:', err.message);
      }
    }, intervalMs);
  }

  /**
   * Stops the recurring reconciliation sweep.
   */
  stopScheduled(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  /**
   * Executes a single stateless, idempotent reconciliation sweep.
   * Derives state purely from PostgreSQL and MongoDB queries protected by distributed leases.
   */
  async runReconciliationSweep(
    gracePeriodMs = 5 * 60 * 1000,
    testHooks?: ReconciliationTestHooks
  ): Promise<ReconciliationReport> {
    const report: ReconciliationReport = {
      sweptStagedCount: 0,
      promotedCount: 0,
      quarantinedOrphanCount: 0,
      failedRecoveryCount: 0,
      preservedCount: 0,
      errors: [],
    };

    const cutoffDate = new Date(this.clock.now().getTime() - gracePeriodMs);

    let stagedCandidates;
    try {
      stagedCandidates = await this.evidenceDocRepo.findStagedCandidates(cutoffDate);
    } catch (err: any) {
      report.errors.push(`Failed to query staged candidates: ${err.message}`);
      return report;
    }

    report.sweptStagedCount = stagedCandidates.length;

    const workerId = `worker_${this.clock.now().getTime()}_${Math.random().toString(36).slice(2, 8)}`;

    for (const doc of stagedCandidates) {
      const docId = doc._id.toString();
      const checksum = doc.checksum_sha256;

      try {
        // Attempt atomic database-backed lease to prevent concurrent worker contention
        const claimedDoc = await this.evidenceDocRepo.claimForReconciliation(docId, workerId);
        if (!claimedDoc) {
          // Document was already claimed or promoted by another concurrent reconciliation worker
          continue;
        }

        // Query PostgreSQL authoritative references (defensive check)
        let pgRef;
        try {
          pgRef = await this.db.decisionEvidenceRef.findFirst({
            where: {
              OR: [
                { mongoEvidenceId: docId },
                { checksumSha256: checksum },
              ],
            },
          });
        } catch (dbErr: any) {
          // PostgreSQL unavailable or ambiguous:
          // Rule 3: Preserve physical file and metadata. Do not make destructive decisions.
          report.preservedCount++;
          report.errors.push(`PostgreSQL check failed for doc ${docId}: ${dbErr.message}`);
          await this.evidenceDocRepo.releaseReconciliationClaim(docId, workerId);
          continue;
        }

        if (pgRef) {
          // -------------------------------------------------------------
          // Condition 1: Staged MongoDB Document WITH Committed PG Ref
          // PostgreSQL committed, but post-commit promotion lagged or failed.
          // Rule 1: Preserve physical file and metadata; promote to active.
          // -------------------------------------------------------------
          try {
            // Check retry limit
            const currentRetries = doc.reconciliation_retries || 0;
            if (currentRetries >= 5) {
              // Mark failed recovery after 5 consecutive failures
              await this.evidenceDocRepo.markFailedRecovery(
                docId,
                'Reconciliation retry limit reached (5 attempts exhausted)'
              );
              report.failedRecoveryCount++;
              console.warn(
                `[ALERT_EVIDENCE_RECONCILIATION_STALLED] Document '${docId}' (hash: ${checksum}) failed recovery after 5 sweeps.`
              );
              continue;
            }

            if (testHooks?.beforePromotion) {
              await testHooks.beforePromotion(docId, workerId);
            }

            // CRITICAL LEASE CHECK: Verify worker STILL owns the claim before promotion
            const claimValid = await this.evidenceDocRepo.isReconciliationClaimValid(docId, workerId);
            if (!claimValid) {
              console.warn(
                `[Reconciliation Stale Worker] Worker '${workerId}' lost lease on doc '${docId}'. Aborting promotion.`
              );
              report.preservedCount++;
              continue;
            }

            // Verify physical file on disk (restore from quarantine if needed)
            const fileExists = await this.storageService.fileExists(doc.storage_path);
            if (!fileExists) {
              const quarantinedPath = await this.storageService.findQuarantinedFile(checksum);
              if (quarantinedPath) {
                await this.storageService.restoreQuarantinedFile(
                  quarantinedPath,
                  doc.project_id,
                  checksum,
                  'pdf'
                );
              }
            }

            // Fenced update: only updates if still 'staged' and owned by this worker
            const promoted = await this.evidenceDocRepo.promoteToActive(docId, workerId);
            if (promoted) {
              report.promotedCount++;
            }
          } catch (promoteErr: any) {
            await this.evidenceDocRepo.incrementRetry(docId, promoteErr.message);
            report.errors.push(`Promotion failed for doc ${docId}: ${promoteErr.message}`);
          }
        } else {
          // -------------------------------------------------------------
          // Condition 2: Staged MongoDB Document WITHOUT Committed PG Ref
          // PostgreSQL transaction failed or was abandoned before commit.
          // Rule 2: Respect staging age. Verify operation is genuinely abandoned.
          // Do NOT race with active uploads.
          // -------------------------------------------------------------
          const docAgeMs = this.clock.now().getTime() - new Date(doc.created_at).getTime();

          if (docAgeMs < gracePeriodMs) {
            // Document is not yet older than abandoned grace threshold (upload potentially in flight)
            // Preserve file and metadata; do not clean up.
            report.preservedCount++;
            await this.evidenceDocRepo.releaseReconciliationClaim(docId, workerId);
            continue;
          }

          let totalCommittedRefs = 0;
          try {
            totalCommittedRefs = await this.decisionRepo.countReferencesByChecksum(checksum);
          } catch (dbErr: any) {
            // Principle of Non-Destructive Preservation: if DB fails, preserve file!
            report.preservedCount++;
            report.errors.push(`Database error checking checksum ref count: ${dbErr.message}`);
            await this.evidenceDocRepo.releaseReconciliationClaim(docId, workerId);
            continue;
          }

          if (totalCommittedRefs > 0) {
            // File is shared with another committed decision!
            // Preserve the physical file; delete only the orphaned staged MongoDB doc
            const claimValid = await this.evidenceDocRepo.isReconciliationClaimValid(docId, workerId);
            if (claimValid) {
              await this.evidenceDocRepo.delete(docId);
            }
            report.preservedCount++;
          } else {
            // File is completely unreferenced across the entire system.
            // Move file to quarantine, delete orphaned staged record.
            try {
              if (testHooks?.beforeDestructiveCleanup) {
                await testHooks.beforeDestructiveCleanup(docId, workerId);
              }

              // CRITICAL SAFETY CHECK: Verify worker STILL owns the lease before destructive actions!
              const claimStillValid = await this.evidenceDocRepo.isReconciliationClaimValid(docId, workerId);
              if (!claimStillValid) {
                // Lease was lost (e.g. paused beyond expiry and claimed by another worker)!
                report.preservedCount++;
                console.warn(
                  `[Reconciliation Stale Worker] Worker '${workerId}' lost lease on doc '${docId}'. Aborting destructive cleanup.`
                );
                continue;
              }

              // Acquire checksum lease with fencing guard to prevent race with concurrent upload
              const guard = await this.checksumLease.acquireLeaseWithGuard(checksum, workerId, 'quarantine', 30000);

              try {
                // Final re-check of PostgreSQL references under lease
                const finalRefs = await this.decisionRepo.countReferencesByChecksum(checksum);
                if (finalRefs > 0) {
                  report.preservedCount++;
                  continue;
                }

                await this.storageService.quarantineFile(doc.storage_path, checksum, guard || undefined);
                await this.evidenceDocRepo.delete(docId);
                report.quarantinedOrphanCount++;
              } finally {
                await this.checksumLease.releaseLease(checksum, workerId, guard?.fencingToken);
              }
            } catch (fsErr: any) {
              report.errors.push(`Quarantine error for doc ${docId}: ${fsErr.message}`);
            }
          }
        }
      } catch (itemErr: any) {
        report.errors.push(`Error reconciling document ${docId}: ${itemErr.message}`);
      }
    }

    return report;
  }
}

export const evidenceReconciliationService = new EvidenceReconciliationService();
