import { Request, Response, NextFunction } from 'express';
import {
  DecisionCategory,
  DecisionPriority,
  DecisionStatus,
  Prisma,
} from '../lib/prisma';
import prisma from '../config/database';
import {
  DecisionRepository,
  decisionRepository as defaultDecisionRepo,
} from '../repositories/decision.repository';
import {
  DecisionNotFoundError,
  DecisionNotDraftError,
  CannotDeleteApprovedDecisionError,
  ForbiddenNotAuthorError,
  ForbiddenNotSupervisorError,
  InvalidParameterError,
  MalformedUuidError,
  DecisionCodeExistsError,
  RevisionVersionConflictError,
  RevisionNotFoundError,
  MissingParameterError,
} from '../errors/validation.errors';
import { ProjectAccessDeniedError, InsufficientCapabilityError } from '../errors/rbac.errors';
import { ProjectCapability } from '../types/rbac';
import {
  validateRequiredString,
  validateOptionalString,
  isValidUuid,
} from '../middleware/validateParams';
import { cacheService, cacheKeyBuilder } from '../services/cache';
import { realtimeService } from '../realtime/realtime.service';
import { REALTIME_EVENT_TYPES } from '../realtime/realtime.types';

export const ALLOWED_DECISION_STATUS_TRANSITIONS: Record<DecisionStatus, readonly DecisionStatus[]> = {
  [DecisionStatus.DRAFT]: [DecisionStatus.UNDER_REVIEW, DecisionStatus.ARCHIVED],
  [DecisionStatus.UNDER_REVIEW]: [
    DecisionStatus.APPROVED,
    DecisionStatus.CONTESTED,
    DecisionStatus.DRAFT,
    DecisionStatus.ARCHIVED,
  ],
  [DecisionStatus.CONTESTED]: [DecisionStatus.UNDER_REVIEW, DecisionStatus.ARCHIVED],
  [DecisionStatus.APPROVED]: [DecisionStatus.CONTESTED, DecisionStatus.ARCHIVED],
  [DecisionStatus.ARCHIVED]: [DecisionStatus.DRAFT],
};

export function getRequiredCapabilityForStatusTransition(
  targetStatus: DecisionStatus
): ProjectCapability {
  if (targetStatus === DecisionStatus.APPROVED || targetStatus === DecisionStatus.ARCHIVED) {
    return 'DECISION_APPROVE';
  }
  return 'DECISION_SUBMIT_REVIEW';
}

export class DecisionController {
  private repo: DecisionRepository;

  constructor(repo: DecisionRepository = defaultDecisionRepo) {
    this.repo = repo;
  }

