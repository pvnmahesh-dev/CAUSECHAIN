import { Schema, model, Document, Model } from 'mongoose';

export interface ITelemetrySnapshot extends Document {
  snapshot_id: string;
  service_name: string;
  cluster_region: string;
  environment: 'production' | 'staging' | 'benchmark';
  start_time: Date;
  end_time: Date;
  metrics: {
    p50_latency_ms: number;
    p95_latency_ms: number;
    p99_latency_ms: number;
    throughput_rps: number;
    error_rate_pct: number;
    cpu_utilization_pct: number;
    memory_used_bytes: number;
  };
  sample_points?: Array<{ timestamp: Date; latency_ms: number }>;
  linked_decision_id: string; // PostgreSQL Decision UUID
  created_at: Date;
  updated_at: Date;
}

const TelemetrySnapshotSchema = new Schema<ITelemetrySnapshot>(
  {
    snapshot_id: { type: String, required: true, trim: true },
    service_name: { type: String, required: true, trim: true },
    cluster_region: { type: String, required: true, trim: true },
    environment: {
      type: String,
      required: true,
      enum: ['production', 'staging', 'benchmark'],
      default: 'production',
    },
    start_time: { type: Date, required: true },
    end_time: { type: Date, required: true },
    metrics: {
      p50_latency_ms: { type: Number, required: true, min: 0 },
      p95_latency_ms: { type: Number, required: true, min: 0 },
      p99_latency_ms: { type: Number, required: true, min: 0 },
      throughput_rps: { type: Number, required: true, min: 0 },
      error_rate_pct: { type: Number, required: true, min: 0, max: 100 },
      cpu_utilization_pct: { type: Number, required: true, min: 0, max: 100 },
      memory_used_bytes: { type: Number, required: true, min: 0 },
    },
    sample_points: [
      {
        timestamp: { type: Date, required: true },
        latency_ms: { type: Number, required: true },
      },
    ],
    linked_decision_id: { type: String, required: true },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
    collection: 'telemetry_snapshots',
  }
);

// Indexes
TelemetrySnapshotSchema.index({ linked_decision_id: 1, created_at: -1 });
TelemetrySnapshotSchema.index({ service_name: 1, environment: 1 });

export const TelemetrySnapshotModel: Model<ITelemetrySnapshot> =
  model<ITelemetrySnapshot>('TelemetrySnapshot', TelemetrySnapshotSchema);

export default TelemetrySnapshotModel;
