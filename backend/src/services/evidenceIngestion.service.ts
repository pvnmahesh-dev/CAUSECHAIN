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
import {
  projectRepository,
  ProjectRepository,
} from '../repositories/project.repository';
import {
  EvidenceType,
  IngestionStatus,
  IEvidenceDocument,
} from '../models/evidenceDocument.model';
import { ChecksumLeaseService, checksumLeaseService, IFencingGuard } from './checksumLease.service';

export interface IngestionUploadParams {
  stream: NodeJS.ReadableStream;
  originalFilename: string;
  mimeType: string;
  projectId: string;
  decisionId?: string;
  title: string;
  type?: EvidenceType;
  summary: string;
  user: {
    userId: string;
    name: string;
    email: string;
  };
  referenceType?: string;
  relevanceScore?: number;
  extractedContent?: {
    raw_text?: string;
    key_metrics?: Record<string, any>;
    cited_clauses?: string[];
  };
}

export interface IngestionResult {
  id: string; // MongoDB ObjectId
  title: string;
  fileName: string;
  fileSizeBytes: number;
  checksumSha256: string;
  storagePath: string;
  verificationStatus: string;
  ingestionStatus: IngestionStatus;
  syncStatus: 'synced' | 'promotion_pending';
  linkedDecisions: string[];
  projectId: string;
  refId?: string; // PostgreSQL decision_evidence_refs ID
}

export interface IngestionTestHooks {
  failBeforeFileStaging?: boolean;
  failBeforeMongoInsert?: boolean;
  failBeforePostgresCommit?: boolean;
  failDuringPromotion?: boolean;
}

export class EvidenceIngestionService {
  constructor(
    private readonly storageService: IFileStorageService = localFileStorageService,
    private readonly evidenceDocRepo: EvidenceDocumentRepository = evidenceDocumentRepository,
    private readonly decisionRepo: DecisionRepository = decisionRepository,
    private readonly projectRepo: ProjectRepository = projectRepository,
    private readonly db: PrismaClient = prisma,
    private readonly checksumLease: ChecksumLeaseService = checksumLeaseService
  ) {}

