import { Request, Response, NextFunction } from 'express';
import { Readable } from 'stream';
import { evidenceIngestionService } from '../services/evidenceIngestion.service';
import { evidenceDeletionService } from '../services/evidenceDeletion.service';
import { evidenceDocumentRepository } from '../repositories/mongo/evidenceDocument.repository';
import { decisionRepository } from '../repositories/decision.repository';
import { localFileStorageService } from '../services/storage/localFileStorage.service';
import { EvidenceType } from '../models/evidenceDocument.model';
import prisma from '../config/database';

export class EvidenceController {
  /**
   * POST /api/evidence/upload
   * Handles multipart evidence artifact upload, staging, SHA-256 calculation,
   * PostgreSQL reference commit, and promotion.
   */
  async upload(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.file) {
        res.status(400).json({
          success: false,
          error: { code: 'FILE_MISSING', message: 'No file provided in multipart upload.' },
        });
        return;
      }

      const {
        projectId,
        decisionId,
        title,
        type,
        summary,
        referenceType,
        relevanceScore,
      } = req.body;

      if (!projectId) {
        res.status(400).json({
          success: false,
          error: { code: 'PROJECT_ID_REQUIRED', message: 'Field "projectId" is required.' },
        });
        return;
      }

      if (!title || !summary) {
        res.status(400).json({
          success: false,
          error: { code: 'METADATA_REQUIRED', message: 'Fields "title" and "summary" are required.' },
        });
        return;
      }

      // Authorization-ready user context (ready for Phase 3.3 JWT auth middleware)
      const user = (req as any).user || {
        userId: 'a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11',
        name: 'Elena Rostova',
        email: 'elena.rostova@causechain.internal',
      };

      const fileStream = Readable.from(req.file.buffer);

      const result = await evidenceIngestionService.ingestEvidence({
        stream: fileStream,
        originalFilename: req.file.originalname,
        mimeType: req.file.mimetype,
        projectId,
        decisionId: decisionId || undefined,
        title,
        type: (type as EvidenceType) || 'benchmark',
        summary,
        user,
        referenceType,
        relevanceScore: relevanceScore ? parseInt(relevanceScore, 10) : undefined,
      });

