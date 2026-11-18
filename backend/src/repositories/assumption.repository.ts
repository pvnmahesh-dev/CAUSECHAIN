import { Assumption, AssumptionStatus, Prisma } from '@prisma/client';
import prisma from '../config/database';

export interface CreateAssumptionData {
  decisionId: string;
  statement: string;
  status?: AssumptionStatus;
  validationCriteria?: string;
}

export class AssumptionRepository {
  /**
   * Create a single assumption for a decision.
   */
  async create(data: CreateAssumptionData, tx?: Prisma.TransactionClient): Promise<Assumption> {
    const client = tx || prisma;
    return client.assumption.create({
      data: {
        decisionId: data.decisionId,
        statement: data.statement.trim(),
        status: data.status || AssumptionStatus.VALID,
        validationCriteria: data.validationCriteria?.trim(),
      },
    });
  }

  /**
   * Bulk insert multiple assumptions for a decision.
   */
  async createMany(
    decisionId: string,
    items: Array<{ statement: string; validationCriteria?: string; status?: AssumptionStatus }>,
    tx?: Prisma.TransactionClient
  ): Promise<Prisma.BatchPayload> {
    const client = tx || prisma;
    return client.assumption.createMany({
      data: items.map((item) => ({
        decisionId,
        statement: item.statement.trim(),
        validationCriteria: item.validationCriteria?.trim(),
        status: item.status || AssumptionStatus.VALID,
      })),
    });
  }

  /**
   * Find assumption by UUID.
   */
  async findById(id: string, tx?: Prisma.TransactionClient): Promise<Assumption | null> {
    const client = tx || prisma;
    return client.assumption.findUnique({
      where: { id },
    });
  }

  /**
   * Retrieve all assumptions belonging to a decision.
   */
  async findByDecisionId(decisionId: string, tx?: Prisma.TransactionClient): Promise<Assumption[]> {
    const client = tx || prisma;
    return client.assumption.findMany({
      where: { decisionId },
      orderBy: { createdAt: 'asc' },
    });
  }

  /**
   * Update assumption status or validation criteria.
   */
  async update(id: string, data: Prisma.AssumptionUpdateInput, tx?: Prisma.TransactionClient): Promise<Assumption> {
    const client = tx || prisma;
    return client.assumption.update({
      where: { id },
      data,
    });
  }

  /**
   * Delete an assumption.
   */
  async delete(id: string, tx?: Prisma.TransactionClient): Promise<Assumption> {
    const client = tx || prisma;
    return client.assumption.delete({
      where: { id },
    });
  }
}

export const assumptionRepository = new AssumptionRepository();

