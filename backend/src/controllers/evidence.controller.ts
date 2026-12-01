import { Request, Response, NextFunction } from 'express';
import { Readable } from 'stream';
import { PrismaClient } from '../lib/prisma';
import {
  EvidenceIngestionService,
  evidenceIngestionService,
} from '../services/evidenceIngestion.service';
import {
  EvidenceDeletionService,
  evidenceDeletionService,
} from '../services/evidenceDeletion.service';
import {
  EvidenceDocumentRepository,
  evidenceDocumentRepository,
} from '../repositories/mongo/evidenceDocument.repository';
import {
  DecisionRepository,
  decisionRepository,
} from '../repositories/decision.repository';
import {
  IFileStorageService,
} from '../services/storage/fileStorage.interface';
import { activeStorageService } from '../services/storage/storageFactory';
import { EvidenceType } from '../models/evidenceDocument.model';
import prisma from '../config/database';
import { config, isStagingMongoDeferred } from '../config/env';
import { AuthenticationRequiredError } from '../errors/auth.errors';
import { ProjectAccessDeniedError } from '../errors/rbac.errors';
import {
  MissingParameterError,
  MalformedUuidError,
  MalformedObjectIdError,
  DecisionNotFoundError,
  EvidenceNotFoundError,
} from '../errors/validation.errors';
import { isValidUuid, isValidObjectId } from '../middleware/validateParams';
import { realtimeService } from '../realtime/realtime.service';
import { REALTIME_EVENT_TYPES } from '../realtime/realtime.types';
import '../types/entities';

export class EvidenceController {
  constructor(
    private readonly ingestionService: EvidenceIngestionService = evidenceIngestionService,
    private readonly deletionService: EvidenceDeletionService = evidenceDeletionService,
    private readonly evidenceDocRepo: EvidenceDocumentRepository = evidenceDocumentRepository,
    private readonly decisionRepo: DecisionRepository = decisionRepository,
    private readonly storageService: IFileStorageService = activeStorageService,
    private readonly db: PrismaClient = prisma
  ) {}

  /**
   * POST /api/evidence/upload
   * Handles multipart evidence artifact upload, staging, SHA-256 calculation,
   * PostgreSQL reference commit, and promotion.
   *
   * Security Hardening (Stage 3.1):
   * - Strict authentication required (no hardcoded fallback).
   * - Derives user identity strictly from req.user.id.
   * - Uses authoritative req.project.id when available, rejecting body spoofing.
   * - Strict format validation on optional decisionId and projectId.
   */
  async upload(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      // 0. Option C Staging Profile Guard: Defense-in-depth against file upload and storage access
      if (isStagingMongoDeferred(config)) {
        res.status(503).json({
          status: 'degraded',
          statusCode: 503,
          code: 'FEATURE_DEFERRED_STAGING',
          message:
            'Evidence document storage and ingestion require MongoDB, which is deferred in the Option C staging profile.',
          remediation:
            'Deploy MongoDB Atlas M0 and configure MONGODB_URI to enable evidence ingestion.',
        });
        return;
      }

      // 1. Strict Authentication Enforcement (STEP 2)
      if (!req.user) {
        throw new AuthenticationRequiredError();
      }

      // 2. Validate Multipart File Presence
      if (!req.file) {
        throw new MissingParameterError('file', 'No file provided in multipart upload.');
      }

      // 3. Authoritative Project Context Resolution
      let projectId: string;
      if (req.project?.id) {
        projectId = req.project.id;
        // If client also supplied a body projectId, verify it does not contradict authoritative context
        if (req.body?.projectId && typeof req.body.projectId === 'string') {
          const bodyProjectId = req.body.projectId.trim();
          if (bodyProjectId !== projectId) {
            throw new ProjectAccessDeniedError(
              'Access denied: request targets a different project context.'
            );
          }
        }
      } else if (req.body?.projectId && typeof req.body.projectId === 'string') {
        const rawProjectId = req.body.projectId.trim();
        if (!isValidUuid(rawProjectId)) {
          throw new MalformedUuidError('projectId');
        }
        projectId = rawProjectId;
      } else {
        throw new MissingParameterError('projectId', 'Field "projectId" is required.');
      }

      // 4. Validate Metadata Fields
      const {
        decisionId,
        title,
        type,
        summary,
        referenceType,
        relevanceScore,
      } = req.body;

      if (!title || typeof title !== 'string' || !title.trim()) {
        throw new MissingParameterError('title', 'Field "title" is required.');
      }

      if (!summary || typeof summary !== 'string' || !summary.trim()) {
        throw new MissingParameterError('summary', 'Field "summary" is required.');
      }

      // Validate optional decisionId if provided
      let validatedDecisionId: string | undefined;
      if (decisionId !== undefined && decisionId !== null && decisionId !== '') {
        if (typeof decisionId !== 'string' || !isValidUuid(decisionId.trim())) {
          throw new MalformedUuidError('decisionId');
        }
        validatedDecisionId = decisionId.trim();
      }

      // 5. Authoritative Identity Mapping (Zero Fallback)
      const user = {
        userId: req.user.id,
        name: req.user.name,
        email: req.user.email,
      };

      const fileStream = Readable.from(req.file.buffer);

      const result = await this.ingestionService.ingestEvidence({
        stream: fileStream,
        originalFilename: req.file.originalname,
        mimeType: req.file.mimetype,
        projectId,
        decisionId: validatedDecisionId,
        title: title.trim(),
        type: (type as EvidenceType) || 'benchmark',
        summary: summary.trim(),
        user,
        referenceType,
        relevanceScore: relevanceScore ? parseInt(relevanceScore, 10) : undefined,
      });

      // Publish real-time EVIDENCE_UPLOADED event
      try {
        await realtimeService.recordAndBroadcast(projectId, REALTIME_EVENT_TYPES.EVIDENCE_UPLOADED, {
          id: (result as any).id || (result as any).evidenceId,
          fileName: req.file.originalname,
          mimeType: req.file.mimetype,
          decisionId: validatedDecisionId,
          title: title.trim(),
          uploadedAt: new Date().toISOString(),
        });
      } catch (rtErr: any) {
        // Non-blocking
      }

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
   *
   * Security Hardening (Stage 3.1):
   * - Strict authentication required.
   * - Strict ObjectId format validation.
   * - Project boundary verification against req.project context.
   */
  async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new AuthenticationRequiredError();
      }