      res.status(201).json({
        success: true,
        data: result,
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/evidence/:id
   * Retrieves sanitized evidence metadata without disclosing absolute filesystem paths.
   */
  async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const doc = await evidenceDocumentRepository.findById(id);

      if (!doc) {
        res.status(404).json({
          success: false,
          error: { code: 'EVIDENCE_NOT_FOUND', message: `Evidence document '${id}' not found.` },
        });
        return;
      }

      // Strip internal filesystem paths from client response
      const sanitized = {
        id: doc._id.toString(),
        title: doc.title,
        fileName: doc.file_name,
        fileSizeBytes: doc.file_size_bytes,
        mimeType: doc.mime_type,
        checksumSha256: doc.checksum_sha256,
        type: doc.type,
        verificationStatus: doc.verification_status,
        ingestionStatus: doc.ingestion_status,
        confidenceScore: doc.confidence_score,
        summary: doc.summary,
        extractedContent: doc.extracted_content,
        linkedDecisions: doc.linked_decisions,
        projectId: doc.project_id,
        uploadedBy: doc.uploaded_by,
        createdAt: doc.created_at,
        updatedAt: doc.updated_at,
      };

      res.status(200).json({
        success: true,
        data: sanitized,
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/projects/:projectId/evidence
   * Queries project evidence artifacts with pagination, filtering, and text search.
   */
  async listByProject(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const projectId = Array.isArray(req.params.projectId) ? req.params.projectId[0] : req.params.projectId;
      const {
        decisionId,
        type,
        verificationStatus,
        search,
        page = '1',
        limit = '20',
      } = req.query;

      const pageNum = Math.max(1, parseInt(page as string, 10) || 1);
      const limitNum = Math.min(100, Math.max(1, parseInt(limit as string, 10) || 20));
      const skip = (pageNum - 1) * limitNum;

      const result = await evidenceDocumentRepository.findMany({
        projectId,
        decisionId: typeof decisionId === 'string' ? decisionId : undefined,
        type: type as EvidenceType | undefined,
        verificationStatus: verificationStatus as any,
        ingestionStatus: 'active',
        search: typeof search === 'string' ? search : undefined,
        skip,
        limit: limitNum,
      });

      const sanitizedDocs = result.documents.map((doc) => ({
        id: doc._id.toString(),
        title: doc.title,
        fileName: doc.file_name,
        fileSizeBytes: doc.file_size_bytes,
        mimeType: doc.mime_type,
        checksumSha256: doc.checksum_sha256,
        type: doc.type,
        verificationStatus: doc.verification_status,
        confidenceScore: doc.confidence_score,
        summary: doc.summary,
        linkedDecisions: doc.linked_decisions,
        projectId: doc.project_id,
        createdAt: doc.created_at,
      }));

      res.status(200).json({
        success: true,
        data: sanitizedDocs,
        meta: {
          total: result.total,
          page: pageNum,
          limit: limitNum,
          totalPages: Math.ceil(result.total / limitNum),
        },
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/decisions/:decisionId/evidence
   * Links an existing MongoDB evidence document to a decision in PostgreSQL.
   */
  async linkToDecision(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const decisionId = Array.isArray(req.params.decisionId) ? req.params.decisionId[0] : req.params.decisionId;
      const { mongoEvidenceId, referenceType, relevanceScore } = req.body;

      if (!mongoEvidenceId) {
        res.status(400).json({
          success: false,
          error: { code: 'EVIDENCE_ID_REQUIRED', message: 'Field "mongoEvidenceId" is required.' },
        });
        return;
      }

      const doc = await evidenceDocumentRepository.findById(String(mongoEvidenceId));
      if (!doc) {
        res.status(404).json({
          success: false,
          error: { code: 'EVIDENCE_NOT_FOUND', message: `Evidence '${mongoEvidenceId}' not found.` },
        });
        return;
      }

      // Commit relational reference in PostgreSQL
      const ref = await prisma.$transaction(async (tx) => {
        const existing = await tx.decisionEvidenceRef.findUnique({
          where: {
            decisionId_mongoEvidenceId: { decisionId, mongoEvidenceId: String(mongoEvidenceId) },
          },
        });
        if (existing) return existing;

        return tx.decisionEvidenceRef.create({
          data: {
            decisionId,
            mongoEvidenceId: String(mongoEvidenceId),
            checksumSha256: doc.checksum_sha256,
            referenceType: referenceType || 'corroborating_proof',
            relevanceScore: relevanceScore ?? 95,
          },
        });
      });

      // If document was quarantined, restore active file and status
      if (doc.ingestion_status === 'quarantined') {
        const quarantinedPath = await localFileStorageService.findQuarantinedFile(doc.checksum_sha256);
        if (quarantinedPath) {
          await localFileStorageService.restoreQuarantinedFile(
            quarantinedPath,
            doc.project_id,
            doc.checksum_sha256,
            'pdf'
          );
        }
        await evidenceDocumentRepository.restoreFromQuarantine(String(mongoEvidenceId));
      }

      // Update MongoDB linked decisions array
      await evidenceDocumentRepository.linkDecision(String(mongoEvidenceId), decisionId);

      res.status(201).json({
        success: true,
        data: {
          refId: ref.id,
          decisionId,
          mongoEvidenceId: String(mongoEvidenceId),
          checksumSha256: doc.checksum_sha256,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/evidence/:id/download
   * Streams binary file from local storage with sanitized headers.
   */
  async download(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const doc = await evidenceDocumentRepository.findById(id);

      if (!doc) {
        res.status(404).json({
          success: false,
          error: { code: 'EVIDENCE_NOT_FOUND', message: `Evidence '${id}' not found.` },
        });
        return;
      }

      const fileStream = await localFileStorageService.getFileStream(doc.storage_path);

      res.setHeader('Content-Type', doc.mime_type);
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${encodeURIComponent(doc.file_name)}"`
      );
      res.setHeader('Content-Length', doc.file_size_bytes);

      fileStream.pipe(res);
    } catch (err: any) {
      if (err.message?.includes('File not found')) {
        res.status(404).json({
          success: false,
          error: { code: 'FILE_NOT_FOUND_ON_DISK', message: 'Binary artifact not found on disk.' },
        });
        return;
      }
      next(err);
    }
  }

  /**
   * DELETE /api/decisions/:decisionId/evidence/:mongoEvidenceId
   * Requests unlinking/deletion of an evidence reference adhering to the Two-Phase Safe Deletion Protocol.
   */
  async deleteReference(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const decisionId = Array.isArray(req.params.decisionId) ? req.params.decisionId[0] : req.params.decisionId;
      const mongoEvidenceId = Array.isArray(req.params.mongoEvidenceId) ? req.params.mongoEvidenceId[0] : req.params.mongoEvidenceId;

      const result = await evidenceDeletionService.requestEvidenceDeletion(
        decisionId,
        mongoEvidenceId
      );

      if (result.status === 'not_found') {
        res.status(404).json({
          success: false,
          error: { code: 'EVIDENCE_NOT_FOUND', message: `Evidence '${mongoEvidenceId}' not found.` },
        });
        return;
      }

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/evidence/:id/status
   * Checks evidence lifecycle, promotion state, and committed reference counts.
   */
  async getStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
      const doc = await evidenceDocumentRepository.findById(id);

      if (!doc) {
        res.status(404).json({
          success: false,
          error: { code: 'EVIDENCE_NOT_FOUND', message: `Evidence '${id}' not found.` },
        });
        return;
      }

      const committedReferences = await decisionRepository.countReferencesByChecksum(
        doc.checksum_sha256
      );

      res.status(200).json({
        success: true,
        data: {
          id: doc._id.toString(),
          ingestionStatus: doc.ingestion_status,
          verificationStatus: doc.verification_status,
          syncStatus: doc.ingestion_status === 'active' ? 'synced' : 'promotion_pending',
          reconciliationRetries: doc.reconciliation_retries || 0,
          committedReferences,
          promotedAt: doc.promoted_at,
          lastReconciliationAt: doc.last_reconciliation_at,
        },
      });
    } catch (err) {
      next(err);
    }
  }
}

export const evidenceController = new EvidenceController();
