import mongoose, { Schema, Document, Model } from 'mongoose';

export interface IReconciliationAuditLog extends Document {
  audit_id: string;
  actor_identity: string;
  operation: string;
  target: string;
  reason: string;
  result: 'SUCCESS' | 'FAILED';
  failure_details?: string;
  project_id?: string;
  sync_status: string;
  created_at: Date;
}

const ReconciliationAuditLogSchema = new Schema<IReconciliationAuditLog>(
  {
    audit_id: { type: String, required: true, unique: true, immutable: true },
    actor_identity: { type: String, required: true, immutable: true },
    operation: { type: String, required: true, immutable: true },
    target: { type: String, required: true, immutable: true },
    reason: { type: String, required: true, immutable: true },
    result: {
      type: String,
      required: true,
      enum: ['SUCCESS', 'FAILED'],
      immutable: true,
    },
    failure_details: { type: String, immutable: true },
    project_id: { type: String, immutable: true },
    sync_status: { type: String, default: 'DUAL_PERSISTED', immutable: true },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: false }, // Immutable append-only audit trail
    collection: 'reconciliation_audit_logs',
  }
);

ReconciliationAuditLogSchema.index({ created_at: -1 });
ReconciliationAuditLogSchema.index({ project_id: 1, created_at: -1 });
ReconciliationAuditLogSchema.index({ actor_identity: 1, created_at: -1 });

export const ReconciliationAuditLogModel: Model<IReconciliationAuditLog> =
  (mongoose.models.ReconciliationAuditLog as Model<IReconciliationAuditLog>) ||
  mongoose.model<IReconciliationAuditLog>('ReconciliationAuditLog', ReconciliationAuditLogSchema);

export default ReconciliationAuditLogModel;
