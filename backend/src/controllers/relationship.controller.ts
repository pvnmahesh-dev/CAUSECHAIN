import { Request, Response, NextFunction } from 'express';
import { RelationshipType } from '../lib/prisma';
import prisma from '../config/database';
import {
  DecisionRelationshipRepository,
  decisionRelationshipRepository as defaultRepo,
} from '../repositories/decisionRelationship.repository';
import {
  DecisionNotFoundError,
  RelationshipNotFoundError,
  InvalidParameterError,
} from '../errors/validation.errors';
import {
  validateRequiredString,
  validateOptionalString,
  isValidUuid,
} from '../middleware/validateParams';
import { realtimeService } from '../realtime/realtime.service';
import { REALTIME_EVENT_TYPES } from '../realtime/realtime.types';

export class RelationshipController {
  private repo: DecisionRelationshipRepository;

  constructor(repo: DecisionRelationshipRepository = defaultRepo) {
    this.repo = repo;
  }

  /**
   * Create a causal or dependency relationship edge between two decisions.
   * Project ID is strictly derived from req.project.id.
   */
  async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const projectId = req.project!.id;

      const sourceDecisionId = validateRequiredString(req.body.sourceDecisionId, 'sourceDecisionId');
      if (!isValidUuid(sourceDecisionId)) {
        throw new InvalidParameterError('sourceDecisionId', "Field 'sourceDecisionId' must be a valid UUID.");
      }

      const targetDecisionId = validateRequiredString(req.body.targetDecisionId, 'targetDecisionId');
      if (!isValidUuid(targetDecisionId)) {
        throw new InvalidParameterError('targetDecisionId', "Field 'targetDecisionId' must be a valid UUID.");
      }

      let type: RelationshipType = RelationshipType.LEADS_TO;
      if (req.body.type !== undefined && req.body.type !== '') {
        const val = String(req.body.type).toUpperCase().trim();
        if (!Object.values(RelationshipType).includes(val as RelationshipType)) {
          throw new InvalidParameterError(
            'type',
            `Invalid relationship type '${req.body.type}'. Allowed values: ${Object.values(RelationshipType).join(', ')}`
          );
        }
        type = val as RelationshipType;
      }

      let weight = 1.0;
      if (req.body.weight !== undefined && req.body.weight !== null) {
        const parsed = Number(req.body.weight);
        if (isNaN(parsed) || parsed < 0 || parsed > 100) {
          throw new InvalidParameterError('weight', "Field 'weight' must be a number between 0 and 100.");
        }
        weight = parsed;
      }

      const rationale = validateOptionalString(req.body.rationale, 'rationale');

      const relationship = await this.repo.createWithValidation(
        {
          sourceDecisionId,
          targetDecisionId,
          type,
          rationale,
          weight,
        },
        projectId
      );

      // Publish real-time RELATIONSHIP_CREATED event
      try {
        await realtimeService.recordAndBroadcast(projectId, REALTIME_EVENT_TYPES.RELATIONSHIP_CREATED, {
          id: relationship.id,
          sourceDecisionId: relationship.sourceDecisionId,
          targetDecisionId: relationship.targetDecisionId,
          type: relationship.type,
          weight: relationship.weight,
        });
      } catch (rtErr: any) {
        // Non-blocking
      }

