import { Request, Response, NextFunction } from 'express';
import { ProjectStatus } from '../lib/prisma';
import { ProjectRepository, projectRepository as defaultProjectRepo } from '../repositories/project.repository';
import { isValidUuid } from '../middleware/validateParams';
import { InvalidParameterError, MalformedUuidError } from '../errors/validation.errors';

export class ProjectController {
  private repo: ProjectRepository;

  constructor(repo: ProjectRepository = defaultProjectRepo) {
    this.repo = repo;
  }
  /**
   * GET /api/projects
   * Returns list of projects accessible to the authenticated caller (owned, member, or admin).
   */
  async list(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          status: 'error',
          statusCode: 401,
          message: 'Authentication required to access projects.',
          code: 'AUTHENTICATION_REQUIRED',
        });
        return;
      }

      const { status, category, search, page = '1', limit = '50' } = req.query;

      const pageNum = parseInt(page as string, 10);
      const limitNum = parseInt(limit as string, 10);

      if (isNaN(pageNum) || pageNum < 1) {
        res.status(400).json({
          status: 'error',
          statusCode: 400,
          message: 'Parameter "page" must be a positive integer.',
          code: 'INVALID_PAGINATION',
        });
        return;
      }

      if (isNaN(limitNum) || limitNum < 1 || limitNum > 100) {
        res.status(400).json({
          status: 'error',
          statusCode: 400,
          message: 'Parameter "limit" must be between 1 and 100.',
          code: 'INVALID_PAGINATION',
        });
        return;
      }

      const skip = (pageNum - 1) * limitNum;
      const isGlobalAdmin = req.user.globalRole === 'ADMIN';

      let normalizedStatus: ProjectStatus | undefined;
      if (status !== undefined && String(status).trim() !== '') {
        const upperStatus = String(status).trim().toUpperCase().replace(/-/g, '_');
        if (!Object.values(ProjectStatus).includes(upperStatus as ProjectStatus)) {
          throw new InvalidParameterError(
            'status',
            `Invalid project status '${status}'. Allowed values: ${Object.values(ProjectStatus).join(', ')}`
          );
        }
        normalizedStatus = upperStatus as ProjectStatus;
      }

      const { projects, total } = await this.repo.findManyForUser(
        req.user.id,
        isGlobalAdmin,
        {
          status: normalizedStatus,
          category: typeof category === 'string' ? category : undefined,
          search: typeof search === 'string' ? search : undefined,
          skip,
          take: limitNum,
        }
      );

      const formattedProjects = projects.map((p) => ({
        id: p.id,
        slug: p.slug,
        name: p.name,
        description: p.description,
        category: p.category,
        status: p.status?.toLowerCase() || 'active',
        healthScore: p.healthScore ?? 100,
        owner: {
          id: p.owner?.id,
          name: p.owner?.name || 'Architect',
          email: p.owner?.email,
          role: p.owner?.role || 'ARCHITECT',
          avatar: p.owner?.avatarUrl || 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=100',
        },
        teamMembers: (p.members || []).map((m: any) => ({
          id: m.user?.id,
          name: m.user?.name || 'Contributor',
          email: m.user?.email,
          role: m.roleTitle || 'Contributor',
          avatar: m.user?.avatarUrl || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100',
        })),
        decisionCount: p._count?.decisions ?? 0,
        evidenceCount: 0,
        lastActivity: 'Active',
        tags: [p.category, p.status?.toLowerCase() || 'active'],
        createdAt: p.createdAt,
        updatedAt: p.updatedAt,
      }));

      res.status(200).json({
        status: 'success',
        statusCode: 200,
        data: {
          projects: formattedProjects,
          total,
          page: pageNum,
          limit: limitNum,
          totalPages: Math.ceil(total / limitNum),
        },
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/projects
   * Creates a new project workspace where caller becomes the project owner.
   */
  async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          status: 'error',
          statusCode: 401,
          message: 'Authentication required to create projects.',
          code: 'AUTHENTICATION_REQUIRED',
        });
        return;
      }

      const { name, description, category, slug } = req.body;

      if (!name || typeof name !== 'string' || name.trim().length < 3) {
        res.status(400).json({
          status: 'error',
          statusCode: 400,
          message: 'Project name must be at least 3 characters in length.',
          code: 'INVALID_PROJECT_NAME',
        });
        return;
      }

      const trimmedName = name.trim();
      const finalDescription = (typeof description === 'string' ? description.trim() : '') || 'Architectural workspace';
      const finalCategory = (typeof category === 'string' ? category.trim() : '') || 'Architecture & Infrastructure';

      // Generate unique slug
      let generatedSlug = (typeof slug === 'string' && slug.trim())
        ? slug.trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-')
        : trimmedName.toLowerCase().replace(/[^a-z0-9-]+/g, '-');
      if (!generatedSlug) generatedSlug = 'workspace';
      generatedSlug = `${generatedSlug}-${Math.random().toString(36).substring(2, 7)}`;

      const newProject = await this.repo.create({
        slug: generatedSlug,
        name: trimmedName,
        description: finalDescription,
        category: finalCategory,
        ownerId: req.user.id,
      });

      // Add owner as Supervisor member
      await this.repo.addMember(newProject.id, req.user.id, 'Supervisor');

      res.status(201).json({
        status: 'success',
        statusCode: 201,
        message: 'Project workspace created successfully.',
        data: {
          project: {
            id: newProject.id,
            slug: newProject.slug,
            name: newProject.name,
            description: newProject.description,
            category: newProject.category,
            status: newProject.status.toLowerCase(),
            healthScore: newProject.healthScore,
            ownerId: newProject.ownerId,
          },
        },
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * Transfers ownership of a project workspace to an existing member.
   * Single ACID PostgreSQL transaction updating ownerId and elevating target to Supervisor.
   */
  async transferOwnership(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { newOwnerId } = req.body;
      const projectId = req.project!.id;
      const currentUserId = req.user!.id;
      const isGlobalAdmin = req.user!.globalRole === 'ADMIN';

      if (!newOwnerId || typeof newOwnerId !== 'string' || newOwnerId.trim() === '') {
        res.status(400).json({
          status: 'error',
          statusCode: 400,
          message: 'Target newOwnerId is required.',
          code: 'MISSING_NEW_OWNER_ID',
        });
        return;
      }

      const trimmedNewOwnerId = newOwnerId.trim();
      if (!isValidUuid(trimmedNewOwnerId)) {
        throw new MalformedUuidError(
          'newOwnerId',
          "Parameter 'newOwnerId' must be a valid UUID."
        );
      }

      const updatedProject = await this.repo.transferOwnershipSafe(
        projectId,
        currentUserId,
        trimmedNewOwnerId,
        isGlobalAdmin
      );

      res.status(200).json({
        status: 'success',
        statusCode: 200,
        message: 'Project ownership transferred successfully.',
        project: {
          id: updatedProject.id,
          ownerId: updatedProject.ownerId,
        },
      });
    } catch (err) {
      next(err);
    }
  }
}

export const projectController = new ProjectController();