  /**
   * List decisions for a verified project workspace with pagination, filters, and sorting.
   * Project ID is strictly derived from req.project.id.
   */
  async listByProject(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const projectId = req.project!.id;

      // 1. Pagination parameters
      const rawPage = req.query.page;
      const rawLimit = req.query.limit;

      let page = 1;
      let limit = 20;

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
          throw new InvalidParameterError(
            'limit',
            "Parameter 'limit' must be an integer between 1 and 100."
          );
        }
        limit = parsed;
      }

      const skip = (page - 1) * limit;
      const take = limit;

      // 2. Filters
      let status: DecisionStatus | undefined;
      if (req.query.status !== undefined && req.query.status !== '') {
        const val = String(req.query.status).toUpperCase();
        if (!Object.values(DecisionStatus).includes(val as DecisionStatus)) {
          throw new InvalidParameterError(
            'status',
            `Invalid status '${req.query.status}'. Allowed values: ${Object.values(DecisionStatus).join(', ')}`
          );
        }
        status = val as DecisionStatus;
      }

      let category: DecisionCategory | undefined;
      if (req.query.category !== undefined && req.query.category !== '') {
        const val = String(req.query.category).toUpperCase();
        if (!Object.values(DecisionCategory).includes(val as DecisionCategory)) {
          throw new InvalidParameterError(
            'category',
            `Invalid category '${req.query.category}'. Allowed values: ${Object.values(DecisionCategory).join(', ')}`
          );
        }
        category = val as DecisionCategory;
      }

      let priority: DecisionPriority | undefined;
      if (req.query.priority !== undefined && req.query.priority !== '') {
        const val = String(req.query.priority).toUpperCase();
        if (!Object.values(DecisionPriority).includes(val as DecisionPriority)) {
          throw new InvalidParameterError(
            'priority',
            `Invalid priority '${req.query.priority}'. Allowed values: ${Object.values(DecisionPriority).join(', ')}`
          );
        }
        priority = val as DecisionPriority;
      }

      let authorId: string | undefined;
      if (req.query.authorId !== undefined && req.query.authorId !== '') {
        const rawAuthorId = String(req.query.authorId).trim();
        if (!isValidUuid(rawAuthorId)) {
          throw new MalformedUuidError('authorId', "Filter 'authorId' must be a valid UUID.");
        }
        authorId = rawAuthorId;
      }

      const search =
        typeof req.query.search === 'string' && req.query.search.trim()
          ? req.query.search.trim()
          : undefined;

      // 3. Sorting
      const validSortFields = [
        'createdAt',
        'updatedAt',
        'code',
        'title',
        'status',
        'priority',
        'riskScore',
      ];
      const sortBy =
        typeof req.query.sortBy === 'string' && validSortFields.includes(req.query.sortBy)
          ? req.query.sortBy
          : 'createdAt';

      const sortOrder: 'asc' | 'desc' =
        req.query.sortOrder === 'asc' ? 'asc' : 'desc';

      const orderBy: Prisma.DecisionOrderByWithRelationInput = {
        [sortBy]: sortOrder,
      };

      // 4. Authoritative repository query with transparent cache read-through
      const queryParams = {
        page,
        limit,
        status,
        category,
        priority,
        authorId,
        search,
        sortBy,
        sortOrder,
      };
      const cacheKey = cacheKeyBuilder.projectDecisions(projectId, queryParams);

      const result = await cacheService.getOrSet(
        cacheKey,
        () =>
          this.repo.findMany({
            projectId,
            status,
            category,
            priority,
            authorId,
            search,
            skip,
            take,
            orderBy,
          }),
        60
      );

      res.status(200).json({
        status: 'success',
        statusCode: 200,
        data: {
          decisions: result.decisions,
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
   * Create a new decision atomically with optional initial assumptions and alternatives.
   * Author identity is strictly derived from req.user.id.
   * Project identity is strictly derived from req.project.id.
   */
  async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const authorId = req.user!.id;
      const projectId = req.project!.id;

      // 1. Mandatory core fields
      const code = validateRequiredString(req.body.code, 'code', {
        minLength: 2,
        maxLength: 50,
      }).toUpperCase();

      const title = validateRequiredString(req.body.title, 'title', {
        minLength: 3,
        maxLength: 200,
      });

      const description = validateRequiredString(req.body.description, 'description', {
        minLength: 5,
      });

      const reasoning = validateRequiredString(req.body.reasoning, 'reasoning', {
        minLength: 5,
      });

      const expectedOutcome = validateRequiredString(
        req.body.expectedOutcome,
        'expectedOutcome',
        { minLength: 5 }
      );

      const actualOutcome = validateOptionalString(
        req.body.actualOutcome,
        'actualOutcome'
      );

      // 2. Enumerated types and defaults
      let category: DecisionCategory = DecisionCategory.ARCHITECTURE;
      if (req.body.category !== undefined && req.body.category !== '') {
        const val = String(req.body.category).toUpperCase();
        if (!Object.values(DecisionCategory).includes(val as DecisionCategory)) {
          throw new InvalidParameterError(
            'category',
            `Invalid category '${req.body.category}'. Allowed values: ${Object.values(DecisionCategory).join(', ')}`
          );
        }
        category = val as DecisionCategory;
      }

      let priority: DecisionPriority = DecisionPriority.MEDIUM;
      if (req.body.priority !== undefined && req.body.priority !== '') {
        const val = String(req.body.priority).toUpperCase();
        if (!Object.values(DecisionPriority).includes(val as DecisionPriority)) {
          throw new InvalidParameterError(
            'priority',
            `Invalid priority '${req.body.priority}'. Allowed values: ${Object.values(DecisionPriority).join(', ')}`
          );
        }
        priority = val as DecisionPriority;
      }

      let riskScore = 0;
      if (req.body.riskScore !== undefined && req.body.riskScore !== null) {
        const parsed = Number(req.body.riskScore);
        if (isNaN(parsed) || parsed < 0 || parsed > 100) {
          throw new InvalidParameterError(
            'riskScore',
            "Parameter 'riskScore' must be a number between 0 and 100."
          );
        }
        riskScore = parsed;
      }

      // Initial status for newly created decisions is always DRAFT
      const status = DecisionStatus.DRAFT;

      // 3. Relational sub-entities
      const assumptions = Array.isArray(req.body.assumptions)
        ? req.body.assumptions
            .filter((a: any) => a && typeof a.statement === 'string' && a.statement.trim().length > 0)
            .map((a: any) => ({
              statement: String(a.statement).trim(),
              validationCriteria:
                typeof a.validationCriteria === 'string' ? a.validationCriteria.trim() : undefined,
            }))
        : undefined;

      const alternatives = Array.isArray(req.body.alternatives)
        ? req.body.alternatives
            .filter((alt: any) => alt && typeof alt.name === 'string' && alt.name.trim().length > 0)
            .map((alt: any) => ({
              name: String(alt.name).trim(),
              pros: Array.isArray(alt.pros) ? alt.pros.map(String) : [],
              cons: Array.isArray(alt.cons) ? alt.cons.map(String) : [],
              rejectionReason:
                typeof alt.rejectionReason === 'string' ? alt.rejectionReason.trim() : '',
            }))
        : undefined;

      // 4. Atomic creation with Transactional Outbox Pattern
      let decision: any;
      let stagedRealtimeEvent: any;
      try {
        await prisma.$transaction(async (tx) => {
          decision = await this.repo.createWithRelations(
            {
              code,
              title,
              description,
              category,
              status,
              priority,
              riskScore,
              reasoning,
              expectedOutcome,
              actualOutcome,
              projectId,
              authorId,
              assumptions,
              alternatives,
            },
            tx
          );

          // Atomically stage real-time outbox event in the same PostgreSQL transaction
          stagedRealtimeEvent = await realtimeService.stageOutboxEvent(
            tx,
            projectId,
            REALTIME_EVENT_TYPES.DECISION_CREATED,
            {
              id: decision.id,
              code: decision.code,
              title: decision.title,
              status: decision.status,
              priority: decision.priority,
              category: decision.category,
              authorId: decision.authorId,
              createdAt: decision.createdAt,
            }
          );
        });
      } catch (err: any) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
          throw new DecisionCodeExistsError(code);
        }
        throw err;
      }

      // Invalidate cached query results for this project
      await cacheService.invalidateProject(projectId);

      // Publish real-time DECISION_CREATED event (post-commit)
      if (stagedRealtimeEvent) {
        try {
          await realtimeService.publishStagedEvent(stagedRealtimeEvent);
        } catch (rtErr: any) {
          // Non-blocking: background outbox worker will retry pending event
        }
      }

      res.status(201).json({
        status: 'success',
        statusCode: 201,
        message: 'Decision created successfully.',
        data: {
          decision,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * Retrieve a decision with its full dossier (project, author, assumptions,
   * alternatives, reviewers, evidenceRefs, revisions, and causal DAG edges).
   */
  async getById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const decisionId = req.params.id as string;

      // Retrieve full dossier
      const decision = await this.repo.findById(decisionId, true);
      if (!decision) {
        throw new DecisionNotFoundError();
      }

      // Ensure decision belongs to verified project
      if (decision.projectId !== req.project!.id) {
        throw new ProjectAccessDeniedError(
          'Access denied: resource does not belong to the specified project.'
        );
      }

      res.status(200).json({
        status: 'success',
        statusCode: 200,
        data: {
          decision,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * Update an existing decision draft.
   * Governance rules:
   * - Only decisions in DRAFT status may have core fields updated.
   * - The original author can edit their own draft.
   * - A Supervisor, Project Owner, or Global Admin can edit any author's draft.
   * - Dispatchers cannot edit other authors' drafts (403 FORBIDDEN_NOT_AUTHOR).
   * - Saves an immutable historical revision snapshot in decision_revisions.
   */
  async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const decisionId = req.params.id as string;

      // 1. Fetch current decision
      const decision =
        req.resolvedDecision || (await this.repo.findById(decisionId, false));
      if (!decision) {
        throw new DecisionNotFoundError();
      }

      if (decision.projectId !== req.project!.id) {
        throw new ProjectAccessDeniedError(
          'Access denied: resource does not belong to the specified project.'
        );
      }

      // 2. Draft lifecycle invariant: Only DRAFT decisions can be modified
      if (decision.status !== DecisionStatus.DRAFT) {
        throw new DecisionNotDraftError();
      }

      // 3. Author vs Administrative Governance check
      const currentUserId = req.user!.id;
      const isAuthor = decision.authorId === currentUserId;
      const isSupervisor = req.project!.memberRole === 'Supervisor';
      const isOwner = req.project!.isOwner === true;
      const isAdmin = req.user!.globalRole === 'ADMIN';

      if (!isAuthor && !isSupervisor && !isOwner && !isAdmin) {
        throw new ForbiddenNotAuthorError();
      }

      // 4. Extract and validate allowed update fields (protected identity fields are ignored)
      const updateData: Prisma.DecisionUpdateInput = {};

      if (req.body.title !== undefined) {
        updateData.title = validateRequiredString(req.body.title, 'title', {
          minLength: 3,
          maxLength: 200,
        });
      }

      if (req.body.description !== undefined) {
        updateData.description = validateRequiredString(
          req.body.description,
          'description',
          { minLength: 5 }
        );
      }

      if (req.body.reasoning !== undefined) {
        updateData.reasoning = validateRequiredString(
          req.body.reasoning,
          'reasoning',
          { minLength: 5 }
        );
      }

      if (req.body.expectedOutcome !== undefined) {
        updateData.expectedOutcome = validateRequiredString(
          req.body.expectedOutcome,
          'expectedOutcome',
          { minLength: 5 }
        );
      }

      if (req.body.actualOutcome !== undefined) {
        updateData.actualOutcome = validateOptionalString(
          req.body.actualOutcome,
          'actualOutcome'
        );
      }

      if (req.body.category !== undefined && req.body.category !== '') {
        const val = String(req.body.category).toUpperCase();
        if (!Object.values(DecisionCategory).includes(val as DecisionCategory)) {
          throw new InvalidParameterError(
            'category',
            `Invalid category '${req.body.category}'. Allowed values: ${Object.values(DecisionCategory).join(', ')}`
          );
        }
        updateData.category = val as DecisionCategory;
      }

      if (req.body.priority !== undefined && req.body.priority !== '') {
        const val = String(req.body.priority).toUpperCase();
        if (!Object.values(DecisionPriority).includes(val as DecisionPriority)) {
          throw new InvalidParameterError(
            'priority',
            `Invalid priority '${req.body.priority}'. Allowed values: ${Object.values(DecisionPriority).join(', ')}`
          );
        }
        updateData.priority = val as DecisionPriority;
      }

      if (req.body.riskScore !== undefined && req.body.riskScore !== null) {
        const parsed = Number(req.body.riskScore);
        if (isNaN(parsed) || parsed < 0 || parsed > 100) {
          throw new InvalidParameterError(
            'riskScore',
            "Parameter 'riskScore' must be a number between 0 and 100."
          );
        }
        updateData.riskScore = parsed;
      }

      // 5. Revision metadata
      const customVersion =
        typeof req.body.version === 'string' && req.body.version.trim()
          ? req.body.version.trim()
          : undefined;

      const changeSummary =
        typeof req.body.changeSummary === 'string' && req.body.changeSummary.trim()
          ? req.body.changeSummary.trim()
          : 'Updated decision draft';

      const reasoningDiff =
        req.body.reasoningDiff !== undefined ? req.body.reasoningDiff : undefined;

      // 6. Atomic update with immutable revision snapshot & row-lock serialization
      let result;
      try {
        result = await this.repo.updateWithRevision(decision.id, updateData, {
          version: customVersion,
          changeSummary,
          authorId: currentUserId,
          reasoningDiff,
          enforceDraftStatus: true,
        });
      } catch (err: any) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
          throw new RevisionVersionConflictError();
        }
        throw err;
      }

      // Invalidate cached query results for this project
      await cacheService.invalidateProject(decision.projectId);

      // Publish real-time DECISION_UPDATED and DECISION_REVISION_CREATED events
      try {
        await realtimeService.recordAndBroadcast(decision.projectId, REALTIME_EVENT_TYPES.DECISION_UPDATED, {
          id: result.decision.id,
          code: result.decision.code,
          title: result.decision.title,
          status: result.decision.status,
          priority: result.decision.priority,
          riskScore: result.decision.riskScore,
          updatedAt: result.decision.updatedAt,
        });

        if (result.revision) {
          await realtimeService.recordAndBroadcast(decision.projectId, REALTIME_EVENT_TYPES.DECISION_REVISION_CREATED, {
            id: result.revision.id,
            decisionId: decision.id,
            version: result.revision.version,
            changeSummary: result.revision.changeSummary,
            authorId: result.revision.authorId,
            createdAt: result.revision.createdAt,
          });
        }
      } catch (rtErr: any) {
        // Non-blocking for HTTP response if realtime fails
      }

      res.status(200).json({
        status: 'success',
        statusCode: 200,
        message: 'Decision updated successfully.',
        data: {
          decision: result.decision,
          revision: result.revision,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * List historical revisions for a decision strictly within the verified project.
   */
  async listRevisions(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const decisionId = req.params.id as string;

      const decision =
        req.resolvedDecision || (await this.repo.findById(decisionId, false));
      if (!decision) {
        throw new DecisionNotFoundError();
      }

      if (decision.projectId !== req.project!.id) {
        throw new ProjectAccessDeniedError(
          'Access denied: resource does not belong to the specified project.'
        );
      }

      const revisions = await prisma.decisionRevision.findMany({
        where: { decisionId: decision.id },
        orderBy: { createdAt: 'desc' },
        include: {
          author: {
            select: { id: true, name: true, email: true, role: true, avatarUrl: true },
          },
        },
      });

      res.status(200).json({
        status: 'success',
        statusCode: 200,
        data: {
          decisionId: decision.id,
          revisions,
          total: revisions.length,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * Retrieve a specific historical revision snapshot by version code (e.g. "v1.0") or revision UUID.
   */
  async getRevisionByVersion(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const decisionId = req.params.id as string;
      const versionParam = req.params.version as string;

      const decision =
        req.resolvedDecision || (await this.repo.findById(decisionId, false));
      if (!decision) {
        throw new DecisionNotFoundError();
      }

      if (decision.projectId !== req.project!.id) {
        throw new ProjectAccessDeniedError(
          'Access denied: resource does not belong to the specified project.'
        );
      }

      const isUuid = isValidUuid(versionParam);
      const revision = await prisma.decisionRevision.findFirst({
        where: {
          decisionId: decision.id,
          OR: [
            { version: versionParam.trim() },
            ...(isUuid ? [{ id: versionParam.trim() }] : []),
          ],
        },
        include: {
          author: {
            select: { id: true, name: true, email: true, role: true, avatarUrl: true },
          },
        },
      });

      if (!revision) {
        throw new RevisionNotFoundError(`Revision '${versionParam}' not found for this decision.`);
      }

      res.status(200).json({
        status: 'success',
        statusCode: 200,
        data: {
          revision,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * Compare two historical revisions and compute property-level field changes and reasoning diffs.
   */
  async compareRevisions(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const decisionId = req.params.id as string;

      const fromVer = (req.query.from || req.query.fromVersion) as string;
      const toVer = (req.query.to || req.query.toVersion) as string;

      if (!fromVer) {
        throw new MissingParameterError('from', "Query parameter 'from' (or 'fromVersion') is required.");
      }
      if (!toVer) {
        throw new MissingParameterError('to', "Query parameter 'to' (or 'toVersion') is required.");
      }

      const decision =
        req.resolvedDecision || (await this.repo.findById(decisionId, false));
      if (!decision) {
        throw new DecisionNotFoundError();
      }

      if (decision.projectId !== req.project!.id) {
        throw new ProjectAccessDeniedError(
          'Access denied: resource does not belong to the specified project.'
        );
      }

      const isFromUuid = isValidUuid(fromVer);
      const isToUuid = isValidUuid(toVer);

      const [revFrom, revTo] = await Promise.all([
        prisma.decisionRevision.findFirst({
          where: {
            decisionId: decision.id,
            OR: [
              { version: fromVer.trim() },
              ...(isFromUuid ? [{ id: fromVer.trim() }] : []),
            ],
          },
          include: {
            author: { select: { id: true, name: true, email: true, role: true, avatarUrl: true } },
          },
        }),
        prisma.decisionRevision.findFirst({
          where: {
            decisionId: decision.id,
            OR: [
              { version: toVer.trim() },
              ...(isToUuid ? [{ id: toVer.trim() }] : []),
            ],
          },
          include: {
            author: { select: { id: true, name: true, email: true, role: true, avatarUrl: true } },
          },
        }),
      ]);

      if (!revFrom) {
        throw new RevisionNotFoundError(`Revision 'from' (${fromVer}) was not found.`);
      }
      if (!revTo) {
        throw new RevisionNotFoundError(`Revision 'to' (${toVer}) was not found.`);
      }

      const snapA = (revFrom.snapshot || {}) as Record<string, any>;
      const snapB = (revTo.snapshot || {}) as Record<string, any>;

      // Compute field-level deltas
      const candidateFields = [
        'title',
        'description',
        'category',
        'status',
        'priority',
        'riskScore',
        'reasoning',
        'expectedOutcome',
        'actualOutcome',
      ];

      const fieldDeltas: Array<{ field: string; oldValue: any; newValue: any }> = [];
      for (const field of candidateFields) {
        const valA = snapA[field] ?? null;
        const valB = snapB[field] ?? null;
        if (JSON.stringify(valA) !== JSON.stringify(valB)) {
          fieldDeltas.push({ field, oldValue: valA, newValue: valB });
        }
      }

      // Reasoning diff
      let reasoningDiff = { added: [] as string[], removed: [] as string[] };
      if (revTo.reasoningDiff && typeof revTo.reasoningDiff === 'object') {
        reasoningDiff = revTo.reasoningDiff as { added: string[]; removed: string[] };
      } else {
        const textA = typeof snapA.reasoning === 'string' ? snapA.reasoning : '';
        const textB = typeof snapB.reasoning === 'string' ? snapB.reasoning : '';
        if (textA !== textB) {
          reasoningDiff = {
            added: textB ? [textB] : [],
            removed: textA ? [textA] : [],
          };
        }
      }

      res.status(200).json({
        status: 'success',
        statusCode: 200,
        data: {
          decisionId: decision.id,
          decisionCode: decision.code,
          from: {
            id: revFrom.id,
            version: revFrom.version,
            changeSummary: revFrom.changeSummary,
            author: revFrom.author,
            createdAt: revFrom.createdAt,
          },
          to: {
            id: revTo.id,
            version: revTo.version,
            changeSummary: revTo.changeSummary,
            author: revTo.author,
            createdAt: revTo.createdAt,
          },
          fieldDeltas,
          reasoningDiff,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * Transition decision workflow status (DRAFT -> UNDER_REVIEW -> APPROVED/CONTESTED/ARCHIVED).
   * Enforces valid transition edges, capability checks (DECISION_SUBMIT_REVIEW vs DECISION_APPROVE),
   * and FOR UPDATE persistence via decisionRepository.updateStatus().
   */
  async updateStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const decisionId = req.params.id as string;

      const rawStatus = req.body?.status;
      if (rawStatus === undefined || rawStatus === null || String(rawStatus).trim() === '') {
        throw new MissingParameterError('status');
      }

      const normalizedStatus = String(rawStatus).trim().toUpperCase().replace(/-/g, '_');
      if (!Object.values(DecisionStatus).includes(normalizedStatus as DecisionStatus)) {
        throw new InvalidParameterError(
          'status',
          `Invalid status '${rawStatus}'. Allowed values: ${Object.values(DecisionStatus).join(', ')}`
        );
      }
      const targetStatus = normalizedStatus as DecisionStatus;

      const decision =
        req.resolvedDecision || (await this.repo.findById(decisionId, false));
      if (!decision) {
        throw new DecisionNotFoundError();
      }

      if (decision.projectId !== req.project!.id) {
        throw new ProjectAccessDeniedError(
          'Access denied: resource does not belong to the specified project.'
        );
      }

      const currentStatus = decision.status as DecisionStatus;
      if (currentStatus === targetStatus) {
        throw new InvalidParameterError(
          'status',
          `Decision is already in '${currentStatus}' status.`
        );
      }

      const allowedTargets = ALLOWED_DECISION_STATUS_TRANSITIONS[currentStatus] || [];
      if (!allowedTargets.includes(targetStatus)) {
        throw new InvalidParameterError(
          'status',
          `Transition from '${currentStatus}' to '${targetStatus}' is not permitted.`
        );
      }

      const requiredCapability = getRequiredCapabilityForStatusTransition(targetStatus);
      const userCapabilities = req.project!.capabilities || [];
      if (!userCapabilities.includes(requiredCapability)) {
        throw new InsufficientCapabilityError(requiredCapability, req.project!.memberRole);
      }

      const updatedDecision = await this.repo.updateStatus(decision.id, targetStatus);

      try {
        await cacheService.invalidateProject(decision.projectId);
      } catch {
        // Non-blocking if cache is unavailable
      }

      try {
        await realtimeService.recordAndBroadcast(
          decision.projectId,
          REALTIME_EVENT_TYPES.DECISION_UPDATED,
          {
            id: updatedDecision.id,
            code: updatedDecision.code,
            previousStatus: currentStatus,
            status: updatedDecision.status,
            updatedBy: req.user!.id,
          }
        );
      } catch {
        // Non-blocking for HTTP response if realtime fails
      }

      res.status(200).json({
        status: 'success',
        statusCode: 200,
        message: `Decision status transitioned from '${currentStatus}' to '${updatedDecision.status}'.`,
        data: {
          decision: updatedDecision,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * Delete a decision.
   * Governance rules:
   * - Supervisor, Project Owner, or Global Admin only.
   * - Reporter, Responder, Dispatcher are rejected with 403 FORBIDDEN_NOT_SUPERVISOR.
   * - APPROVED decisions cannot be deleted (409 CANNOT_DELETE_APPROVED_DECISION)
   *   to preserve immutable historical audit trails.
   * - Cascades PostgreSQL relational entities. Does NOT delete MongoDB evidence documents
   *   or physical files.
   */
  async delete(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const decisionId = req.params.id as string;

      // 1. Role governance check
      const isSupervisor = req.project!.memberRole === 'Supervisor';
      const isOwner = req.project!.isOwner === true;
      const isAdmin = req.user!.globalRole === 'ADMIN';

      if (!isSupervisor && !isOwner && !isAdmin) {
        throw new ForbiddenNotSupervisorError();
      }

      // 2. Fetch decision
      const decision =
        req.resolvedDecision || (await this.repo.findById(decisionId, false));
      if (!decision) {
        throw new DecisionNotFoundError();
      }

      if (decision.projectId !== req.project!.id) {
        throw new ProjectAccessDeniedError(
          'Access denied: resource does not belong to the specified project.'
        );
      }

      // 3. Invariant: APPROVED decisions cannot be deleted
      if (decision.status === DecisionStatus.APPROVED) {
        throw new CannotDeleteApprovedDecisionError();
      }

      // 4. Perform deletion
      await this.repo.delete(decision.id);

      // Invalidate cached query results for this project
      await cacheService.invalidateProject(decision.projectId);

      // Publish real-time DECISION_DELETED event
      try {
        await realtimeService.recordAndBroadcast(decision.projectId, REALTIME_EVENT_TYPES.DECISION_DELETED, {
          id: decision.id,
          code: decision.code,
        });
      } catch (rtErr: any) {
        // Non-blocking for HTTP response if realtime fails
      }

      res.status(200).json({
        status: 'success',
        statusCode: 200,
        message: 'Decision deleted successfully.',
        data: {
          id: decision.id,
          code: decision.code,
        },
      });
    } catch (err) {
      next(err);
    }
  }
}

export const decisionController = new DecisionController();
