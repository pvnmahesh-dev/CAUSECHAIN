import { Schema, model, Document, Model } from 'mongoose';

export type EvidenceType =
  | 'benchmark'
  | 'pr_diff'
  | 'architecture_rfc'
  | 'security_audit'
  | 'meeting_transcript'
  | 'metrics_snapshot';

export type VerificationStatus =
  | 'verified'
  | 'pending_analysis'
  | 'contradicted'
  | 'unverified';

export type IngestionStatus =
  | 'staged'
  | 'active'
  | 'archived'
  | 'failed_recovery'
  | 'quarantined';

export interface IEvidenceDocument extends Document {
  title: string;
  file_name: string;
  file_size_bytes: number;
  mime_type: string;
  storage_path: string; // Relative path on disk (e.g. storage/evidence/proj-1/...)
  checksum_sha256: string;
  type: EvidenceType;
  verification_status: VerificationStatus;
  ingestion_status: IngestionStatus;
  confidence_score: number;
  summary: string;
  extracted_content: {
    raw_text?: string;
    key_metrics?: Record<string, any>;
    cited_clauses?: string[];
  };
  linked_decisions: string[]; // PostgreSQL Decision UUIDs
  project_id: string; // PostgreSQL Project UUID
  uploaded_by: {
    user_id: string; // PostgreSQL User UUID
    name: string;
    email: string;
  };
  source_url?: string;
  reconciliation_retries?: number;
  promoted_at?: Date;
  last_reconciliation_at?: Date;
  reconciliation_error?: string;
  reconciliation_worker_id?: string;
  reconciliation_locked_until?: Date;
  created_at: Date;
  updated_at: Date;
}

const EvidenceDocumentSchema = new Schema<IEvidenceDocument>(
  {
    title: { type: String, required: true, trim: true, maxlength: 255 },
    file_name: { type: String, required: true, trim: true },
    file_size_bytes: { type: Number, required: true, min: 0 },
    mime_type: { type: String, required: true, trim: true },
    storage_path: { type: String, required: true, trim: true },
    checksum_sha256: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      match: /^[a-f0-9]{64}$/,
    },
    type: {
      type: String,
      required: true,
      enum: [
        'benchmark',
        'pr_diff',
        'architecture_rfc',
        'security_audit',
        'meeting_transcript',
        'metrics_snapshot',
      ],
    },
    verification_status: {
      type: String,
      required: true,
      enum: ['verified', 'pending_analysis', 'contradicted', 'unverified'],
      default: 'pending_analysis',
    },
    ingestion_status: {
      type: String,
      required: true,
      enum: ['staged', 'active', 'archived', 'failed_recovery', 'quarantined'],
      default: 'staged',
    },
    confidence_score: { type: Number, default: 0, min: 0, max: 100 },
    summary: { type: String, required: true, trim: true },
    extracted_content: {
      raw_text: { type: String },
      key_metrics: { type: Map, of: Schema.Types.Mixed },
      cited_clauses: [{ type: String }],
    },
    linked_decisions: [{ type: String, required: true }],
    project_id: { type: String, required: true, index: true },
    uploaded_by: {
      user_id: { type: String, required: true },
      name: { type: String, required: true, trim: true },
      email: { type: String, required: true, trim: true, lowercase: true },
    },
    source_url: { type: String, trim: true },
    reconciliation_retries: { type: Number, default: 0 },
    promoted_at: { type: Date },
    last_reconciliation_at: { type: Date },
    reconciliation_error: { type: String },
    reconciliation_worker_id: { type: String },
    reconciliation_locked_until: { type: Date },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
    collection: 'evidence_documents',
  }
);

// Indexes
EvidenceDocumentSchema.index({ checksum_sha256: 1 }, { unique: true });
EvidenceDocumentSchema.index({ linked_decisions: 1, verification_status: 1 });
EvidenceDocumentSchema.index({ ingestion_status: 1, created_at: 1 });
EvidenceDocumentSchema.index({
  'extracted_content.raw_text': 'text',
  title: 'text',
  summary: 'text',
});

export const EvidenceDocumentModel: Model<IEvidenceDocument> =
  model<IEvidenceDocument>('EvidenceDocument', EvidenceDocumentSchema);

export default EvidenceDocumentModel;
