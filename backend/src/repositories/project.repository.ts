import { Project, ProjectMember, ProjectStatus, Prisma } from '@prisma/client';
import prisma from '../config/database';
import {
  CannotRemoveLastSupervisorError,
  CannotDemoteLastSupervisorError,
  CannotRemoveProjectOwnerError,
  MemberNotFoundError,
  ProjectNotFoundError,
} from '../errors/rbac.errors';
import { ForbiddenError } from '../errors/auth.errors';

export interface CreateProjectData {
  slug: string;
  name: string;
  description: string;
  category: string;
  ownerId: string;
  status?: ProjectStatus;
  healthScore?: number;
}

export interface ProjectQueryOptions {
  ownerId?: string;
  status?: ProjectStatus;
  category?: string;
  search?: string;
  skip?: number;
  take?: number;
  orderBy?: Prisma.ProjectOrderByWithRelationInput;
}

export class ProjectRepository {
  /**
   * Create a new Project workspace.
   */
  async create(data: CreateProjectData, tx?: Prisma.TransactionClient): Promise<Project> {
    const client = tx || prisma;
    return client.project.create({
      data: {
        slug: data.slug.toLowerCase().trim(),
        name: data.name.trim(),
        description: data.description.trim(),
        category: data.category.trim(),
        ownerId: data.ownerId,
        status: data.status || ProjectStatus.ACTIVE,
        healthScore: data.healthScore ?? 100,
      },
    });
  }

  /**
   * Find project by UUID with optional member & owner details.
   */
  async findById(
    id: string,
    includeRelations = false,
    tx?: Prisma.TransactionClient
  ): Promise<(Project & { owner?: any; members?: any[]; _count?: { decisions: number } }) | null> {
    const client = tx || prisma;
    return client.project.findUnique({
      where: { id },
      include: includeRelations
        ? {
            owner: { select: { id: true, name: true, email: true, role: true, avatarUrl: true } },
            members: {
              include: {
                user: { select: { id: true, name: true, email: true, role: true, avatarUrl: true } },
              },
            },
            _count: { select: { decisions: true } },
          }
        : undefined,
    });
  }

  /**
   * Find project by unique slug.
   */
  async findBySlug(slug: string, tx?: Prisma.TransactionClient): Promise<Project | null> {
    const client = tx || prisma;
    return client.project.findUnique({
      where: { slug: slug.toLowerCase().trim() },
    });
  }

  /**
   * List projects with filtering, pagination, and sorting.
   */
  async findMany(
    options: ProjectQueryOptions = {},
    tx?: Prisma.TransactionClient
  ): Promise<{ projects: Project[]; total: number }> {
    const client = tx || prisma;
    const { ownerId, status, category, search, skip = 0, take = 20, orderBy = { updatedAt: 'desc' } } = options;

    const where: Prisma.ProjectWhereInput = {
      ...(ownerId && { ownerId }),
      ...(status && { status }),
      ...(category && { category }),
      ...(search && {
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
          { slug: { contains: search, mode: 'insensitive' } },
          { description: { contains: search, mode: 'insensitive' } },
        ],
      }),
    };

    const [projects, total] = await Promise.all([
      client.project.findMany({
        where,
        skip,
        take,
        orderBy,
        include: {
          owner: { select: { id: true, name: true, email: true } },
          _count: { select: { decisions: true, members: true } },
        },
      }),
      client.project.count({ where }),
    ]);

