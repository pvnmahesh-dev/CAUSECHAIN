import { Alternative, Prisma } from '@prisma/client';
import prisma from '../config/database';

export interface CreateAlternativeData {
  decisionId: string;
  name: string;
  pros: string[];
  cons: string[];
  rejectionReason: string;
}

export class AlternativeRepository {
  /**
   * Create an explored alternative with pros, cons, and rejection reason.
   */
  async create(data: CreateAlternativeData, tx?: Prisma.TransactionClient): Promise<Alternative> {
    const client = tx || prisma;
    return client.alternative.create({
      data: {
        decisionId: data.decisionId,
        name: data.name.trim(),
        pros: data.pros,
        cons: data.cons,
        rejectionReason: data.rejectionReason.trim(),
      },
    });
  }

  /**
   * Bulk insert alternatives for a decision.
   */
  async createMany(
    decisionId: string,
    items: Array<{ name: string; pros: string[]; cons: string[]; rejectionReason: string }>,
    tx?: Prisma.TransactionClient
  ): Promise<Prisma.BatchPayload> {
    const client = tx || prisma;
    return client.alternative.createMany({
      data: items.map((item) => ({
        decisionId,
        name: item.name.trim(),
        pros: item.pros,
        cons: item.cons,
        rejectionReason: item.rejectionReason.trim(),
      })),
    });
  }

  /**
   * Find alternative by UUID.
   */
  async findById(id: string, tx?: Prisma.TransactionClient): Promise<Alternative | null> {
    const client = tx || prisma;
    return client.alternative.findUnique({
      where: { id },
    });
  }

  /**
   * Retrieve all alternatives for a decision.
   */
  async findByDecisionId(decisionId: string, tx?: Prisma.TransactionClient): Promise<Alternative[]> {
    const client = tx || prisma;
    return client.alternative.findMany({
      where: { decisionId },
      orderBy: { createdAt: 'asc' },
    });
  }

  /**
   * Update an alternative.
   */
  async update(id: string, data: Prisma.AlternativeUpdateInput, tx?: Prisma.TransactionClient): Promise<Alternative> {
    const client = tx || prisma;
    return client.alternative.update({
      where: { id },
      data,
    });
  }

  /**
   * Delete an alternative.
   */
  async delete(id: string, tx?: Prisma.TransactionClient): Promise<Alternative> {
    const client = tx || prisma;
    return client.alternative.delete({
      where: { id },
    });
  }
}

export const alternativeRepository = new AlternativeRepository();

