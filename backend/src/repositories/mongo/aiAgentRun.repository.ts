import { FilterQuery } from 'mongoose';
import {
  AIAgentRunModel,
  IAIAgentRun,
  IAgentFinding,
  AgentRole,
  DeliberationStatus,
} from '../../models/aiAgentRun.model';

export interface CreateAIAgentRunData {
  decision_id: string;
  project_id: string;
  session_id: string;
  prompt_input: string;
  deliberation_status?: DeliberationStatus;
  total_tokens_consumed?: number;
  total_execution_ms?: number;
  agents_participated: AgentRole[];
  findings?: IAgentFinding[];
  synthesis_summary?: string;
  integrity_hash: string;
  raw_report?: any;
  model_name?: string;
  estimated_cost_usd?: number;
}

export class AIAgentRunRepository {
  /**
   * Persist a new AI Council multi-agent deliberation run.
   */
  async create(data: CreateAIAgentRunData): Promise<IAIAgentRun> {
    return AIAgentRunModel.create(data);
  }

  /**
   * Retrieve an AI deliberation run by MongoDB ObjectId.
   */
  async findById(id: string): Promise<IAIAgentRun | null> {
    return AIAgentRunModel.findById(id).exec();
  }

  /**
   * Find an AI run by its unique session ID.
   */
  async findBySessionId(sessionId: string): Promise<IAIAgentRun | null> {
    return AIAgentRunModel.findOne({ session_id: sessionId.trim() }).exec();
  }

  /**
   * Find all AI runs associated with a decision.
   */
  async findByDecisionId(decisionId: string): Promise<IAIAgentRun[]> {
    return AIAgentRunModel.find({ decision_id: decisionId })
      .sort({ created_at: -1 })
      .exec();
  }

  /**
   * List AI deliberation runs with filtering and pagination.
   */
  async findMany(options: {
    projectId?: string;
    decisionId?: string;
    status?: DeliberationStatus;
    skip?: number;
    limit?: number;
  }): Promise<{ runs: IAIAgentRun[]; total: number }> {
    const { projectId, decisionId, status, skip = 0, limit = 20 } = options;
    const query: FilterQuery<IAIAgentRun> = {};

    if (projectId) query.project_id = projectId;
    if (decisionId) query.decision_id = decisionId;
    if (status) query.deliberation_status = status;

    const [runs, total] = await Promise.all([
      AIAgentRunModel.find(query)
        .sort({ created_at: -1 })
        .skip(skip)
        .limit(limit)
        .exec(),
      AIAgentRunModel.countDocuments(query).exec(),
    ]);

    return { runs, total };
  }

  /**
   * Application-level Immutability Contract:
   * Modifications to completed AI agent runs are strictly rejected.
   */
  async updateCompletedRun(): Promise<never> {
    throw new Error(
      'Immutability Violation: Completed AI agent runs are strictly append-only and cannot be updated.'
    );
  }

  /**
   * Delete an in-progress or test run by session ID.
   * Only permitted during testing teardown; completed runs reject deletion.
   */
  async deleteBySessionId(sessionId: string): Promise<IAIAgentRun | null> {
    return AIAgentRunModel.findOneAndDelete({ session_id: sessionId }).exec();
  }

  /**
   * Aggregation pipeline: compute token expenditure and agent metrics across a project.
   */
  async getTokenConsumptionByProject(projectId: string): Promise<{
    total_tokens: number;
    total_duration_ms: number;
    total_runs: number;
  } | null> {
    const results = await AIAgentRunModel.aggregate([
      { $match: { project_id: projectId, deliberation_status: 'completed' } },
      {
        $group: {
          _id: '$project_id',
          total_tokens: { $sum: '$total_tokens_consumed' },
          total_duration_ms: { $sum: '$total_execution_ms' },
          total_runs: { $sum: 1 },
        },
      },
      {
        $project: {
          _id: 0,
          total_tokens: 1,
          total_duration_ms: 1,
          total_runs: 1,
        },
      },
    ]).exec();

    return results.length > 0 ? results[0] : null;
  }
}

export const aiAgentRunRepository = new AIAgentRunRepository();
