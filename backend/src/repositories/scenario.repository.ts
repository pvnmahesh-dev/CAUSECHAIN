import { Scenario, RecommendationLevel, Prisma } from '@prisma/client';
import prisma from '../config/database';

export interface CreateScenarioData {
  decisionId: string;
  name: string;
  description: string;
  divergencePoint: string;
  impactScore?: number;
  riskAssessment: string;
  estimatedCostChange: string;
  pros?: string[];
  cons?: string[];
  recommendationLevel?: RecommendationLevel;
  createdById: string;
}

export class ScenarioRepository {
  /**
   * Create a new counterfactual scenario branching from a decision.
   */
  async create(data: CreateScenarioData, tx?: Prisma.TransactionClient): Promise<Scenario> {
    const client = tx || prisma;
    return client.scenario.create({
      data: {
        decisionId: data.decisionId,
        name: data.name.trim(),
        description: data.description.trim(),
        divergencePoint: data.divergencePoint.trim(),
        impactScore: data.impactScore ?? 50,
        riskAssessment: data.riskAssessment.trim(),
        estimatedCostChange: data.estimatedCostChange.trim(),
        pros: data.pros || [],
        cons: data.cons || [],
        recommendationLevel: data.recommendationLevel || RecommendationLevel.VIABLE,
        createdById: data.createdById,
      },
      include: {
        decision: { select: { id: true, code: true, title: true, projectId: true } },
        createdBy: { select: { id: true, name: true, email: true, role: true } },
      },
    });
  }

  /**
   * Find scenario by UUID with parent decision and author details.
   */
  async findById(id: string, tx?: Prisma.TransactionClient): Promise<any | null> {
    const client = tx || prisma;
    return client.scenario.findUnique({
      where: { id },
      include: {
        decision: { select: { id: true, code: true, title: true, projectId: true } },
        createdBy: { select: { id: true, name: true, email: true, role: true } },
      },
    });
  }

  /**
   * List all counterfactual scenarios belonging to a decision.
   */
  async findByDecisionId(decisionId: string, tx?: Prisma.TransactionClient): Promise<any[]> {
    const client = tx || prisma;
    return client.scenario.findMany({
      where: { decisionId },
      include: {
        createdBy: { select: { id: true, name: true, email: true, role: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * List all scenarios belonging to a project workspace.
   */
  async findByProjectId(projectId: string, tx?: Prisma.TransactionClient): Promise<any[]> {
    const client = tx || prisma;
    return client.scenario.findMany({
      where: {
        decision: { projectId },
      },
      include: {
        decision: { select: { id: true, code: true, title: true, status: true } },
        createdBy: { select: { id: true, name: true, email: true, role: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Update scenario attributes.
   */
  async update(id: string, data: Prisma.ScenarioUpdateInput, tx?: Prisma.TransactionClient): Promise<Scenario> {
    const client = tx || prisma;
    return client.scenario.update({
      where: { id },
      data,
      include: {
        decision: { select: { id: true, code: true, title: true, projectId: true } },
        createdBy: { select: { id: true, name: true, email: true, role: true } },
      },
    });
  }

  /**
   * Delete a scenario.
   */
  async delete(id: string, tx?: Prisma.TransactionClient): Promise<Scenario> {
    const client = tx || prisma;
    return client.scenario.delete({
      where: { id },
    });
  }
}

export const scenarioRepository = new ScenarioRepository();
