import { Schema, model, Document, Model } from 'mongoose';

export interface IForensicEvent extends Document {
  event_type: string;
  source_system: 'github' | 'slack' | 'jira' | 'manual' | 'system';
  project_id: string; // PostgreSQL Project UUID
  decision_id?: string; // Optional PostgreSQL Decision UUID
  payload: Record<string, any>;
  created_at: Date;
}

const ForensicEventSchema = new Schema<IForensicEvent>(
  {
    event_type: { type: String, required: true, trim: true },
    source_system: {
      type: String,
      required: true,
      enum: ['github', 'slack', 'jira', 'manual', 'system'],
      default: 'system',
    },
    project_id: { type: String, required: true },
    decision_id: { type: String },
    payload: { type: Schema.Types.Mixed, required: true },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: false }, // Append-only: zero updated_at
    collection: 'forensic_events',
  }
);

// Indexes
ForensicEventSchema.index({ project_id: 1, created_at: -1 });
ForensicEventSchema.index({ decision_id: 1 });
ForensicEventSchema.index({ event_type: 1 });

export const ForensicEventModel: Model<IForensicEvent> =
  model<IForensicEvent>('ForensicEvent', ForensicEventSchema);

export default ForensicEventModel;
