import {
  Decision,
  DecisionStatus,
  DecisionPriority,
  DecisionCategory,
  DecisionEvidenceRef,
  DecisionRevision,
  Prisma,
} from '@prisma/client';
import prisma from '../config/database';
import {
  DecisionNotFoundError,
  DecisionNotDraftError,
  CannotDeleteApprovedDecisionError,
} from '../errors/validation.errors';

export interface CreateDecisionData {
  code: string;
  title: string;
  description: string;
  category?: DecisionCategory;
  status?: DecisionStatus;
  priority?: DecisionPriority;
  riskScore?: number;
  reasoning: string;
  expectedOutcome: string;
  actualOutcome?: string;
  projectId: string;
  authorId: string;
}

export interface CreateDecisionWithRelationsData extends CreateDecisionData {
  assumptions?: Array<{ statement: string; validationCriteria?: string }>;
  alternatives?: Array<{ name: string; pros: string[]; cons: string[]; rejectionReason: string }>;
}

export interface DecisionQueryOptions {
  projectId?: string;
  status?: DecisionStatus;
  category?: DecisionCategory;
  priority?: DecisionPriority;
  authorId?: string;
  search?: string;
  skip?: number;
  take?: number;
  orderBy?: Prisma.DecisionOrderByWithRelationInput;
}

export class DecisionRepository {
  /**
   * Create a single decision record.
   */
  async create(data: CreateDecisionData, tx?: Prisma.TransactionClient): Promise<Decision> {
    const client = tx || prisma;
    return client.decision.create({
      data: {
        code: data.code.toUpperCase().trim(),
        title: data.title.trim(),
        description: data.description.trim(),
        category: data.category || DecisionCategory.ARCHITECTURE,
        status: data.status || DecisionStatus.DRAFT,
        priority: data.priority || DecisionPriority.MEDIUM,
        riskScore: data.riskScore ?? 0,
        reasoning: data.reasoning.trim(),
        expectedOutcome: data.expectedOutcome.trim(),
        actualOutcome: data.actualOutcome?.trim(),
        projectId: data.projectId,
        authorId: data.authorId,
      },
    });
  }

  /**
   * Create a decision atomically alongside its initial assumptions and alternatives.
   */
  async createWithRelations(
    data: CreateDecisionWithRelationsData,
    externalTx?: Prisma.TransactionClient
  ): Promise<Decision> {
    const execute = async (tx: Prisma.TransactionClient) => {
      const decision = await tx.decision.create({
        data: {
          code: data.code.toUpperCase().trim(),
          title: data.title.trim(),
          description: data.description.trim(),
          category: data.category || DecisionCategory.ARCHITECTURE,
          status: data.status || DecisionStatus.DRAFT,
          priority: data.priority || DecisionPriority.MEDIUM,
          riskScore: data.riskScore ?? 0,
          reasoning: data.reasoning.trim(),
          expectedOutcome: data.expectedOutcome.trim(),
          actualOutcome: data.actualOutcome?.trim(),
          projectId: data.projectId,
          authorId: data.authorId,
          ...(data.assumptions && data.assumptions.length > 0 && {
            assumptions: {
              create: data.assumptions.map((a) => ({
                statement: a.statement.trim(),
                validationCriteria: a.validationCriteria?.trim(),
              })),
            },
          }),
          ...(data.alternatives && data.alternatives.length > 0 && {
            alternatives: {
              create: data.alternatives.map((alt) => ({
                name: alt.name.trim(),
                pros: alt.pros,
                cons: alt.cons,
                rejectionReason: alt.rejectionReason.trim(),
              })),
            },
          }),
        },
        include: {
          assumptions: true,
          alternatives: true,
        },
      });

      return decision;
    };

    if (externalTx) {
      return execute(externalTx);
    }
    return prisma.$transaction(execute);
  }

  /**
   * Find decision by UUID with full relational dossier options.
   */
  async findById(
    id: string,
    includeFullDossier = false,
    tx?: Prisma.TransactionClient
  ): Promise<any | null> {
    const client = tx || prisma;
    return client.decision.findUnique({
      where: { id },
      include: includeFullDossier
        ? {
          project: { select: { id: true, name: true, slug: true, category: true } },
          author: { select: { id: true, name: true, email: true, role: true, avatarUrl: true } },
          assumptions: true,
          alternatives: true,
          reviewers: {
            include: {
              user: { select: { id: true, name: true, email: true, role: true, avatarUrl: true } },
            },
          },
          evidenceRefs: true,
          revisions: {
            orderBy: { createdAt: 'desc' },
            select: { id: true, version: true, changeSummary: true, createdAt: true, authorId: true },
          },
          outgoingEdges: {
            include: {
              targetDecision: { select: { id: true, code: true, title: true, status: true } },
            },
          },
          incomingEdges: {
            include: {
              sourceDecision: { select: { id: true, code: true, title: true, status: true } },
            },
          },
        }
        : undefined,
    });
  }

