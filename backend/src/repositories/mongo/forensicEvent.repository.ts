import { FilterQuery } from 'mongoose';
import { ForensicEventModel, IForensicEvent } from '../../models/forensicEvent.model';

export interface CreateForensicEventData {
  event_type: string;
  source_system?: 'github' | 'slack' | 'jira' | 'manual' | 'system';
  project_id: string;
  decision_id?: string;
  payload: Record<string, any>;
}

export class ForensicEventRepository {
  /**
   * Append an immutable forensic event trace.
   */
  async create(data: CreateForensicEventData): Promise<IForensicEvent> {
    return ForensicEventModel.create(data);
  }

  /**
   * Find a forensic event by MongoDB ObjectId.
   */
  async findById(id: string): Promise<IForensicEvent | null> {
    return ForensicEventModel.findById(id).exec();
  }

  /**
   * List forensic events for a project workspace in chronological order.
   */
  async findByProjectId(projectId: string, limit = 50): Promise<IForensicEvent[]> {
    return ForensicEventModel.find({ project_id: projectId })
      .sort({ created_at: -1 })
      .limit(limit)
      .exec();
  }

  /**
   * List forensic events linked to a specific decision.
   */
  async findByDecisionId(decisionId: string, limit = 50): Promise<IForensicEvent[]> {
    return ForensicEventModel.find({ decision_id: decisionId })
      .sort({ created_at: -1 })
      .limit(limit)
      .exec();
  }

  /**
   * Query forensic events with filtering and pagination.
   */
  async findMany(options: {
    projectId?: string;
    decisionId?: string;
    eventType?: string;
    sourceSystem?: string;
    skip?: number;
    limit?: number;
  }): Promise<{ events: IForensicEvent[]; total: number }> {
    const { projectId, decisionId, eventType, sourceSystem, skip = 0, limit = 50 } = options;
    const query: FilterQuery<IForensicEvent> = {};

    if (projectId) query.project_id = projectId;
    if (decisionId) query.decision_id = decisionId;
    if (eventType) query.event_type = eventType;
    if (sourceSystem) query.source_system = sourceSystem;

    const [events, total] = await Promise.all([
      ForensicEventModel.find(query)
        .sort({ created_at: -1 })
        .skip(skip)
        .limit(limit)
        .exec(),
      ForensicEventModel.countDocuments(query).exec(),
    ]);

    return { events, total };
  }

  /**
   * Application-level Append-Only Enforcement:
   * Direct updates to forensic events are strictly prohibited.
   */
  async update(): Promise<never> {
    throw new Error(
      'Immutability Violation: Forensic events are strictly append-only and cannot be updated.'
    );
  }

  /**
   * Application-level Immutability Enforcement:
   * Direct deletions from forensic event audit trails are strictly prohibited.
   */
  async delete(): Promise<never> {
    throw new Error(
      'Immutability Violation: Forensic events are permanent historical records and cannot be deleted.'
    );
  }

  /**
   * Safe teardown utility strictly for isolated automated test teardown.
   */
  async deleteByIdForTestCleanup(id: string): Promise<IForensicEvent | null> {
    if (process.env.NODE_ENV !== 'test') {
      throw new Error('Test cleanup utilities can only be invoked in test environments.');
    }
    return ForensicEventModel.findByIdAndDelete(id).exec();
  }
}

export const forensicEventRepository = new ForensicEventRepository();
