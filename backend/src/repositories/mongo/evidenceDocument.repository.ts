import { FilterQuery } from 'mongoose';
import {
  EvidenceDocumentModel,
  IEvidenceDocument,
  IngestionStatus,
  VerificationStatus,
  EvidenceType,
} from '../../models/evidenceDocument.model';
import { IClock, systemClock } from '../../utils/clock';

export interface CreateEvidenceDocumentData {
  title: string;
  file_name: string;
  file_size_bytes: number;
  mime_type: string;
  storage_path: string;
  checksum_sha256: string;
  type: EvidenceType;
  verification_status?: VerificationStatus;
  ingestion_status?: IngestionStatus;
  confidence_score?: number;
  summary: string;
  extracted_content?: {
    raw_text?: string;
    key_metrics?: Record<string, any>;
    cited_clauses?: string[];
  };
  linked_decisions: string[];
  project_id: string;
  uploaded_by: {
    user_id: string;
    name: string;
    email: string;
  };
  source_url?: string;
}

export interface EvidenceQueryOptions {
  projectId?: string;
  decisionId?: string;
  type?: EvidenceType;
  verificationStatus?: VerificationStatus;
  ingestionStatus?: IngestionStatus;
  search?: string;
  skip?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export interface VerificationStats {
  category: string;
  total_count: number;
  verified_count: number;
  verification_percentage: number;
  avg_confidence: number;
}

export class EvidenceDocumentRepository {
  constructor(private readonly clock: IClock = systemClock) {}

  /**
   * Create an evidence document metadata record in MongoDB.
   */
  async create(data: CreateEvidenceDocumentData): Promise<IEvidenceDocument> {
    return EvidenceDocumentModel.create({
      ...data,
      checksum_sha256: data.checksum_sha256.toLowerCase().trim(),
    });
  }

  /**
   * Find an evidence document by its MongoDB ObjectId.
   */
  async findById(id: string): Promise<IEvidenceDocument | null> {
    return EvidenceDocumentModel.findById(id).exec();
  }

  /**
   * Find an evidence document by its exact SHA-256 cryptographic checksum.
   */
  async findByChecksum(checksum_sha256: string): Promise<IEvidenceDocument | null> {
    return EvidenceDocumentModel.findOne({
      checksum_sha256: checksum_sha256.toLowerCase().trim(),
    }).exec();
  }

  /**
   * List evidence documents supporting or contesting a specific decision.
   */
  async findByDecisionId(
    decisionId: string,
    ingestionStatus: IngestionStatus = 'active'
  ): Promise<IEvidenceDocument[]> {
    return EvidenceDocumentModel.find({
      linked_decisions: decisionId,
      ingestion_status: ingestionStatus,
    })
      .sort({ created_at: -1 })
      .exec();
  }

  /**
   * Query evidence documents with filtering, full-text search, pagination, and sorting.
   */
  async findMany(
    options: EvidenceQueryOptions = {}
  ): Promise<{ documents: IEvidenceDocument[]; total: number }> {
    const {
      projectId,
      decisionId,
      type,
      verificationStatus,
      ingestionStatus,
      search,
      skip = 0,
      limit = 20,
      sortBy = 'created_at',
      sortOrder = 'desc',
    } = options;

    const query: FilterQuery<IEvidenceDocument> = {};

    if (projectId) query.project_id = projectId;
    if (decisionId) query.linked_decisions = decisionId;
    if (type) query.type = type;
    if (verificationStatus) query.verification_status = verificationStatus;
    if (ingestionStatus) query.ingestion_status = ingestionStatus;

    if (search) {
      query.$text = { $search: search };
    }

    const sortOption: Record<string, 1 | -1> = {
      [sortBy]: sortOrder === 'asc' ? 1 : -1,
    };

    const [documents, total] = await Promise.all([
      EvidenceDocumentModel.find(query)
        .sort(sortOption)
        .skip(skip)
        .limit(limit)
        .exec(),
      EvidenceDocumentModel.countDocuments(query).exec(),
    ]);

    return { documents, total };
  }

  /**
   * Idempotently promote a staged evidence document to active status.
   * If workerId is provided, enforces that the worker still owns the reconciliation claim.
   */
  async promoteToActive(id: string, workerId?: string): Promise<IEvidenceDocument | null> {
    const query: Record<string, any> = { _id: id, ingestion_status: 'staged' };
    if (workerId) {
      query.reconciliation_worker_id = workerId;
    }

    return EvidenceDocumentModel.findOneAndUpdate(
      query,
      {
        $set: { ingestion_status: 'active', promoted_at: this.clock.now() },
        $unset: { reconciliation_worker_id: '', reconciliation_locked_until: '' },
      },
      { new: true }
    ).exec();
  }

  /**
   * Atomically acquires a distributed lease on a staged document for a reconciliation worker.
   * Prevents concurrent workers from processing the same document.
   */
  async claimForReconciliation(
    docId: string,
    workerId: string,
    leaseDurationMs = 30000
  ): Promise<IEvidenceDocument | null> {
    const now = this.clock.now();
    const lockExpiry = new Date(now.getTime() + leaseDurationMs);

    return EvidenceDocumentModel.findOneAndUpdate(
      {
        _id: docId,
        ingestion_status: 'staged',
        $or: [
          { reconciliation_locked_until: { $exists: false } },
          { reconciliation_locked_until: { $lte: now } },
          { reconciliation_worker_id: workerId },
        ],
      },
      {
        $set: {
          reconciliation_worker_id: workerId,
          reconciliation_locked_until: lockExpiry,
        },
      },
      { new: true }
    ).exec();
  }

