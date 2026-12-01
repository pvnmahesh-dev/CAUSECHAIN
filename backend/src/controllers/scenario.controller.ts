import { Request, Response, NextFunction } from 'express';
import { RecommendationLevel, Prisma } from '../lib/prisma';
import prisma from '../config/database';
import {
  ScenarioRepository,
  scenarioRepository as defaultScenarioRepo,
} from '../repositories/scenario.repository';
import {
  ScenarioNotFoundError,
  DecisionNotFoundError,
  ForbiddenNotAuthorError,
  InvalidParameterError,
} from '../errors/validation.errors';
import {
  validateRequiredString,
} from '../middleware/validateParams';
import { realtimeService } from '../realtime/realtime.service';
import { REALTIME_EVENT_TYPES } from '../realtime/realtime.types';

export class ScenarioController {
  private repo: ScenarioRepository;

  constructor(repo: ScenarioRepository = defaultScenarioRepo) {
    this.repo = repo;
  }

  /**
   * List all counterfactual scenarios belonging to a specific decision.
   */
  async listByDecision(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const projectId = req.project!.id;
      const decisionId = req.params.decisionId as string;

      // Verify parent decision exists and belongs to project
      const decision = await prisma.decision.findUnique({
        where: { id: decisionId },
        select: { id: true, projectId: true },
      });

      if (!decision || decision.projectId !== projectId) {
        throw new DecisionNotFoundError();
      }

      const scenarios = await this.repo.findByDecisionId(decisionId);

      res.status(200).json({
        status: 'success',
        statusCode: 200,
        data: {
          decisionId,
          scenarios,
          total: scenarios.length,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * Create a new counterfactual scenario branching from a decision.
   * Creator identity is strictly derived from req.user.id.
   * Project boundary is verified against parent decision.
   */
  async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const projectId = req.project!.id;
      const decisionId = req.params.decisionId as string;
      const createdById = req.user!.id;

      // 1. Verify parent decision
      const decision = await prisma.decision.findUnique({
        where: { id: decisionId },
        select: { id: true, projectId: true },
      });

      if (!decision || decision.projectId !== projectId) {
        throw new DecisionNotFoundError();
      }

      // 2. Validate input fields
      const name = validateRequiredString(req.body.name, 'name', { minLength: 3, maxLength: 200 });
      const description = validateRequiredString(req.body.description, 'description', { minLength: 5 });
      const divergencePoint = validateRequiredString(req.body.divergencePoint, 'divergencePoint', { minLength: 3, maxLength: 255 });
      const riskAssessment = validateRequiredString(req.body.riskAssessment, 'riskAssessment', { minLength: 5 });
      const estimatedCostChange = validateRequiredString(req.body.estimatedCostChange, 'estimatedCostChange', { minLength: 2, maxLength: 100 });

      let impactScore = 50;
      if (req.body.impactScore !== undefined && req.body.impactScore !== null) {
        const parsed = Number(req.body.impactScore);
        if (isNaN(parsed) || parsed < 0 || parsed > 100) {
          throw new InvalidParameterError('impactScore', "Field 'impactScore' must be an integer between 0 and 100.");
        }
        impactScore = Math.round(parsed);
      }

      let recommendationLevel: RecommendationLevel = RecommendationLevel.VIABLE;
      if (req.body.recommendationLevel !== undefined && req.body.recommendationLevel !== '') {
        const val = String(req.body.recommendationLevel).toUpperCase().trim();
        if (!Object.values(RecommendationLevel).includes(val as RecommendationLevel)) {
          throw new InvalidParameterError(
            'recommendationLevel',
            `Invalid recommendationLevel '${req.body.recommendationLevel}'. Allowed values: ${Object.values(RecommendationLevel).join(', ')}`
          );
        }
        recommendationLevel = val as RecommendationLevel;
      }

      const pros = Array.isArray(req.body.pros)
        ? req.body.pros.filter((p: any) => typeof p === 'string' && p.trim().length > 0).map(String)
        : [];

      const cons = Array.isArray(req.body.cons)
        ? req.body.cons.filter((c: any) => typeof c === 'string' && c.trim().length > 0).map(String)
        : [];

      // 3. Persist scenario
      const scenario = await this.repo.create({
        decisionId,
        name,
        description,
        divergencePoint,
        impactScore,
        riskAssessment,
        estimatedCostChange,
        pros,
        cons,
        recommendationLevel,
        createdById,
      });

      // Publish real-time SCENARIO_CREATED event
      try {
        await realtimeService.recordAndBroadcast(projectId, REALTIME_EVENT_TYPES.SCENARIO_CREATED, {
          id: scenario.id,
          decisionId,
          name: scenario.name,
          impactScore: scenario.impactScore,
          recommendationLevel: scenario.recommendationLevel,
          createdById: scenario.createdById,
          createdAt: scenario.createdAt,
        });
      } catch (rtErr: any) {
        // Non-blocking
      }

      res.status(201).json({
        status: 'success',
        statusCode: 201,
        message: 'Scenario created successfully.',
        data: {
          scenario,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * Retrieve a specific scenario by UUID.
   * Enforces project isolation and anti-enumeration.
   */
  async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const projectId = req.project!.id;
      const id = req.params.id as string;

      const scenario = await this.repo.findById(id);
      if (!scenario) {
        throw new ScenarioNotFoundError();
      }

      // Anti-enumeration: verify parent decision belongs to project
      if (scenario.decision.projectId !== projectId) {
        throw new ScenarioNotFoundError();
      }

      res.status(200).json({
        status: 'success',
        statusCode: 200,
        data: {
          scenario,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * Update scenario attributes.
   * Governance: Only creator, supervisor, project owner, or global admin may update.
   */
  async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const projectId = req.project!.id;
      const id = req.params.id as string;

      const scenario = await this.repo.findById(id);
      if (!scenario) {
        throw new ScenarioNotFoundError();
      }

      // Anti-enumeration: verify parent decision belongs to project
      if (scenario.decision.projectId !== projectId) {
        throw new ScenarioNotFoundError();
      }

      // Governance check
      const isCreator = scenario.createdById === req.user!.id;
      const isSupervisor = req.project!.memberRole === 'Supervisor';
      const isOwner = req.project!.isOwner === true;
      const isAdmin = req.user!.globalRole === 'ADMIN';

      if (!isCreator && !isSupervisor && !isOwner && !isAdmin) {
        throw new ForbiddenNotAuthorError(
          'Access forbidden: only the scenario creator or a project supervisor can modify this scenario.'
        );
      }

      // Build update payload
      const updateData: Prisma.ScenarioUpdateInput = {};

      if (req.body.name !== undefined) {
        updateData.name = validateRequiredString(req.body.name, 'name', { minLength: 3, maxLength: 200 });
      }

      if (req.body.description !== undefined) {
        updateData.description = validateRequiredString(req.body.description, 'description', { minLength: 5 });
      }

      if (req.body.divergencePoint !== undefined) {
        updateData.divergencePoint = validateRequiredString(req.body.divergencePoint, 'divergencePoint', {
          minLength: 3,
          maxLength: 255,
        });
      }

      if (req.body.riskAssessment !== undefined) {
        updateData.riskAssessment = validateRequiredString(req.body.riskAssessment, 'riskAssessment', { minLength: 5 });
      }

      if (req.body.estimatedCostChange !== undefined) {
        updateData.estimatedCostChange = validateRequiredString(req.body.estimatedCostChange, 'estimatedCostChange', {
          minLength: 2,
          maxLength: 100,
        });
      }

      if (req.body.impactScore !== undefined && req.body.impactScore !== null) {
        const parsed = Number(req.body.impactScore);
        if (isNaN(parsed) || parsed < 0 || parsed > 100) {
          throw new InvalidParameterError('impactScore', "Field 'impactScore' must be an integer between 0 and 100.");
        }
        updateData.impactScore = Math.round(parsed);
      }

      if (req.body.recommendationLevel !== undefined && req.body.recommendationLevel !== '') {
        const val = String(req.body.recommendationLevel).toUpperCase().trim();
        if (!Object.values(RecommendationLevel).includes(val as RecommendationLevel)) {
          throw new InvalidParameterError(
            'recommendationLevel',
            `Invalid recommendationLevel '${req.body.recommendationLevel}'. Allowed values: ${Object.values(RecommendationLevel).join(', ')}`
          );
        }
        updateData.recommendationLevel = val as RecommendationLevel;
      }

      if (Array.isArray(req.body.pros)) {
        updateData.pros = req.body.pros.filter((p: any) => typeof p === 'string' && p.trim().length > 0).map(String);
      }

      if (Array.isArray(req.body.cons)) {
        updateData.cons = req.body.cons.filter((c: any) => typeof c === 'string' && c.trim().length > 0).map(String);
      }

      const updated = await this.repo.update(id, updateData);

      // Publish real-time SCENARIO_UPDATED event
      try {
        await realtimeService.recordAndBroadcast(projectId, REALTIME_EVENT_TYPES.SCENARIO_UPDATED, {
          id: updated.id,
          decisionId: updated.decisionId,
          name: updated.name,
          impactScore: updated.impactScore,
          recommendationLevel: updated.recommendationLevel,
        });
      } catch (rtErr: any) {
        // Non-blocking
      }

      res.status(200).json({
        status: 'success',
        statusCode: 200,
        message: 'Scenario updated successfully.',
        data: {
          scenario: updated,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * Delete a scenario.
   * Governance: Only creator, supervisor, project owner, or global admin may delete.
   */
  async delete(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const projectId = req.project!.id;
      const id = req.params.id as string;

      const scenario = await this.repo.findById(id);
      if (!scenario) {
        throw new ScenarioNotFoundError();
      }

      // Anti-enumeration: verify parent decision belongs to project
      if (scenario.decision.projectId !== projectId) {
        throw new ScenarioNotFoundError();
      }

      // Governance check
      const isCreator = scenario.createdById === req.user!.id;
      const isSupervisor = req.project!.memberRole === 'Supervisor';
      const isOwner = req.project!.isOwner === true;
      const isAdmin = req.user!.globalRole === 'ADMIN';

      if (!isCreator && !isSupervisor && !isOwner && !isAdmin) {
        throw new ForbiddenNotAuthorError(
          'Access forbidden: only the scenario creator or a project supervisor can delete this scenario.'
        );
      }

      await this.repo.delete(id);

      // Publish real-time SCENARIO_DELETED event
      try {
        await realtimeService.recordAndBroadcast(projectId, REALTIME_EVENT_TYPES.SCENARIO_DELETED, {
          id,
          decisionId: scenario.decisionId,
        });
      } catch (rtErr: any) {
        // Non-blocking
      }

      res.status(200).json({
        status: 'success',
        statusCode: 200,
        message: 'Scenario deleted successfully.',
        data: {
          id,
        },
      });
    } catch (err) {
      next(err);
    }
  }
}

export const scenarioController = new ScenarioController();