      res.status(201).json({
        status: 'success',
        statusCode: 201,
        message: 'Decision relationship created successfully.',
        data: {
          relationship,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * List relationship edges for the project workspace.
   */
  async listByProject(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const projectId = req.project!.id;

      const rawPage = req.query.page;
      const rawLimit = req.query.limit;

      let page = 1;
      let limit = 50;

      if (rawPage !== undefined) {
        const parsed = parseInt(String(rawPage), 10);
        if (isNaN(parsed) || parsed < 1) {
          throw new InvalidParameterError('page', "Parameter 'page' must be a positive integer.");
        }
        page = parsed;
      }

      if (rawLimit !== undefined) {
        const parsed = parseInt(String(rawLimit), 10);
        if (isNaN(parsed) || parsed < 1 || parsed > 100) {
          throw new InvalidParameterError('limit', "Parameter 'limit' must be an integer between 1 and 100.");
        }
        limit = parsed;
      }

      const skip = (page - 1) * limit;
      const take = limit;

      const result = await this.repo.findByProjectId(projectId, { skip, take });

      res.status(200).json({
        status: 'success',
        statusCode: 200,
        data: {
          relationships: result.relationships,
          pagination: {
            total: result.total,
            page,
            limit,
            totalPages: Math.ceil(result.total / limit),
          },
        },
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * Retrieve a single relationship edge by ID.
   * Enforces project isolation and anti-enumeration.
   */
  async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const projectId = req.project!.id;
      const id = req.params.id as string;

      const relationship = await this.repo.findById(id);
      if (!relationship) {
        throw new RelationshipNotFoundError();
      }

      // Project isolation verification
      if (
        relationship.sourceDecision.projectId !== projectId ||
        relationship.targetDecision.projectId !== projectId
      ) {
        throw new RelationshipNotFoundError(); // Anti-enumeration
      }

      res.status(200).json({
        status: 'success',
        statusCode: 200,
        data: {
          relationship,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * Delete a relationship edge.
   */
  async delete(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const projectId = req.project!.id;
      const id = req.params.id as string;

      await this.repo.deleteInProject(id, projectId);

      // Publish real-time RELATIONSHIP_DELETED event
      try {
        await realtimeService.recordAndBroadcast(projectId, REALTIME_EVENT_TYPES.RELATIONSHIP_DELETED, {
          id,
        });
      } catch (rtErr: any) {
        // Non-blocking
      }

      res.status(200).json({
        status: 'success',
        statusCode: 200,
        message: 'Relationship deleted successfully.',
        data: {
          id,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * Retrieve complete project causal graph structure formatted for frontend visualizers.
   */
  async getProjectGraph(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const projectId = req.project!.id;

      // 1. Fetch decisions in project with essential metadata
      const decisions = await prisma.decision.findMany({
        where: { projectId },
        select: {
          id: true,
          code: true,
          title: true,
          status: true,
          category: true,
          priority: true,
          riskScore: true,
          assumptions: { select: { id: true, statement: true, status: true } },
          evidenceRefs: { select: { id: true, mongoEvidenceId: true, referenceType: true } },
        },
      });

      // 2. Fetch all relationship edges
      const edges = await this.repo.findProjectGraph(projectId);

      // 3. Format graph nodes
      const nodes: any[] = [];
      const edgeList: any[] = [];

      // Calculate initial circular/layered layout positions
      const count = decisions.length;
      const radius = Math.max(250, count * 35);
      const centerX = 500;
      const centerY = 350;

      decisions.forEach((d, idx) => {
        const angle = (2 * Math.PI * idx) / Math.max(1, count);
        const x = Math.round(centerX + radius * Math.cos(angle));
        const y = Math.round(centerY + radius * Math.sin(angle));

        nodes.push({
          id: d.id,
          type: 'decision',
          label: `${d.code}: ${d.title}`,
          subtitle: `${d.status} (${d.category})`,
          x,
          y,
          status: d.status.toLowerCase(),
          metadata: {
            code: d.code,
            riskScore: d.riskScore,
            priority: d.priority,
            category: d.category,
            assumptionCount: d.assumptions.length,
            evidenceCount: d.evidenceRefs.length,
          },
        });
      });

      // Map edges
      edges.forEach((e) => {
        edgeList.push({
          id: e.id,
          source: e.sourceDecisionId,
          target: e.targetDecisionId,
          label: e.type.toLowerCase().replace('_', ' '),
          type: e.type.toLowerCase(),
          weight: e.weight,
          rationale: e.rationale,
        });
      });

      res.status(200).json({
        status: 'success',
        statusCode: 200,
        data: {
          nodes,
          edges: edgeList,
          meta: {
            decisionCount: decisions.length,
            edgeCount: edges.length,
          },
        },
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * Traverse downstream consequence blast radius via recursive CTE.
   */
  async getBlastRadius(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const projectId = req.project!.id;
      const decisionId = req.params.id as string;

      // Verify decision exists in project
      const decision = await prisma.decision.findUnique({
        where: { id: decisionId },
        select: { id: true, code: true, title: true, projectId: true },
      });

      if (!decision || decision.projectId !== projectId) {
        throw new DecisionNotFoundError();
      }

      let maxDepth = 10;
      if (req.query.maxDepth !== undefined) {
        const parsed = parseInt(String(req.query.maxDepth), 10);
        if (!isNaN(parsed) && parsed > 0) {
          maxDepth = Math.min(parsed, 20);
        }
      }

      const blastRadius = await this.repo.getDownstreamConsequencesCTE(decisionId, maxDepth);

      const maxDepthReached = blastRadius.reduce((max, item) => Math.max(max, item.depth), 0);

      res.status(200).json({
        status: 'success',
        statusCode: 200,
        data: {
          originDecision: {
            id: decision.id,
            code: decision.code,
            title: decision.title,
          },
          blastRadius,
          totalAffected: blastRadius.length,
          maxDepthReached,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * Traverse upstream causal dependencies and root ancestors via recursive CTE.
   */
  async getLineage(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const projectId = req.project!.id;
      const decisionId = req.params.id as string;

      // Verify decision exists in project
      const decision = await prisma.decision.findUnique({
        where: { id: decisionId },
        select: { id: true, code: true, title: true, projectId: true },
      });

      if (!decision || decision.projectId !== projectId) {
        throw new DecisionNotFoundError();
      }

      let maxDepth = 10;
      if (req.query.maxDepth !== undefined) {
        const parsed = parseInt(String(req.query.maxDepth), 10);
        if (!isNaN(parsed) && parsed > 0) {
          maxDepth = Math.min(parsed, 20);
        }
      }

      const upstreamDependencies = await this.repo.getUpstreamDependenciesCTE(decisionId, maxDepth);

      const maxDepthReached = upstreamDependencies.reduce((max, item) => Math.max(max, item.depth), 0);

      res.status(200).json({
        status: 'success',
        statusCode: 200,
        data: {
          targetDecision: {
            id: decision.id,
            code: decision.code,
            title: decision.title,
          },
          upstreamDependencies,
          totalAncestors: upstreamDependencies.length,
          maxDepthReached,
        },
      });
    } catch (err) {
      next(err);
    }
  }
}

export const relationshipController = new RelationshipController();
