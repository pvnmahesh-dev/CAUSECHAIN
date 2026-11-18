import { DecisionRelationship, RelationshipType, Prisma } from '@prisma/client';
import prisma from '../config/database';

export interface CreateRelationshipData {
  sourceDecisionId: string;
  targetDecisionId: string;
  type?: RelationshipType;
  rationale?: string;
  weight?: number;
}

export interface DownstreamConsequence {
  depth: number;
  edge_id: string;
  source_decision_id: string;
  target_decision_id: string;
  relationship_type: RelationshipType;
  target_code: string;
  target_title: string;
  target_status: string;
  target_risk: number;
}

export class DecisionRelationshipRepository {
  /**
   * Create a directional causal relationship edge between two decisions.
   */
  async create(data: CreateRelationshipData, tx?: Prisma.TransactionClient): Promise<DecisionRelationship> {
    const client = tx || prisma;
    return client.decisionRelationship.create({
      data: {
        sourceDecisionId: data.sourceDecisionId,
        targetDecisionId: data.targetDecisionId,
        type: data.type || RelationshipType.LEADS_TO,
        rationale: data.rationale?.trim(),
        weight: data.weight ?? 1.0,
      },
    });
  }

  /**
   * Find relationship edge by UUID.
   */
  async findById(id: string, tx?: Prisma.TransactionClient): Promise<DecisionRelationship | null> {
    const client = tx || prisma;
    return client.decisionRelationship.findUnique({
      where: { id },
    });
  }

  /**
   * Find all outgoing edges from a source decision.
   */
  async findOutgoing(sourceDecisionId: string, tx?: Prisma.TransactionClient): Promise<any[]> {
    const client = tx || prisma;
    return client.decisionRelationship.findMany({
      where: { sourceDecisionId },
      include: {
        targetDecision: { select: { id: true, code: true, title: true, status: true, riskScore: true } },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  /**
   * Find all incoming edges to a target decision.
   */
  async findIncoming(targetDecisionId: string, tx?: Prisma.TransactionClient): Promise<any[]> {
    const client = tx || prisma;
    return client.decisionRelationship.findMany({
      where: { targetDecisionId },
      include: {
        sourceDecision: { select: { id: true, code: true, title: true, status: true, riskScore: true } },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  /**
   * Retrieve entire causal graph edge-list for a given project.
   */
  async findProjectGraph(projectId: string, tx?: Prisma.TransactionClient): Promise<any[]> {
    const client = tx || prisma;
    return client.decisionRelationship.findMany({
      where: {
        sourceDecision: { projectId },
        targetDecision: { projectId },
      },
      include: {
        sourceDecision: { select: { id: true, code: true, title: true, status: true } },
        targetDecision: { select: { id: true, code: true, title: true, status: true } },
      },
    });
  }

  /**
   * Delete a relationship edge.
   */
  async delete(id: string, tx?: Prisma.TransactionClient): Promise<DecisionRelationship> {
    const client = tx || prisma;
    return client.decisionRelationship.delete({
      where: { id },
    });
  }

  /**
   * Recursive SQL Common Table Expression (CTE) to traverse downstream decision consequences.
   * Traverses directional causal graph with cycle detection and bounded recursion depth.
   */
  async getDownstreamConsequencesCTE(
    originDecisionId: string,
    maxDepth = 10
  ): Promise<DownstreamConsequence[]> {
    const results = await prisma.$queryRaw<DownstreamConsequence[]>`
      WITH RECURSIVE DownstreamBlastRadius AS (
        -- Anchor member: immediate outgoing edges from origin decision
        SELECT 
          dr.id AS edge_id,
          dr.source_decision_id,
          dr.target_decision_id,
          dr.type AS relationship_type,
          1 AS depth,
          ARRAY[dr.source_decision_id] AS path
        FROM decision_relationships dr
        WHERE dr.source_decision_id = ${originDecisionId}::uuid

        UNION ALL

        -- Recursive member: follow outgoing edges from downstream targets
        SELECT 
          next_dr.id AS edge_id,
          next_dr.source_decision_id,
          next_dr.target_decision_id,
          next_dr.type AS relationship_type,
          dbr.depth + 1 AS depth,
          dbr.path || next_dr.source_decision_id
        FROM decision_relationships next_dr
        INNER JOIN DownstreamBlastRadius dbr 
          ON next_dr.source_decision_id = dbr.target_decision_id
        -- Cycle defense: prevent infinite loop if cyclic relationships exist
        WHERE NOT (next_dr.target_decision_id = ANY(dbr.path))
          AND dbr.depth < ${maxDepth}
      )
      SELECT 
        dbr.depth,
        dbr.edge_id,
        dbr.source_decision_id,
        dbr.target_decision_id,
        dbr.relationship_type,
        target.code AS target_code,
        target.title AS target_title,
        target.status::text AS target_status,
        target.risk_score AS target_risk
      FROM DownstreamBlastRadius dbr
      JOIN decisions target ON target.id = dbr.target_decision_id
      ORDER BY dbr.depth ASC, target.risk_score DESC;
    `;

    return results;
  }
}

export const decisionRelationshipRepository = new DecisionRelationshipRepository();

