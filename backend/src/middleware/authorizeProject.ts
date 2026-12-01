import { Request, Response, NextFunction } from 'express';
import { ProjectRepository, projectRepository as defaultProjectRepo } from '../repositories/project.repository';
import {
  ProjectCapability,
  ProjectContext,
  ROLE_CAPABILITIES,
  OWNER_CAPABILITIES,
  normalizeProjectRole,
} from '../types/rbac';
import {
  MalformedProjectIdError,
  MissingProjectContextError,
  ProjectNotFoundError,
  ProjectAccessDeniedError,
  InsufficientCapabilityError,
} from '../errors/rbac.errors';
import { AuthenticationRequiredError, ForbiddenError } from '../errors/auth.errors';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface ProjectAccessOptions {
  projectRepository?: ProjectRepository;
  antiEnumeration?: boolean;
  extractProjectId?: (req: Request) => string | undefined;
}

/**
 * Extracts and validates the project identifier from Request parameters, body, or query.
 */
function extractProjectId(req: Request, options?: ProjectAccessOptions): string {
  let rawId: string | undefined;

  if (options?.extractProjectId) {
    rawId = options.extractProjectId(req);
  } else {
    rawId =
      (req.params.projectId as string | undefined) ||
      (req.params.id as string | undefined) ||
      (req.body?.projectId as string | undefined) ||
      (req.query?.projectId as string | undefined);
  }

  if (!rawId || typeof rawId !== 'string' || rawId.trim() === '') {
    throw new MissingProjectContextError();
  }

  const trimmedId = rawId.trim();

  // Validate UUID syntax to prevent SQL injection or unhandled database type errors
  if (!UUID_REGEX.test(trimmedId)) {
    throw new MalformedProjectIdError();
  }

  return trimmedId;
}

/**
 * Resolves project context and checks base project membership.
 *
 * Core Security Responsibilities:
 * 1. Resolves authenticated user identity (req.user).
 * 2. Extracts and validates projectId context.
 * 3. Authoritative PostgreSQL lookup for Project record.
 * 4. Delineates project ownership (project.ownerId) from operational membership.
 * 5. Queries user's current project membership live from PostgreSQL.
 * 6. Supports anti-enumeration policy (returns 404 instead of 403 where configured).
 * 7. Attaches strongly typed req.project context for downstream handlers.
 */
export async function resolveProjectContext(
  req: Request,
  options: ProjectAccessOptions = {}
): Promise<ProjectContext> {
  const user = req.user;
  if (!user) {
    throw new AuthenticationRequiredError();
  }

  const projectId = extractProjectId(req, options);
  if (req.project && req.project.id === projectId) {
    return req.project;
  }
  const repo = options.projectRepository || defaultProjectRepo;

  // 1. Authoritative lookup of project record
  const project = await repo.findById(projectId);
  if (!project) {
    throw new ProjectNotFoundError();
  }

  const isOwner = project.ownerId === user.id;
  const isGlobalAdmin = user.globalRole === 'ADMIN';

  // 2. Fetch live membership from PostgreSQL
  const membership = await repo.findMembership(projectId, user.id);

  // 3. Authorization gate: Caller must be Project Owner, Member, or Global Platform Admin
  if (!membership && !isOwner && !isGlobalAdmin) {
    if (options.antiEnumeration) {
      throw new ProjectNotFoundError();
    }
    throw new ProjectAccessDeniedError();
  }

  // 4. Resolve operational role and capabilities
  const memberRole = normalizeProjectRole(membership?.roleTitle);
  let capabilities: readonly ProjectCapability[];

  if (isGlobalAdmin || isOwner) {
    capabilities = OWNER_CAPABILITIES;
  } else if (memberRole) {
    capabilities = ROLE_CAPABILITIES[memberRole] || [];
  } else {
    // Unrecognized role title fails closed with zero capabilities
    capabilities = [];
  }

  const projectContext: ProjectContext = {
    id: project.id,
    slug: project.slug,
    name: project.name,
    ownerId: project.ownerId,
    isOwner,
    memberRole: memberRole || (isOwner ? 'Supervisor' : undefined),
    capabilities,
  };

  return projectContext;
}

/**
 * Middleware requiring authenticated project membership or ownership.
 */
export function requireProjectAccess(options: ProjectAccessOptions = {}) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const context = await resolveProjectContext(req, options);
      req.project = context;
      next();
    } catch (err) {
      next(err);
    }
  };
}

/**
 * Middleware requiring a specific project capability.
 *
 * Enforces the non-linear capability matrix from docs/RBAC_PERMISSION_MATRIX.md.
 * Evaluated live on each request with zero stale token caching.
 */
export function requireCapability(
  capability: ProjectCapability,
  options: ProjectAccessOptions = {}
) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.project) {
        req.project = await resolveProjectContext(req, options);
      }

      const user = req.user;
      if (!user) {
        throw new AuthenticationRequiredError();
      }

      // Global Platform Admin has administrative override
      if (user.globalRole === 'ADMIN') {
        return next();
      }

      // Project Owner has full capability override within owned project
      if (req.project.isOwner) {
        return next();
      }

      // Evaluate capability against member's granted capability set
      if (!req.project.capabilities.includes(capability)) {
        throw new InsufficientCapabilityError(capability, req.project.memberRole);
      }

      next();
    } catch (err) {
      next(err);
    }
  };
}

/**
 * Middleware requiring project ownership.
 * Used for lifecycle governance operations (PROJECT_TRANSFER, PROJECT_ARCHIVE).
 */
export function requireOwner(options: ProjectAccessOptions = {}) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.project) {
        req.project = await resolveProjectContext(req, options);
      }

      const user = req.user;
      if (!user) {
        throw new AuthenticationRequiredError();
      }

      if (user.globalRole === 'ADMIN' || req.project.isOwner) {
        return next();
      }

      throw new ForbiddenError(
        'Access forbidden: this operation requires project ownership.',
        'FORBIDDEN_NOT_OWNER'
      );
    } catch (err) {
      next(err);
    }
  };
}

/**
 * Middleware requiring global platform administrator privileges (req.user.globalRole === 'ADMIN').
 * Used for platform-wide disaster recovery and backup operations.
 */
export function requireGlobalAdmin() {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      throw new AuthenticationRequiredError();
    }

    if (req.user.globalRole !== 'ADMIN') {
      throw new ForbiddenError(
        'Access forbidden: this operation requires global platform administrator privileges.',
        'FORBIDDEN_NOT_ADMIN'
      );
    }

    next();
  };
}