      const paramValue = req.params.evidenceId || req.params.id;
      const paramName = req.params.evidenceId ? 'evidenceId' : 'id';
      const rawId = Array.isArray(paramValue) ? paramValue[0] : paramValue;
      if (!rawId || typeof rawId !== 'string') {
        throw new MissingParameterError(paramName);
      }
      if (!isValidObjectId(rawId)) {
        throw new MalformedObjectIdError(paramName);
      }
      const id = rawId;

      const doc =
        req.resolvedEvidence || (await this.evidenceDocRepo.findById(id));

      if (!doc) {
        throw new EvidenceNotFoundError();
      }

      // Cross-project access prevention & anti-enumeration
      if (req.project && doc.project_id !== req.project.id) {
        throw new EvidenceNotFoundError();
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
   *
   * Security Hardening (Stage 3.1):
   * - Strict authentication required.
   * - Strict UUID format validation on projectId and optional decisionId.
   * - Alignment check against req.project context.
   */
  async listByProject(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new AuthenticationRequiredError();
      }

      const rawProjectId = Array.isArray(req.params.projectId)
        ? req.params.projectId[0]
        : req.params.projectId;

      if (!rawProjectId || typeof rawProjectId !== 'string') {
        throw new MissingParameterError('projectId');
      }
      if (!isValidUuid(rawProjectId)) {
        throw new MalformedUuidError('projectId');
      }
      const projectId = rawProjectId;

      // Project context alignment
      if (req.project && projectId !== req.project.id) {
        throw new ProjectAccessDeniedError(
          'Access denied: you do not have access to the specified project.'
        );
      }

      const {
        decisionId,
        type,
        verificationStatus,
        search,
        page = '1',
        limit = '20',
      } = req.query;

      // Validate decisionId filter if provided
      if (decisionId !== undefined && decisionId !== null && decisionId !== '') {
        if (typeof decisionId !== 'string' || !isValidUuid(decisionId)) {
          throw new MalformedUuidError('decisionId');
        }
      }

      const pageNum = Math.max(1, parseInt(page as string, 10) || 1);
      const limitNum = Math.min(100, Math.max(1, parseInt(limit as string, 10) || 20));
      const skip = (pageNum - 1) * limitNum;

      const result = await this.evidenceDocRepo.findMany({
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
   *
   * Security Hardening (Stage 3.1 & STEP 3):
   * - Strict authentication required.
   * - Strict UUID validation on decisionId and ObjectId on mongoEvidenceId.
   * - Authoritative decision lookup in PostgreSQL.
   * - Authoritative evidence lookup in MongoDB.
   * - Enforces that decision and evidence belong to the exact same project.
   * - Enforces alignment with verified req.project context.
   * - Rejects cross-project linking before any write occurs.
   */
  async linkToDecision(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      // 1. Strict Authentication Enforcement
      if (!req.user) {
        throw new AuthenticationRequiredError();
      }

      // 2. Validate decisionId parameter
      const rawDecisionId = Array.isArray(req.params.decisionId)
        ? req.params.decisionId[0]
        : req.params.decisionId;

      if (!rawDecisionId || typeof rawDecisionId !== 'string') {
        throw new MissingParameterError('decisionId', 'Route parameter "decisionId" is required.');
      }
      if (!isValidUuid(rawDecisionId)) {
        throw new MalformedUuidError('decisionId');
      }
      const decisionId = rawDecisionId;

      // 3. Validate mongoEvidenceId / evidenceId body parameter
      const rawEvidenceId = req.body?.mongoEvidenceId || req.body?.evidenceId;
      const paramName =
        req.body?.mongoEvidenceId !== undefined ? 'mongoEvidenceId' : 'evidenceId';
      if (!rawEvidenceId || typeof rawEvidenceId !== 'string') {
        throw new MissingParameterError(paramName, `Field "${paramName}" is required.`);
      }
      const mongoEvidenceId = rawEvidenceId.trim();
      if (!isValidObjectId(mongoEvidenceId)) {
        throw new MalformedObjectIdError(paramName);
      }

      const { referenceType, relevanceScore } = req.body;

      // 4. Authoritative PostgreSQL Decision Lookup
      const decision =
        req.resolvedDecision || (await this.decisionRepo.findById(decisionId, false));
      if (!decision) {
        throw new DecisionNotFoundError();
      }

      // 5. Project Context Verification for Decision
      if (req.project && decision.projectId !== req.project.id) {
        throw new ProjectAccessDeniedError(
          'Access denied: decision does not belong to the authorized project.'
        );
      }

      // 6. Authoritative MongoDB Evidence Lookup
      const doc =
        req.resolvedEvidence || (await this.evidenceDocRepo.findById(mongoEvidenceId));
      if (!doc) {
        throw new EvidenceNotFoundError();
      }

      // 7. Prevent Cross-Project Evidence Linking (STEP 3)
      // Both entities MUST belong to the exact same project
      if (doc.project_id !== decision.projectId) {
        throw new ProjectAccessDeniedError(
          'Access denied: evidence artifact and decision belong to different projects.'
        );
      }

      // 8. Commit relational reference in PostgreSQL
      const ref = await this.db.$transaction(async (tx) => {
        const existing = await tx.decisionEvidenceRef.findUnique({
          where: {
            decisionId_mongoEvidenceId: { decisionId, mongoEvidenceId },
          },
        });
        if (existing) return existing;

        return tx.decisionEvidenceRef.create({
          data: {
            decisionId,
            mongoEvidenceId,
            checksumSha256: doc.checksum_sha256,
            referenceType: referenceType || 'corroborating_proof',
            relevanceScore: relevanceScore ?? 95,
          },
        });
      });

      // 9. If document was quarantined, restore active file and status
      if (doc.ingestion_status === 'quarantined') {
        const quarantinedPath = await this.storageService.findQuarantinedFile(doc.checksum_sha256);
        if (quarantinedPath) {
          await this.storageService.restoreQuarantinedFile(
            quarantinedPath,
            doc.project_id,
            doc.checksum_sha256,
            'pdf'
          );
        }
        await this.evidenceDocRepo.restoreFromQuarantine(mongoEvidenceId);
      }

      // 10. Update MongoDB linked decisions array
      await this.evidenceDocRepo.linkDecision(mongoEvidenceId, decisionId);

      // Publish real-time EVIDENCE_LINKED event
      try {
        await realtimeService.recordAndBroadcast(decision.projectId, REALTIME_EVENT_TYPES.EVIDENCE_LINKED, {
          refId: ref.id,
          decisionId,
          mongoEvidenceId,
          checksumSha256: doc.checksum_sha256,
        });
      } catch (rtErr: any) {
        // Non-blocking
      }

      res.status(201).json({
        success: true,
        data: {
          refId: ref.id,
          decisionId,
          mongoEvidenceId,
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
   *
   * Security Hardening (Stage 3.1):
   * - Strict authentication required.
   * - Strict ObjectId format validation.
   * - Project boundary check against req.project context.
   */
  async download(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new AuthenticationRequiredError();
      }

      const paramValue = req.params.evidenceId || req.params.id;
      const paramName = req.params.evidenceId ? 'evidenceId' : 'id';
      const rawId = Array.isArray(paramValue) ? paramValue[0] : paramValue;
      if (!rawId || typeof rawId !== 'string') {
        throw new MissingParameterError(paramName);
      }
      if (!isValidObjectId(rawId)) {
        throw new MalformedObjectIdError(paramName);
      }
      const id = rawId;

      const doc =
        req.resolvedEvidence || (await this.evidenceDocRepo.findById(id));

      if (!doc) {
        throw new EvidenceNotFoundError();
      }

      // Cross-project access prevention & anti-enumeration
      if (req.project && doc.project_id !== req.project.id) {
        throw new EvidenceNotFoundError();
      }

      const fileStream = await this.storageService.getFileStream(doc.storage_path);

      const rawFileName = doc.file_name || 'evidence_artifact';
      const sanitizedFileName =
        rawFileName
          .replace(/[/\\?%*:|"<>]/g, '_')
          .replace(/[\r\n\0]/g, '')
          .trim() || 'evidence_artifact';

      res.setHeader('Content-Type', doc.mime_type);
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${sanitizedFileName}"; filename*=UTF-8''${encodeURIComponent(sanitizedFileName)}`
      );
      res.setHeader('Content-Length', doc.file_size_bytes);

      fileStream.pipe(res);
    } catch (err: any) {
      if (err.message?.includes('File not found')) {
        throw new EvidenceNotFoundError('Binary artifact not found on disk.');
      }
      next(err);
    }
  }

  /**
   * DELETE /api/decisions/:decisionId/evidence/:mongoEvidenceId
   * Requests unlinking/deletion of an evidence reference adhering to the Two-Phase Safe Deletion Protocol.
   *
   * Security Hardening (Stage 3.1):
   * - Strict authentication required.
   * - Strict format validation on decisionId (UUID) and mongoEvidenceId (ObjectId).
   * - Validates decision and evidence existence and project boundary alignment.
   */
  async deleteReference(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new AuthenticationRequiredError();
      }

      const rawDecisionId = Array.isArray(req.params.decisionId)
        ? req.params.decisionId[0]
        : req.params.decisionId;
      const paramEvidenceValue = req.params.mongoEvidenceId || req.params.evidenceId;
      const paramEvidenceName = req.params.mongoEvidenceId ? 'mongoEvidenceId' : 'evidenceId';
      const rawEvidenceId = Array.isArray(paramEvidenceValue)
        ? paramEvidenceValue[0]
        : paramEvidenceValue;

      if (!rawDecisionId || typeof rawDecisionId !== 'string') {
        throw new MissingParameterError('decisionId');
      }
      if (!isValidUuid(rawDecisionId)) {
        throw new MalformedUuidError('decisionId');
      }
      const decisionId = rawDecisionId;

      if (!rawEvidenceId || typeof rawEvidenceId !== 'string') {
        throw new MissingParameterError(paramEvidenceName);
      }
      if (!isValidObjectId(rawEvidenceId)) {
        throw new MalformedObjectIdError(paramEvidenceName);
      }
      const mongoEvidenceId = rawEvidenceId;

      // Authoritative Decision Lookup
      const decision =
        req.resolvedDecision || (await this.decisionRepo.findById(decisionId, false));
      if (!decision) {
        throw new DecisionNotFoundError();
      }

      if (req.project && decision.projectId !== req.project.id) {
        throw new ProjectAccessDeniedError(
          'Access denied: decision does not belong to the authorized project.'
        );
      }

      // Authoritative Evidence Lookup
      const doc =
        req.resolvedEvidence || (await this.evidenceDocRepo.findById(mongoEvidenceId));
      if (!doc) {
        throw new EvidenceNotFoundError();
      }

      if (doc.project_id !== decision.projectId) {
        throw new ProjectAccessDeniedError(
          'Access denied: evidence does not belong to the specified project.'
        );
      }

      const result = await this.deletionService.requestEvidenceDeletion(
        decisionId,
        mongoEvidenceId
      );

      if (result.status === 'not_found') {
        throw new EvidenceNotFoundError();
      }

      // Publish real-time EVIDENCE_STATUS_CHANGED event
      try {
        await realtimeService.recordAndBroadcast(decision.projectId, REALTIME_EVENT_TYPES.EVIDENCE_STATUS_CHANGED, {
          decisionId,
          mongoEvidenceId,
          status: result.status,
        });
      } catch (rtErr: any) {
        // Non-blocking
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
   *
   * Security Hardening (Stage 3.1):
   * - Strict authentication required.
   * - Strict ObjectId format validation.
   * - Project boundary check against req.project context.
   */
  async getStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new AuthenticationRequiredError();
      }

      const paramValue = req.params.evidenceId || req.params.id;
      const paramName = req.params.evidenceId ? 'evidenceId' : 'id';
      const rawId = Array.isArray(paramValue) ? paramValue[0] : paramValue;
      if (!rawId || typeof rawId !== 'string') {
        throw new MissingParameterError(paramName);
      }
      if (!isValidObjectId(rawId)) {
        throw new MalformedObjectIdError(paramName);
      }
      const id = rawId;

      const doc =
        req.resolvedEvidence || (await this.evidenceDocRepo.findById(id));

      if (!doc) {
        throw new EvidenceNotFoundError();
      }

      // Cross-project access prevention & anti-enumeration
      if (req.project && doc.project_id !== req.project.id) {
        throw new EvidenceNotFoundError();
      }

      const committedReferences = await this.decisionRepo.countReferencesByChecksum(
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