  /**
   * Checks whether the specified worker currently holds an active, unexpired claim on the document.
   */
  async isReconciliationClaimValid(docId: string, workerId: string): Promise<boolean> {
    const now = this.clock.now();
    const doc = await EvidenceDocumentModel.findOne({
      _id: docId,
      reconciliation_worker_id: workerId,
      reconciliation_locked_until: { $gt: now },
    }).exec();

    return doc !== null;
  }

  /**
   * Releases reconciliation lease for a document.
   */
  async releaseReconciliationClaim(docId: string, workerId: string): Promise<void> {
    await EvidenceDocumentModel.updateOne(
      { _id: docId, reconciliation_worker_id: workerId },
      { $unset: { reconciliation_worker_id: '', reconciliation_locked_until: '' } }
    ).exec();
  }

  /**
   * Find staged evidence documents older than a specified cutoff date for reconciliation.
   */
  async findStagedCandidates(cutoffDate: Date): Promise<IEvidenceDocument[]> {
    return EvidenceDocumentModel.find({
      ingestion_status: 'staged',
      created_at: { $lt: cutoffDate },
    }).exec();
  }

  /**
   * Record a failed reconciliation retry attempt.
   */
  async incrementRetry(id: string, error?: string): Promise<IEvidenceDocument | null> {
    return EvidenceDocumentModel.findOneAndUpdate(
      { _id: id, ingestion_status: 'staged' },
      {
        $inc: { reconciliation_retries: 1 },
        $set: {
          last_reconciliation_at: new Date(),
          ...(error && { reconciliation_error: error }),
        },
        $unset: { reconciliation_worker_id: '', reconciliation_locked_until: '' },
      },
      { new: true }
    ).exec();
  }

  /**
   * Mark an evidence document as failed recovery after exhausting retry limits.
   */
  async markFailedRecovery(id: string, error?: string): Promise<IEvidenceDocument | null> {
    return EvidenceDocumentModel.findOneAndUpdate(
      { _id: id, ingestion_status: 'staged' },
      {
        $set: {
          ingestion_status: 'failed_recovery',
          last_reconciliation_at: new Date(),
          ...(error && { reconciliation_error: error }),
        },
        $unset: { reconciliation_worker_id: '', reconciliation_locked_until: '' },
      },
      { new: true }
    ).exec();
  }

  /**
   * Mark an evidence document as quarantined during two-phase deletion.
   */
  async markQuarantined(id: string): Promise<IEvidenceDocument | null> {
    return EvidenceDocumentModel.findOneAndUpdate(
      { _id: id, ingestion_status: { $ne: 'quarantined' } },
      { $set: { ingestion_status: 'quarantined' } },
      { new: true }
    ).exec();
  }

  /**
   * Restores a quarantined evidence document back to active status.
   */
  async restoreFromQuarantine(id: string): Promise<IEvidenceDocument | null> {
    return EvidenceDocumentModel.findOneAndUpdate(
      { _id: id, ingestion_status: 'quarantined' },
      { $set: { ingestion_status: 'active', promoted_at: new Date() } },
      { new: true }
    ).exec();
  }

  /**
   * Link an existing evidence document to a decision (idempotent).
   */
  async linkDecision(id: string, decisionId: string): Promise<IEvidenceDocument | null> {
    return EvidenceDocumentModel.findByIdAndUpdate(
      id,
      { $addToSet: { linked_decisions: decisionId } },
      { new: true }
    ).exec();
  }

  /**
   * Unlink a decision from an evidence document.
   */
  async unlinkDecision(id: string, decisionId: string): Promise<IEvidenceDocument | null> {
    return EvidenceDocumentModel.findByIdAndUpdate(
      id,
      { $pull: { linked_decisions: decisionId } },
      { new: true }
    ).exec();
  }

  /**
   * Update evidence document fields.
   */
  async update(
    id: string,
    data: Partial<CreateEvidenceDocumentData>
  ): Promise<IEvidenceDocument | null> {
    return EvidenceDocumentModel.findByIdAndUpdate(
      id,
      { $set: data },
      { new: true }
    ).exec();
  }

  /**
   * Delete an evidence document record.
   */
  async delete(id: string): Promise<IEvidenceDocument | null> {
    return EvidenceDocumentModel.findByIdAndDelete(id).exec();
  }

  /**
   * Execute multi-stage aggregation pipeline calculating evidence verification ratios by category.
   */
  async getVerificationStatsByCategory(projectId?: string): Promise<VerificationStats[]> {
    const matchStage: Record<string, any> = { ingestion_status: 'active' };
    if (projectId) {
      matchStage.project_id = projectId;
    }

    return EvidenceDocumentModel.aggregate<VerificationStats>([
      { $match: matchStage },
      {
        $group: {
          _id: '$type',
          total_count: { $sum: 1 },
          verified_count: {
            $sum: { $cond: [{ $eq: ['$verification_status', 'verified'] }, 1, 0] },
          },
          avg_confidence: { $avg: '$confidence_score' },
        },
      },
      {
        $project: {
          _id: 0,
          category: '$_id',
          total_count: 1,
          verified_count: 1,
          verification_percentage: {
            $round: [
              { $multiply: [{ $divide: ['$verified_count', '$total_count'] }, 100] },
              1,
            ],
          },
          avg_confidence: { $round: ['$avg_confidence', 1] },
        },
      },
      { $sort: { total_count: -1 } },
    ]).exec();
  }
}

export const evidenceDocumentRepository = new EvidenceDocumentRepository();
