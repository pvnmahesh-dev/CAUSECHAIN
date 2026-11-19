import { Schema, model, Document, Model } from 'mongoose';

export type DeliberationStatus = 'in_progress' | 'completed' | 'flagged' | 'failed';
export type AgentRole = 'historian' | 'evidence_analyst' | 'risk_analyst' | 'strategist';

export interface IAgentFinding {
  agent_role: AgentRole;
  agent_name: string; // Chronos, Veritas, Sentron, Athena
  headline: string;
  type: 'historical_context' | 'evidence_assessment' | 'risk_warning' | 'alternative_recommendation';
  severity: 'info' | 'warning' | 'critical' | 'success';
  content: string;
  citations: string[];
  confidence_score: number;
}

export interface IAIAgentRun extends Document {
  decision_id: string; // PostgreSQL Decision UUID
  project_id: string; // PostgreSQL Project UUID
  session_id: string;
  prompt_input: string;
  deliberation_status: DeliberationStatus;
  total_tokens_consumed: number;
  total_execution_ms: number;
  agents_participated: AgentRole[];
  findings: IAgentFinding[];
  synthesis_summary: string;
  integrity_hash: string; // SHA-256 computed on content
  raw_report?: any;
  model_name?: string;
  estimated_cost_usd?: number;
  created_at: Date;
  updated_at: Date;
}

const AgentFindingSchema = new Schema<IAgentFinding>(
  {
    agent_role: {
      type: String,
      required: true,
      enum: ['historian', 'evidence_analyst', 'risk_analyst', 'strategist'],
    },
    agent_name: { type: String, required: true, trim: true },
    headline: { type: String, required: true, trim: true },
    type: {
      type: String,
      required: true,
      enum: [
        'historical_context',
        'evidence_assessment',
        'risk_warning',
        'alternative_recommendation',
      ],
    },
    severity: {
      type: String,
      required: true,
      enum: ['info', 'warning', 'critical', 'success'],
      default: 'info',
    },
    content: { type: String, required: true },
    citations: [{ type: String, trim: true }],
    confidence_score: { type: Number, min: 0, max: 100, default: 0 },
  },
  { _id: false }
);

const AIAgentRunSchema = new Schema<IAIAgentRun>(
  {
    decision_id: { type: String, required: true },
    project_id: { type: String, required: true },
    session_id: { type: String, required: true, trim: true },
    prompt_input: { type: String, required: true },
    deliberation_status: {
      type: String,
      required: true,
      enum: ['in_progress', 'completed', 'flagged', 'failed'],
      default: 'in_progress',
    },
    total_tokens_consumed: { type: Number, default: 0, min: 0 },
    total_execution_ms: { type: Number, default: 0, min: 0 },
    agents_participated: [
      {
        type: String,
        enum: ['historian', 'evidence_analyst', 'risk_analyst', 'strategist'],
      },
    ],
    findings: [AgentFindingSchema],
    synthesis_summary: { type: String, default: '' },
    integrity_hash: { type: String, required: true, trim: true },
    raw_report: { type: Schema.Types.Mixed },
    model_name: { type: String, trim: true },
    estimated_cost_usd: { type: Number, default: 0 },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
    collection: 'ai_agent_runs',
  }
);

// Indexes
AIAgentRunSchema.index({ decision_id: 1, created_at: -1 });
AIAgentRunSchema.index({ session_id: 1 }, { unique: true });

export const AIAgentRunModel: Model<IAIAgentRun> =
  model<IAIAgentRun>('AIAgentRun', AIAgentRunSchema);

export default AIAgentRunModel;
