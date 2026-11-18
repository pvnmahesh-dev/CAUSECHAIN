import { DecisionRelationship, RelationshipType, Prisma } from '@prisma/client';
import prisma from '../config/database';
import {
  DecisionNotFoundError,
  SelfRelationshipError,
  CrossProjectRelationshipError,
  RelationshipExistsError,
  RelationshipNotFoundError,
  CyclicDependencyError,
} from '../errors/validation.errors';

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

export interface UpstreamDependency {
  depth: number;
  edge_id: string;
  source_decision_id: string;
  target_decision_id: string;
  relationship_type: RelationshipType;
  source_code: string;
  source_title: string;
  source_status: string;
  source_risk: number;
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
      include: {
        sourceDecision: { select: { id: true, code: true, title: true, status: true, projectId: true } },
        targetDecision: { select: { id: true, code: true, title: true, status: true, projectId: true } },
      },
    });
  }

  /**
   * Concurrency-safe, transactional creation with:
   * 1. Self-link rejection
   * 2. Row-level locks on both decisions in sorted order (deadlock-free)
   * 3. Same-project and project-boundary validation
   * 4. Duplicate edge rejection (409)
   * 5. Cycle detection for causal dependency types (DEPENDS_ON, LEADS_TO)
   */
  async createWithValidation(
    data: CreateRelationshipData,
    projectId: string,
    externalTx?: Prisma.TransactionClient
  ): Promise<DecisionRelationship> {
    const execute = async (tx: Prisma.TransactionClient) => {
      const { sourceDecisionId, targetDecisionId } = data;
      const type = data.type || RelationshipType.LEADS_TO;

      // 1. Invariant: Self-links are forbidden
      if (sourceDecisionId === targetDecisionId) {
        throw new SelfRelationshipError();
      }

      // 2. Deadlock-free row-level locking on both decisions (sorted by UUID)
      const sortedIds = [sourceDecisionId, targetDecisionId].sort();
      const lockedDecisions = await tx.$queryRaw<Array<{ id: string; project_id: string }>>`
        SELECT id, project_id FROM decisions
        WHERE id IN (${sortedIds[0]}::uuid, ${sortedIds[1]}::uuid)
        FOR UPDATE
      `;

      if (!lockedDecisions || lockedDecisions.length < 2) {
        throw new DecisionNotFoundError('One or both decisions referenced in the relationship do not exist.');
      }

      // 3. Project isolation: Both decisions must belong strictly to the authenticated project
      const sourceInProject = lockedDecisions.find((d) => d.id === sourceDecisionId && d.project_id === projectId);
      const targetInProject = lockedDecisions.find((d) => d.id === targetDecisionId && d.project_id === projectId);

      if (!sourceInProject || !targetInProject) {
        throw new CrossProjectRelationshipError();
      }

      // 4. Duplicate check
      const existing = await tx.decisionRelationship.findUnique({
        where: {
          sourceDecisionId_targetDecisionId_type: {
            sourceDecisionId,
            targetDecisionId,
            type,
          },
        },
      });

      if (existing) {
        throw new RelationshipExistsError();
      }

      // 5. Cycle detection for causal dependency types
      const isCausalType = type === RelationshipType.DEPENDS_ON || type === RelationshipType.LEADS_TO;
      if (isCausalType) {
        const cycleFound = await this.wouldCreateCycle(sourceDecisionId, targetDecisionId, type, tx);
        if (cycleFound) {
          throw new CyclicDependencyError(
            `Cannot link decisions: creating this ${type} relationship would introduce a circular causal dependency.`
          );
        }
      }

      // 6. Insert new edge
      return tx.decisionRelationship.create({
        data: {
          sourceDecisionId,
          targetDecisionId,
          type,
          rationale: data.rationale?.trim(),
          weight: data.weight ?? 1.0,
        },
        include: {
          sourceDecision: { select: { id: true, code: true, title: true, status: true, projectId: true } },
          targetDecision: { select: { id: true, code: true, title: true, status: true, projectId: true } },
        },
      });
    };

    if (externalTx) {
      return execute(externalTx);
    }
    return prisma.$transaction(execute);
  }

  /**
   * Cycle detection: Check whether targetDecisionId can reach sourceDecisionId via edges of the same causal type.
   */
  async wouldCreateCycle(
    sourceDecisionId: string,
    targetDecisionId: string,
    type: RelationshipType,
    tx?: Prisma.TransactionClient
  ): Promise<boolean> {
    const client = tx || prisma;
    const result = await client.$queryRaw<Array<{ exists: number }>>`
      WITH RECURSIVE PathFinder AS (
        SELECT 
          dr.source_decision_id,
          dr.target_decision_id,
          1 AS depth,
          ARRAY[dr.source_decision_id] AS path
        FROM decision_relationships dr
        WHERE dr.source_decision_id = ${targetDecisionId}::uuid
          AND dr.type = ${type}::"RelationshipType"

        UNION ALL

        SELECT 
          next_dr.source_decision_id,
          next_dr.target_decision_id,
          pf.depth + 1 AS depth,
          pf.path || next_dr.source_decision_id
        FROM decision_relationships next_dr
        INNER JOIN PathFinder pf ON next_dr.source_decision_id = pf.target_decision_id
        WHERE next_dr.type = ${type}::"RelationshipType"
          AND NOT (next_dr.target_decision_id = ANY(pf.path))
          AND pf.depth < 25
      )
      SELECT 1 AS exists FROM PathFinder
      WHERE target_decision_id = ${sourceDecisionId}::uuid
      LIMIT 1;
    `;

    return result.length > 0;
  }

  /**
   * Find relationship edge by UUID.
   */
  async findById(id: string, tx?: Prisma.TransactionClient): Promise<any | null> {
    const client = tx || prisma;
    return client.decisionRelationship.findUnique({
      where: { id },
      include: {
        sourceDecision: { select: { id: true, code: true, title: true, status: true, projectId: true } },
        targetDecision: { select: { id: true, code: true, title: true, status: true, projectId: true } },
      },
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
        targetDecision: { select: { id: true, code: true, title: true, status: true, riskScore: true, projectId: true } },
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
        sourceDecision: { select: { id: true, code: true, title: true, status: true, riskScore: true, projectId: true } },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  /**
   * List all relationship edges strictly belonging to a given project with pagination.
   */
  async findByProjectId(
    projectId: string,
    options: { skip?: number; take?: number } = {},
    tx?: Prisma.TransactionClient
  ): Promise<{ relationships: any[]; total: number }> {
    const client = tx || prisma;
    const { skip = 0, take = 50 } = options;
    const where: Prisma.DecisionRelationshipWhereInput = {
      sourceDecision: { projectId },
      targetDecision: { projectId },
    };

    const [relationships, total] = await Promise.all([
      client.decisionRelationship.findMany({
        where,
        skip,
        take,
        include: {
          sourceDecision: { select: { id: true, code: true, title: true, status: true, riskScore: true } },
          targetDecision: { select: { id: true, code: true, title: true, status: true, riskScore: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      client.decisionRelationship.count({ where }),
    ]);

    return { relationships, total };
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
        sourceDecision: { select: { id: true, code: true, title: true, status: true, category: true, riskScore: true } },
        targetDecision: { select: { id: true, code: true, title: true, status: true, category: true, riskScore: true } },
      },
    });
  }

  /**
   * Delete a relationship edge with project verification.
   */
  async deleteInProject(id: string, projectId: string, tx?: Prisma.TransactionClient): Promise<DecisionRelationship> {
    const client = tx || prisma;
    const rel = await client.decisionRelationship.findUnique({
      where: { id },
      include: {
        sourceDecision: { select: { projectId: true } },
      },
    });

    if (!rel) {
      throw new RelationshipNotFoundError();
    }

    if (rel.sourceDecision.projectId !== projectId) {
      throw new RelationshipNotFoundError(); // Anti-enumeration
    }

    return client.decisionRelationship.delete({
      where: { id },
    });
  }

  /**
   * Delete a relationship edge by UUID.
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
    maxDepth = 10,
    tx?: Prisma.TransactionClient
  ): Promise<DownstreamConsequence[]> {
    const client = tx || prisma;
    const clampedDepth = Math.max(1, Math.min(maxDepth, 20));
    const results = await client.$queryRaw<DownstreamConsequence[]>`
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
          AND dbr.depth < ${clampedDepth}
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

  /**
   * Recursive SQL Common Table Expression (CTE) to traverse upstream causal lineage/dependencies.
   * Traverses directional graph backwards to locate root architecture ancestors with cycle defense.
   */
  async getUpstreamDependenciesCTE(
    targetDecisionId: string,
    maxDepth = 10,
    tx?: Prisma.TransactionClient
  ): Promise<UpstreamDependency[]> {
    const client = tx || prisma;
    const clampedDepth = Math.max(1, Math.min(maxDepth, 20));
    const results = await client.$queryRaw<UpstreamDependency[]>`
      WITH RECURSIVE UpstreamLineage AS (
        -- Anchor member: immediate incoming edges to target decision
        SELECT 
          dr.id AS edge_id,
          dr.source_decision_id,
          dr.target_decision_id,
          dr.type AS relationship_type,
          1 AS depth,
          ARRAY[dr.target_decision_id] AS path
        FROM decision_relationships dr
        WHERE dr.target_decision_id = ${targetDecisionId}::uuid

        UNION ALL

        -- Recursive member: follow incoming edges backwards to root ancestors
        SELECT 
          prev_dr.id AS edge_id,
          prev_dr.source_decision_id,
          prev_dr.target_decision_id,
          prev_dr.type AS relationship_type,
          ul.depth + 1 AS depth,
          ul.path || prev_dr.target_decision_id
        FROM decision_relationships prev_dr
        INNER JOIN UpstreamLineage ul 
          ON prev_dr.target_decision_id = ul.source_decision_id
        -- Cycle defense: prevent infinite loop if cyclic relationships exist
        WHERE NOT (prev_dr.source_decision_id = ANY(ul.path))
          AND ul.depth < ${clampedDepth}
      )
      SELECT 
        ul.depth,
        ul.edge_id,
        ul.source_decision_id,
        ul.target_decision_id,
        ul.relationship_type,
        source.code AS source_code,
        source.title AS source_title,
        source.status::text AS source_status,
        source.risk_score AS source_risk
      FROM UpstreamLineage ul
      JOIN decisions source ON source.id = ul.source_decision_id
      ORDER BY ul.depth ASC, source.risk_score DESC;
    `;

    return results;
  }
}

export const decisionRelationshipRepository = new DecisionRelationshipRepository();