  /**
   * Find decision by unique alphanumeric code (e.g. DEC-104).
   */
  async findByCode(code: string, tx?: Prisma.TransactionClient): Promise<Decision | null> {
    const client = tx || prisma;
    return client.decision.findUnique({
      where: { code: code.toUpperCase().trim() },
    });
  }

  /**
   * Query decisions with filtering, pagination, and sorting.
   */
  async findMany(
    options: DecisionQueryOptions = {},
    tx?: Prisma.TransactionClient
  ): Promise<{ decisions: any[]; total: number }> {
    const client = tx || prisma;
    const {
      projectId,
      status,
      category,
      priority,
      authorId,
      search,
      skip = 0,
      take = 20,
      orderBy = { createdAt: 'desc' },
    } = options;

    const where: Prisma.DecisionWhereInput = {
      ...(projectId && { projectId }),
      ...(status && { status }),
      ...(category && { category }),
      ...(priority && { priority }),
      ...(authorId && { authorId }),
      ...(search && {
        OR: [
          { title: { contains: search, mode: 'insensitive' } },
          { code: { contains: search, mode: 'insensitive' } },
          { reasoning: { contains: search, mode: 'insensitive' } },
        ],
      }),
    };

    const [decisions, total] = await Promise.all([
      client.decision.findMany({
        where,
        skip,
        take,
        orderBy,
        include: {
          author: { select: { id: true, name: true, email: true, role: true } },
          project: { select: { id: true, name: true, slug: true } },
          _count: {
            select: {
              assumptions: true,
              alternatives: true,
              evidenceRefs: true,
              revisions: true,
              outgoingEdges: true,
              incomingEdges: true,
            },
          },
        },
      }),
      client.decision.count({ where }),
    ]);

    return { decisions, total };
  }

  /**
   * Update decision fields.
   */
  async update(id: string, data: Prisma.DecisionUpdateInput, tx?: Prisma.TransactionClient): Promise<Decision> {
    const client = tx || prisma;
    return client.decision.update({
      where: { id },
      data,
    });
  }

  /**
   * Update a decision and record an immutable version revision in a single atomic transaction.
   * Concurrency Invariant (SEC-01 & SEC-03):
   * 1. Acquires an exclusive row lock on the decision row (SELECT ... FOR UPDATE).
   * 2. Enforces that the decision status is still DRAFT under the lock, rejecting non-drafts with 409 Conflict.
   * 3. Calculates the next version sequentially inside the serialized transaction if not explicitly specified.
   */
  async updateWithRevision(
    id: string,
    updateData: Prisma.DecisionUpdateInput,
    revisionData: {
      version?: string;
      changeSummary: string;
      authorId: string;
      reasoningDiff?: Prisma.InputJsonValue;
      enforceDraftStatus?: boolean;
    },
    externalTx?: Prisma.TransactionClient
  ): Promise<{ decision: Decision; revision: DecisionRevision }> {
    const execute = async (tx: Prisma.TransactionClient) => {
      // 1. Acquire exclusive row lock and enforce DRAFT status invariant inside PostgreSQL transaction (SEC-01)
      const locked = await tx.$queryRaw<Array<{ id: string; status: DecisionStatus }>>`
        SELECT id, status FROM decisions WHERE id = ${id}::uuid FOR UPDATE
      `;

      if (!locked || locked.length === 0) {
        throw new DecisionNotFoundError();
      }

      if (revisionData.enforceDraftStatus && locked[0].status !== DecisionStatus.DRAFT) {
        throw new DecisionNotDraftError();
      }

      // 2. Fetch current snapshot before update
      const currentDecision = await tx.decision.findUniqueOrThrow({
        where: { id },
        include: {
          assumptions: true,
          alternatives: true,
        },
      });

      // 3. Serialized version calculation under row lock (SEC-03)
      let versionToUse: string;
      if (revisionData.version && revisionData.version.trim()) {
        versionToUse = revisionData.version.trim();
      } else {
        const revisionCount = await tx.decisionRevision.count({
          where: { decisionId: id },
        });
        versionToUse = `v1.${revisionCount + 1}`;
      }

      // 4. Perform decision update
      const updatedDecision = await tx.decision.update({
        where: { id },
        data: updateData,
      });

      // 5. Persist immutable revision snapshot
      const revision = await tx.decisionRevision.create({
        data: {
          decisionId: id,
          version: versionToUse,
          changeSummary: revisionData.changeSummary,
          snapshot: currentDecision as unknown as Prisma.InputJsonValue,
          reasoningDiff: revisionData.reasoningDiff,
          authorId: revisionData.authorId,
        },
      });

      return { decision: updatedDecision, revision };
    };

    if (externalTx) {
      return execute(externalTx);
    }
    return prisma.$transaction(execute);
  }