    return { projects, total };
  }

  /**
   * List projects accessible to a specific user (as owner or member, or all if global admin).
   * Fully bounded by native indexes on ownerId and (projectId, userId).
   */
  async findManyForUser(
    userId: string,
    isGlobalAdmin: boolean,
    options: ProjectQueryOptions = {},
    tx?: Prisma.TransactionClient
  ): Promise<{ projects: any[]; total: number }> {
    const client = tx || prisma;
    const { status, category, search, skip = 0, take = 50, orderBy = { updatedAt: 'desc' } } = options;

    const accessCondition: Prisma.ProjectWhereInput = isGlobalAdmin
      ? {}
      : {
          OR: [
            { ownerId: userId },
            { members: { some: { userId } } },
          ],
        };

    const where: Prisma.ProjectWhereInput = {
      ...accessCondition,
      ...(status && { status }),
      ...(category && { category }),
      ...(search && {
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
          { slug: { contains: search, mode: 'insensitive' } },
          { description: { contains: search, mode: 'insensitive' } },
        ],
      }),
    };

    const [projects, total] = await Promise.all([
      client.project.findMany({
        where,
        skip,
        take,
        orderBy,
        include: {
          owner: { select: { id: true, name: true, email: true, role: true, avatarUrl: true } },
          members: {
            include: {
              user: { select: { id: true, name: true, email: true, role: true, avatarUrl: true } },
            },
          },
          _count: { select: { decisions: true } },
        },
      }),
      client.project.count({ where }),
    ]);

    return { projects, total };
  }

  /**
   * Update project fields.
   */
  async update(id: string, data: Prisma.ProjectUpdateInput, tx?: Prisma.TransactionClient): Promise<Project> {
    const client = tx || prisma;
    return client.project.update({
      where: { id },
      data,
    });
  }

  /**
   * Delete a project.
   */
  async delete(id: string, tx?: Prisma.TransactionClient): Promise<Project> {
    const client = tx || prisma;
    return client.project.delete({
      where: { id },
    });
  }

  /**
   * Add a collaborator to the project workspace.
   */
  async addMember(
    projectId: string,
    userId: string,
    roleTitle = 'Contributor',
    tx?: Prisma.TransactionClient
  ): Promise<ProjectMember> {
    const client = tx || prisma;
    return client.projectMember.create({
      data: {
        projectId,
        userId,
        roleTitle,
      },
    });
  }

  /**
   * Find a specific user's membership in a project.
   */
  async findMembership(
    projectId: string,
    userId: string,
    tx?: Prisma.TransactionClient
  ): Promise<ProjectMember | null> {
    const client = tx || prisma;
    return client.projectMember.findUnique({
      where: {
        projectId_userId: { projectId, userId },
      },
    });
  }

  /**
   * Count active supervisors in a project, optionally excluding a user.
   */
  async countSupervisors(
    projectId: string,
    excludeUserId?: string,
    tx?: Prisma.TransactionClient
  ): Promise<number> {
    const client = tx || prisma;
    if (excludeUserId) {
      const result = await client.$queryRaw<Array<{ count: number | bigint }>>`
        SELECT COUNT(*)::int as count
        FROM project_members
        WHERE project_id = ${projectId}::uuid
          AND LOWER(TRIM(role_title)) = 'supervisor'
          AND user_id != ${excludeUserId}::uuid
      `;
      return Number(result[0]?.count ?? 0);
    } else {
      const result = await client.$queryRaw<Array<{ count: number | bigint }>>`
        SELECT COUNT(*)::int as count
        FROM project_members
        WHERE project_id = ${projectId}::uuid
          AND LOWER(TRIM(role_title)) = 'supervisor'
      `;
      return Number(result[0]?.count ?? 0);
    }
  }

  /**
   * Remove a collaborator from the project workspace.
   */
  async removeMember(projectId: string, userId: string, tx?: Prisma.TransactionClient): Promise<ProjectMember> {
    const client = tx || prisma;
    return client.projectMember.delete({
      where: {
        projectId_userId: { projectId, userId },
      },
    });
  }

  /**
   * Concurrency-safe removal of a project member with governance invariant enforcement.
   *
   * Invariants Enforced:
   * 1. Protection of Project Owner: Cannot remove project.ownerId (403 Forbidden).
   * 2. Protection of Final Supervisor: Cannot remove the last remaining Supervisor (409 Conflict).
   * 3. Row-level serialization: SELECT ... FOR UPDATE on project row prevents race conditions
   *    between concurrent removal or demotion requests.
   */
  async removeMemberSafe(
    projectId: string,
    targetUserId: string,
    tx?: Prisma.TransactionClient
  ): Promise<ProjectMember> {
    const runInTx = async (client: Prisma.TransactionClient): Promise<ProjectMember> => {
      // 1. Acquire exclusive row lock on the project to serialize concurrent membership modifications
      const projects = await client.$queryRaw<Array<{ id: string; owner_id: string }>>`
        SELECT id, owner_id FROM projects WHERE id = ${projectId}::uuid FOR UPDATE
      `;

      if (!projects || projects.length === 0) {
        throw new ProjectNotFoundError();
      }

      const project = projects[0];

      // 2. Owner Removal Invariant: Project owner cannot be removed from project members
      if (project.owner_id === targetUserId) {
        throw new CannotRemoveProjectOwnerError();
      }

      // 3. Find the member record
      const member = await client.projectMember.findUnique({
        where: {
          projectId_userId: { projectId, userId: targetUserId },
        },
      });

      if (!member) {
        throw new MemberNotFoundError();
      }

      // 4. Final Supervisor Invariant: Check remaining active supervisors if target is a Supervisor
      const isSupervisor = member.roleTitle.trim().toLowerCase() === 'supervisor';
      if (isSupervisor) {
        const remaining = await client.$queryRaw<Array<{ count: number | bigint }>>`
          SELECT COUNT(*)::int as count
          FROM project_members
          WHERE project_id = ${projectId}::uuid
            AND LOWER(TRIM(role_title)) = 'supervisor'
            AND user_id != ${targetUserId}::uuid
        `;

        const otherCount = Number(remaining[0]?.count ?? 0);
        if (otherCount === 0) {
          throw new CannotRemoveLastSupervisorError();
        }
      }

      // 5. Delete member
      return client.projectMember.delete({
        where: {
          projectId_userId: { projectId, userId: targetUserId },
        },
      });
    };

    if (tx) {
      return runInTx(tx);
    }
    return prisma.$transaction(runInTx);
  }

  /**
   * Concurrency-safe role update of a project member with governance invariant enforcement.
   *
   * Invariants Enforced:
   * 1. Protection of Final Supervisor: Cannot demote the last remaining Supervisor to a non-supervisor role (409 Conflict).
   * 2. Row-level serialization: SELECT ... FOR UPDATE on project row prevents race conditions.
   */
  async updateMemberRoleSafe(
    projectId: string,
    targetUserId: string,
    newRole: string,
    tx?: Prisma.TransactionClient
  ): Promise<ProjectMember> {
    const runInTx = async (client: Prisma.TransactionClient): Promise<ProjectMember> => {
      // 1. Acquire exclusive row lock on the project
      const projects = await client.$queryRaw<Array<{ id: string; owner_id: string }>>`
        SELECT id, owner_id FROM projects WHERE id = ${projectId}::uuid FOR UPDATE
      `;

      if (!projects || projects.length === 0) {
        throw new ProjectNotFoundError();
      }

      // 2. Find the member record
      const member = await client.projectMember.findUnique({
        where: {
          projectId_userId: { projectId, userId: targetUserId },
        },
      });

      if (!member) {
        throw new MemberNotFoundError();
      }

      const isCurrentSupervisor = member.roleTitle.trim().toLowerCase() === 'supervisor';
      const isNewSupervisor = newRole.trim().toLowerCase() === 'supervisor';

      // 3. Final Supervisor Invariant: If demoting from Supervisor to another role
      if (isCurrentSupervisor && !isNewSupervisor) {
        const remaining = await client.$queryRaw<Array<{ count: number | bigint }>>`
          SELECT COUNT(*)::int as count
          FROM project_members
          WHERE project_id = ${projectId}::uuid
            AND LOWER(TRIM(role_title)) = 'supervisor'
            AND user_id != ${targetUserId}::uuid
        `;

        const otherCount = Number(remaining[0]?.count ?? 0);
        if (otherCount === 0) {
          throw new CannotDemoteLastSupervisorError();
        }
      }

      // 4. Update member role
      return client.projectMember.update({
        where: {
          projectId_userId: { projectId, userId: targetUserId },
        },
        data: {
          roleTitle: newRole,
        },
      });
    };

    if (tx) {
      return runInTx(tx);
    }
    return prisma.$transaction(runInTx);
  }

  /**
   * Concurrency-safe atomic project ownership transfer.
   *
   * Protocol (docs/RBAC_PERMISSION_MATRIX.md Section 2.4):
   * 1. Verify caller is current owner (or Global Admin).
   * 2. Verify target user is an existing project member.
   * 3. Update project.ownerId = newOwnerId.
   * 4. Elevate new owner's role to 'Supervisor'.
   */
  async transferOwnershipSafe(
    projectId: string,
    currentUserId: string,
    newOwnerId: string,
    isGlobalAdmin = false,
    tx?: Prisma.TransactionClient
  ): Promise<Project> {
    const runInTx = async (client: Prisma.TransactionClient): Promise<Project> => {
      // 1. Acquire exclusive row lock on project
      const projects = await client.$queryRaw<Array<{ id: string; owner_id: string }>>`
        SELECT id, owner_id FROM projects WHERE id = ${projectId}::uuid FOR UPDATE
      `;

      if (!projects || projects.length === 0) {
        throw new ProjectNotFoundError();
      }

      const project = projects[0];

      // 2. Caller authority check
      if (!isGlobalAdmin && project.owner_id !== currentUserId) {
        throw new ForbiddenError(
          'Only the project owner can transfer ownership.',
          'FORBIDDEN_NOT_OWNER'
        );
      }

      // 3. Verify target user is an existing member
      const targetMember = await client.projectMember.findUnique({
        where: {
          projectId_userId: { projectId, userId: newOwnerId },
        },
      });

      if (!targetMember) {
        const err = new Error('New owner must be an existing member of the project.');
        (err as any).statusCode = 400;
        (err as any).code = 'TARGET_USER_NOT_MEMBER';
        throw err;
      }

      // 4. Update project owner
      const updatedProject = await client.project.update({
        where: { id: projectId },
        data: { ownerId: newOwnerId },
      });

      // 5. Elevate new owner to Supervisor
      await client.projectMember.update({
        where: {
          projectId_userId: { projectId, userId: newOwnerId },
        },
        data: {
          roleTitle: 'Supervisor',
        },
      });

      return updatedProject;
    };

    if (tx) {
      return runInTx(tx);
    }
    return prisma.$transaction(runInTx);
  }
}

export const projectRepository = new ProjectRepository();