  /**
   * Executes the 8-step evidence upload lifecycle with strict pre-commit rollback
   * and post-commit forward-recovery boundaries.
   */
  async ingestEvidence(
    params: IngestionUploadParams,
    testHooks?: IngestionTestHooks
  ): Promise<IngestionResult> {
    // -----------------------------------------------------------------
    // Step 1: Validation of Project and Decision Existence
    // -----------------------------------------------------------------
    const project = await this.projectRepo.findById(params.projectId);
    if (!project) {
      throw new Error(`Invalid Reference: Project with ID '${params.projectId}' does not exist.`);
    }

    if (params.decisionId) {
      const decision = await this.decisionRepo.findById(params.decisionId);
      if (!decision) {
        throw new Error(`Invalid Reference: Decision with ID '${params.decisionId}' does not exist.`);
      }
      if (decision.projectId !== params.projectId) {
        throw new Error(
          `Validation Error: Decision '${params.decisionId}' does not belong to Project '${params.projectId}'.`
        );
      }
    }

    if (testHooks?.failBeforeFileStaging) {
      throw new Error('Test Failure Injected: Failed before file staging');
    }

    // -----------------------------------------------------------------
    // Step 2 & 3: Stream and Stage File on Local Disk, Compute SHA-256
    // -----------------------------------------------------------------
    const stagedFile = await this.storageService.stageUpload(
      params.stream,
      params.originalFilename,
      params.mimeType
    );

    const checksumSha256 = stagedFile.checksumSha256;
    let createdMongoDoc: IEvidenceDocument | null = null;
    let isNewMongoDoc = false;

    const uploadWorkerId = `upload_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const leaseStartTime = Date.now();
    let uploadGuard: IFencingGuard | null = null;
    while (!uploadGuard) {
      uploadGuard = await this.checksumLease.acquireLeaseWithGuard(checksumSha256, uploadWorkerId, 'upload', 30000);
      if (uploadGuard) break;
      if (Date.now() - leaseStartTime > 10000) {
        break;
      }
      await new Promise((r) => setTimeout(r, 20));
    }

    try {
      // -----------------------------------------------------------------
      // Step 4: Check for Existing Evidence & Deduplication
      // -----------------------------------------------------------------
      let existingMongoDoc = await this.evidenceDocRepo.findByChecksum(checksumSha256);

      if (testHooks?.failBeforeMongoInsert) {
        throw new Error('Test Failure Injected: Failed before MongoDB insertion');
      }

      // -----------------------------------------------------------------
      // Step 5: Create or Link MongoDB Metadata with Staged Status
      // -----------------------------------------------------------------
      const expectedStoragePath = `storage/evidence/${params.projectId}/${checksumSha256}.${stagedFile.extension}`;

      if (existingMongoDoc) {
        // Reuse existing MongoDB document
        createdMongoDoc = existingMongoDoc;
        if (existingMongoDoc.ingestion_status === 'quarantined') {
          const quarantinedPath = await this.storageService.findQuarantinedFile(checksumSha256);
          if (quarantinedPath) {
            await this.storageService.restoreQuarantinedFile(
              quarantinedPath,
              params.projectId,
              checksumSha256,
              stagedFile.extension
            );
          }
          await this.evidenceDocRepo.restoreFromQuarantine(existingMongoDoc._id.toString());
        }
        if (params.decisionId && !existingMongoDoc.linked_decisions.includes(params.decisionId)) {
          await this.evidenceDocRepo.linkDecision(existingMongoDoc._id.toString(), params.decisionId);
        }
      } else {
        try {
          // Insert new staged document
          createdMongoDoc = await this.evidenceDocRepo.create({
            title: params.title,
            file_name: params.originalFilename,
            file_size_bytes: stagedFile.fileSizeBytes,
            mime_type: stagedFile.mimeType,
            storage_path: expectedStoragePath,
            checksum_sha256: checksumSha256,
            type: params.type || 'benchmark',
            verification_status: 'pending_analysis',
            ingestion_status: 'staged',
            confidence_score: 85,
            summary: params.summary,
            extracted_content: params.extractedContent,
            linked_decisions: params.decisionId ? [params.decisionId] : [],
            project_id: params.projectId,
            uploaded_by: {
              user_id: params.user.userId,
              name: params.user.name,
              email: params.user.email,
            },
          });
          isNewMongoDoc = true;
        } catch (createErr: any) {
          // Handle concurrent duplicate insertion race condition
          if (createErr.code === 11000 || createErr.message?.includes('E11000')) {
            const concurrentDoc = await this.evidenceDocRepo.findByChecksum(checksumSha256);
            if (!concurrentDoc) {
              throw createErr;
            }
            createdMongoDoc = concurrentDoc;
            isNewMongoDoc = false;
            if (params.decisionId && !concurrentDoc.linked_decisions.includes(params.decisionId)) {
              await this.evidenceDocRepo.linkDecision(concurrentDoc._id.toString(), params.decisionId);
            }
          } else {
            throw createErr;
          }
        }
      }

      const mongoEvidenceId = createdMongoDoc._id.toString();

      // -----------------------------------------------------------------
      // Step 6: Authoritative PostgreSQL Transaction (The Point of No Return)
      // -----------------------------------------------------------------
      let createdRefId: string | undefined;

      if (params.decisionId) {
        if (testHooks?.failBeforePostgresCommit) {
          throw new Error('Test Failure Injected: PostgreSQL transaction aborted before commit');
        }

        // Execute authoritative commit in PostgreSQL using atomic upsert
        const refRecord = await this.db.decisionEvidenceRef.upsert({
          where: {
            decisionId_mongoEvidenceId: {
              decisionId: params.decisionId!,
              mongoEvidenceId,
            },
          },
          update: {},
          create: {
            decisionId: params.decisionId!,
            mongoEvidenceId,
            checksumSha256,
            referenceType: params.referenceType || 'primary_proof',
            relevanceScore: params.relevanceScore ?? 100,
          },
        });

        createdRefId = refRecord.id;
      }

      // =================================================================
      // AUTHORITATIVE COMMIT BOUNDARY: POINT OF NO RETURN REACHED
      // From this line forward, PostgreSQL is committed. Never delete the
      // file or MongoDB record. Forward recovery only.
      // =================================================================

      // -----------------------------------------------------------------
      // Step 7: Post-Commit Promotion
      // -----------------------------------------------------------------
      let syncStatus: 'synced' | 'promotion_pending' = 'synced';
      let finalStoragePath = expectedStoragePath;

      try {
        if (testHooks?.failDuringPromotion) {
          throw new Error('Test Failure Injected: Storage promotion failed');
        }

        // Promote file on disk under cross-process lock (deduplication handled inside promoteFile)
        finalStoragePath = await this.storageService.promoteFile(
          stagedFile.stagedPath,
          params.projectId,
          checksumSha256,
          stagedFile.extension,
          uploadGuard || undefined
        );

        // Idempotently promote MongoDB record
        await this.promoteMongoWithRetry(mongoEvidenceId, 3);
      } catch (promotionError: any) {
        console.warn(
          `[EvidenceIngestionService] Post-commit promotion deferred for doc '${mongoEvidenceId}': ${promotionError.message}. Handled by forward recovery.`
        );
        syncStatus = 'promotion_pending';
      }

      // -----------------------------------------------------------------
      // Step 8: Return Response Reflecting Real State
      // -----------------------------------------------------------------
      return {
        id: mongoEvidenceId,
        title: createdMongoDoc.title,
        fileName: createdMongoDoc.file_name,
        fileSizeBytes: createdMongoDoc.file_size_bytes,
        checksumSha256,
        storagePath: finalStoragePath,
        verificationStatus: createdMongoDoc.verification_status,
        ingestionStatus: syncStatus === 'synced' ? 'active' : 'staged',
        syncStatus,
        linkedDecisions: createdMongoDoc.linked_decisions,
        projectId: params.projectId,
        refId: createdRefId,
      };
    } catch (preCommitError: any) {
      // -----------------------------------------------------------------
      // PRE-COMMIT FAILURE BOUNDARY: COMPENSATING ROLLBACK
      // Clean up newly created staged MongoDB records and unreferenced files
      // -----------------------------------------------------------------
      if (isNewMongoDoc && createdMongoDoc) {
        try {
          await this.evidenceDocRepo.delete(createdMongoDoc._id.toString());
        } catch {
          // ignore cleanup error
        }
      }

      // Only delete staged file if no other committed references share this checksum
      const committedRefs = await this.decisionRepo.countReferencesByChecksum(checksumSha256);
      if (committedRefs === 0) {
        await this.storageService.deleteStagedFile(stagedFile.stagedPath);
      }

      throw preCommitError;
    } finally {
      await this.checksumLease.releaseLease(checksumSha256, uploadWorkerId, uploadGuard?.fencingToken);
    }
  }

  /**
   * Retries MongoDB promotion up to maxRetries times with exponential backoff.
   */
  private async promoteMongoWithRetry(id: string, maxRetries: number): Promise<void> {
    let attempt = 0;
    while (attempt < maxRetries) {
      try {
        await this.evidenceDocRepo.promoteToActive(id);
        return;
      } catch (err) {
        attempt++;
        if (attempt >= maxRetries) {
          throw err;
        }
        await new Promise((resolve) => setTimeout(resolve, 50 * Math.pow(2, attempt)));
      }
    }
  }
}

export const evidenceIngestionService = new EvidenceIngestionService();
