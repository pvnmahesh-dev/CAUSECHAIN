import { FilterQuery } from 'mongoose';
import {
  TelemetrySnapshotModel,
  ITelemetrySnapshot,
} from '../../models/telemetrySnapshot.model';

export interface CreateTelemetrySnapshotData {
  snapshot_id: string;
  service_name: string;
  cluster_region: string;
  environment?: 'production' | 'staging' | 'benchmark';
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
  linked_decision_id: string;
}

export interface LatencyAggregateSummary {
  avg_p50_latency: number;
  avg_p95_latency: number;
  avg_p99_latency: number;
  max_p99_latency: number;
  avg_throughput_rps: number;
  avg_error_rate_pct: number;
  snapshot_count: number;
}

export class TelemetrySnapshotRepository {
  /**
   * Record a new telemetry benchmark snapshot.
   */
  async create(data: CreateTelemetrySnapshotData): Promise<ITelemetrySnapshot> {
    return TelemetrySnapshotModel.create(data);
  }

  /**
   * Find telemetry snapshot by MongoDB ObjectId.
   */
  async findById(id: string): Promise<ITelemetrySnapshot | null> {
    return TelemetrySnapshotModel.findById(id).exec();
  }

  /**
   * Retrieve telemetry snapshots associated with an architectural decision.
   */
  async findByDecisionId(
    linkedDecisionId: string,
    limit = 10
  ): Promise<ITelemetrySnapshot[]> {
    return TelemetrySnapshotModel.find({ linked_decision_id: linkedDecisionId })
      .sort({ created_at: -1 })
      .limit(limit)
      .exec();
  }

  /**
   * Query telemetry snapshots with filtering and pagination.
   */
  async findMany(options: {
    serviceName?: string;
    environment?: string;
    linkedDecisionId?: string;
    skip?: number;
    limit?: number;
  }): Promise<{ snapshots: ITelemetrySnapshot[]; total: number }> {
    const { serviceName, environment, linkedDecisionId, skip = 0, limit = 20 } = options;
    const query: FilterQuery<ITelemetrySnapshot> = {};

    if (serviceName) query.service_name = serviceName;
    if (environment) query.environment = environment;
    if (linkedDecisionId) query.linked_decision_id = linkedDecisionId;

    const [snapshots, total] = await Promise.all([
      TelemetrySnapshotModel.find(query)
        .sort({ created_at: -1 })
        .skip(skip)
        .limit(limit)
        .exec(),
      TelemetrySnapshotModel.countDocuments(query).exec(),
    ]);

    return { snapshots, total };
  }

  /**
   * Multi-stage aggregation pipeline calculating performance latency distribution percentiles for a decision.
   */
  async getLatencyDistributionAggregation(
    decisionId: string
  ): Promise<LatencyAggregateSummary | null> {
    const results = await TelemetrySnapshotModel.aggregate<LatencyAggregateSummary>([
      { $match: { linked_decision_id: decisionId } },
      {
        $group: {
          _id: '$linked_decision_id',
          avg_p50_latency: { $avg: '$metrics.p50_latency_ms' },
          avg_p95_latency: { $avg: '$metrics.p95_latency_ms' },
          avg_p99_latency: { $avg: '$metrics.p99_latency_ms' },
          max_p99_latency: { $max: '$metrics.p99_latency_ms' },
          avg_throughput_rps: { $avg: '$metrics.throughput_rps' },
          avg_error_rate_pct: { $avg: '$metrics.error_rate_pct' },
          snapshot_count: { $sum: 1 },
        },
      },
      {
        $project: {
          _id: 0,
          avg_p50_latency: { $round: ['$avg_p50_latency', 2] },
          avg_p95_latency: { $round: ['$avg_p95_latency', 2] },
          avg_p99_latency: { $round: ['$avg_p99_latency', 2] },
          max_p99_latency: { $round: ['$max_p99_latency', 2] },
          avg_throughput_rps: { $round: ['$avg_throughput_rps', 0] },
          avg_error_rate_pct: { $round: ['$avg_error_rate_pct', 4] },
          snapshot_count: 1,
        },
      },
    ]).exec();

    return results.length > 0 ? results[0] : null;
  }
}

export const telemetrySnapshotRepository = new TelemetrySnapshotRepository();