  /**
   * Delete a decision by UUID with atomic status protection.
   * Concurrency Invariant (SEC-02):
   * 1. Acquires an exclusive row lock on the decision row (SELECT ... FOR UPDATE).
   * 2. Enforces that APPROVED decisions can NEVER be deleted, rejecting with 409 Conflict.
   * 3. Prevents check-then-act races against concurrent approval transactions.
   */
  async delete(id: string, externalTx?: Prisma.TransactionClient): Promise<Decision> {
    const execute = async (tx: Prisma.TransactionClient) => {
      // 1. Acquire exclusive row lock on the decision
      const locked = await tx.$queryRaw<Array<{ id: string; status: DecisionStatus; code: string }>>`
        SELECT id, status, code FROM decisions WHERE id = ${id}::uuid FOR UPDATE
      `;

      if (!locked || locked.length === 0) {
        throw new DecisionNotFoundError();
      }

      const record = locked[0];

      // 2. Database boundary invariant: APPROVED decisions can NEVER be deleted (SEC-02)
      if (record.status === DecisionStatus.APPROVED) {
        throw new CannotDeleteApprovedDecisionError();
      }

      // 3. Perform cascaded relational deletion
      return tx.decision.delete({
        where: { id },
      });
    };

    if (externalTx) {
      return execute(externalTx);
    }
    return prisma.$transaction(execute);
  }

  /**
   * Atomically transition decision status with exclusive row locking.
   */
  async updateStatus(
    id: string,
    newStatus: DecisionStatus,
    externalTx?: Prisma.TransactionClient
  ): Promise<Decision> {
    const execute = async (tx: Prisma.TransactionClient) => {
      const locked = await tx.$queryRaw<Array<{ id: string; status: DecisionStatus }>>`
        SELECT id, status FROM decisions WHERE id = ${id}::uuid FOR UPDATE
      `;

      if (!locked || locked.length === 0) {
        throw new DecisionNotFoundError();
      }

      return tx.decision.update({
        where: { id },
        data: { status: newStatus },
      });
    };

    if (externalTx) {
      return execute(externalTx);
    }
    return prisma.$transaction(execute);
  }

  /**
   * Add a verified evidence reference linking PostgreSQL to MongoDB evidence artifact.
   */
  async addEvidenceRef(
    data: {
      decisionId: string;
      mongoEvidenceId: string;
      checksumSha256: string;
      referenceType?: string;
      relevanceScore?: number;
    },
    tx?: Prisma.TransactionClient
  ): Promise<DecisionEvidenceRef> {
    const client = tx || prisma;
    return client.decisionEvidenceRef.create({
      data: {
        decisionId: data.decisionId,
        mongoEvidenceId: data.mongoEvidenceId,
        checksumSha256: data.checksumSha256.toLowerCase().trim(),
        referenceType: data.referenceType || 'primary_proof',
        relevanceScore: data.relevanceScore ?? 100,
      },
    });
  }

  /**
   * Count committed references for a physical file using its SHA-256 checksum (Indexed lookup).
   */
  async countReferencesByChecksum(
    checksumSha256: string,
    tx?: Prisma.TransactionClient
  ): Promise<number> {
    const client = tx || prisma;
    return client.decisionEvidenceRef.count({
      where: { checksumSha256: checksumSha256.toLowerCase().trim() },
    });
  }

  /**
   * Find a specific decision evidence reference by decision UUID and MongoDB ObjectId.
   */
  async findEvidenceRef(
    decisionId: string,
    mongoEvidenceId: string,
    tx?: Prisma.TransactionClient
  ): Promise<DecisionEvidenceRef | null> {
    const client = tx || prisma;
    return client.decisionEvidenceRef.findUnique({
      where: {
        decisionId_mongoEvidenceId: {
          decisionId,
          mongoEvidenceId,
        },
      },
    });
  }

  /**
   * Remove a decision evidence reference in PostgreSQL.
   */
  async removeEvidenceRef(
    decisionId: string,
    mongoEvidenceId: string,
    tx?: Prisma.TransactionClient
  ): Promise<DecisionEvidenceRef> {
    const client = tx || prisma;
    return client.decisionEvidenceRef.delete({
      where: {
        decisionId_mongoEvidenceId: {
          decisionId,
          mongoEvidenceId,
        },
      },
    });
  }
}

export const decisionRepository = new DecisionRepository();

