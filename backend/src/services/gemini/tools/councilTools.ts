import prisma from '../../../config/database';
import { isMongoConnected } from '../../../config/mongo';
import EvidenceDocumentModel from '../../../models/evidenceDocument.model';
import vectorEmbeddingRepository from '../../../repositories/vectorEmbedding.repository';
import { PromptSanitizer } from '../promptSanitizer';

export interface CouncilToolContext {
  projectId: string;
  userId: string;
  userRole: string;
}

export interface CouncilToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  execute: (context: CouncilToolContext, args: any) => Promise<any>;
}

export class CouncilToolRegistry {
  private tools: Map<string, CouncilToolDefinition> = new Map();

  constructor() {
    this.registerDefaultTools();
  }

  register(tool: CouncilToolDefinition): void {
    this.tools.set(tool.name, tool);
  }

  getTool(name: string): CouncilToolDefinition | undefined {
    return this.tools.get(name);
  }

  getAllDefinitions(): Array<{ name: string; description: string; parameters: Record<string, unknown> }> {
    return Array.from(this.tools.values()).map((t) => ({
      name: t.name,
      description: t.description,
      parameters: t.parameters,
    }));
  }

  async executeTool(name: string, context: CouncilToolContext, args: any): Promise<any> {
    const tool = this.tools.get(name);
    if (!tool) {
      throw new Error(`Tool "${name}" is not registered in the Council Tool Registry.`);
    }
    return tool.execute(context, args);
  }

  private registerDefaultTools(): void {
    // 1. RetrieveDecision
    this.register({
      name: 'RetrieveDecision',
      description: 'Retrieve details, status, priority, category, and rationale for a decision within the authorized project.',
      parameters: {
        type: 'OBJECT',
        properties: {
          decisionId: { type: 'STRING', description: 'The UUID of the decision.' },
        },
        required: ['decisionId'],
      },
      execute: async (ctx, args) => {
        const decision = await prisma.decision.findFirst({
          where: { id: args.decisionId, projectId: ctx.projectId },
          include: {
            author: { select: { id: true, name: true, role: true } },
            assumptions: true,
            alternatives: true,
          },
        });
        if (!decision) {
          return { error: 'Decision not found within authorized project boundary.' };
        }
        return {
          id: decision.id,
          code: decision.code,
          title: decision.title,
          description: PromptSanitizer.sanitizeText(decision.description),
          rationale: PromptSanitizer.sanitizeText(decision.reasoning),
          expectedOutcome: PromptSanitizer.sanitizeText(decision.expectedOutcome),
          status: decision.status,
          priority: decision.priority,
          category: decision.category,
          assumptions: decision.assumptions.map((a) => ({
            id: a.id,
            statement: PromptSanitizer.sanitizeText(a.statement),
            status: a.status,
          })),
          alternatives: decision.alternatives.map((alt) => ({
            id: alt.id,
            name: alt.name,
            pros: alt.pros,
            cons: alt.cons,
            rejectionReason: PromptSanitizer.sanitizeText(alt.rejectionReason),
          })),
        };
      },
    });

    // 2. RetrieveDecisionHistory
    this.register({
      name: 'RetrieveDecisionHistory',
      description: 'Retrieve immutable historical revisions, version diffs, and change summaries for a decision.',
      parameters: {
        type: 'OBJECT',
        properties: {
          decisionId: { type: 'STRING', description: 'The UUID of the decision.' },
        },
        required: ['decisionId'],
      },
      execute: async (ctx, args) => {
        // Enforce project boundary
        const decision = await prisma.decision.findFirst({
          where: { id: args.decisionId, projectId: ctx.projectId },
          select: { id: true },
        });
        if (!decision) {
          return { error: 'Decision not found within authorized project boundary.' };
        }

        const revisions = await prisma.decisionRevision.findMany({
          where: { decisionId: args.decisionId },
          include: { author: { select: { name: true } } },
          orderBy: { createdAt: 'desc' },
          take: 10,
        });

        return revisions.map((r) => ({
          version: r.version,
          changeSummary: PromptSanitizer.sanitizeText(r.changeSummary),
          author: r.author.name,
          createdAt: r.createdAt.toISOString(),
          reasoningDiff: r.reasoningDiff,
        }));
      },
    });

    // 3. RetrieveEvidence
    this.register({
      name: 'RetrieveEvidence',
      description: 'Retrieve linked empirical evidence documents, checksums, and verification artifacts for a decision.',
      parameters: {
        type: 'OBJECT',
        properties: {
          decisionId: { type: 'STRING', description: 'The UUID of the decision.' },
        },
        required: ['decisionId'],
      },
      execute: async (ctx, args) => {
        const decision = await prisma.decision.findFirst({
          where: { id: args.decisionId, projectId: ctx.projectId },
          select: { id: true },
        });
        if (!decision) {
          return { error: 'Decision not found within authorized project boundary.' };
        }

        const refs = await prisma.decisionEvidenceRef.findMany({
          where: { decisionId: args.decisionId },
        });

        // Enrich with MongoDB document metadata if available
        const checksums = refs.map((r) => r.checksumSha256);
        let mongoDocs: any[] = [];
        if (isMongoConnected()) {
          try {
            mongoDocs = await EvidenceDocumentModel.find({
              project_id: ctx.projectId,
              checksum_sha256: { $in: checksums },
            }).lean();
          } catch {
            // Documents metadata optional
          }
        }

        const docMap = new Map(mongoDocs.map((d: any) => [d.checksum_sha256, d]));

        return refs.map((r) => {
          const doc: any = docMap.get(r.checksumSha256);
          return {
            refId: r.id,
            evidenceId: r.mongoEvidenceId,
            checksumSha256: r.checksumSha256,
            referenceType: r.referenceType,
            relevanceScore: r.relevanceScore,
            fileName: doc?.file_name || 'unknown_artifact',
            mimeType: doc?.mime_type || 'application/octet-stream',
            fileSizeBytes: doc?.file_size_bytes || 0,
            ingestionStatus: doc?.ingestion_status || 'CONFIRMED',
          };
        });
      },
    });

    // 4. RetrieveRelatedDecisions
    this.register({
      name: 'RetrieveRelatedDecisions',
      description: 'Retrieve inbound and outbound relational links between decisions within the project.',
      parameters: {
        type: 'OBJECT',
        properties: {
          decisionId: { type: 'STRING', description: 'The UUID of the decision.' },
        },
        required: ['decisionId'],
      },
      execute: async (ctx, args) => {
        const decision = await prisma.decision.findFirst({
          where: { id: args.decisionId, projectId: ctx.projectId },
          select: { id: true },
        });
        if (!decision) {
          return { error: 'Decision not found within authorized project boundary.' };
        }

        const [outbound, inbound] = await Promise.all([
          prisma.decisionRelationship.findMany({
            where: { sourceDecisionId: args.decisionId },
            include: { targetDecision: { select: { id: true, code: true, title: true, status: true } } },
          }),
          prisma.decisionRelationship.findMany({
            where: { targetDecisionId: args.decisionId },
            include: { sourceDecision: { select: { id: true, code: true, title: true, status: true } } },
          }),
        ]);

        return {
          outbound: outbound.map((rel) => ({
            id: rel.id,
            targetDecisionCode: rel.targetDecision.code,
            targetTitle: rel.targetDecision.title,
            targetStatus: rel.targetDecision.status,
            type: rel.type,
            rationale: PromptSanitizer.sanitizeText(rel.rationale || ''),
          })),
          inbound: inbound.map((rel) => ({
            id: rel.id,
            sourceDecisionCode: rel.sourceDecision.code,
            sourceTitle: rel.sourceDecision.title,
            sourceStatus: rel.sourceDecision.status,
            type: rel.type,
            rationale: PromptSanitizer.sanitizeText(rel.rationale || ''),
          })),
        };
      },
    });

    // 5. RetrieveProjectScenarios
    this.register({
      name: 'RetrieveProjectScenarios',
      description: 'Retrieve counterfactual what-if scenarios, impact scores, and assessments for the decision.',
      parameters: {
        type: 'OBJECT',
        properties: {
          decisionId: { type: 'STRING', description: 'The UUID of the decision.' },
        },
        required: ['decisionId'],
      },
      execute: async (ctx, args) => {
        const decision = await prisma.decision.findFirst({
          where: { id: args.decisionId, projectId: ctx.projectId },
          select: { id: true },
        });
        if (!decision) {
          return { error: 'Decision not found within authorized project boundary.' };
        }

        const scenarios = await prisma.scenario.findMany({
          where: { decisionId: args.decisionId },
        });

        return scenarios.map((s) => ({
          id: s.id,
          name: s.name,
          divergencePoint: PromptSanitizer.sanitizeText(s.divergencePoint),
          impactScore: s.impactScore,
          riskAssessment: PromptSanitizer.sanitizeText(s.riskAssessment),
          pros: s.pros,
          cons: s.cons,
          recommendationLevel: s.recommendationLevel,
        }));
      },
    });

    // 6. SearchHistoricalDecisions (RAG via pgvector)
    this.register({
      name: 'SearchHistoricalDecisions',
      description: 'Perform semantic vector similarity search over historical decisions strictly scoped to this project.',
      parameters: {
        type: 'OBJECT',
        properties: {
          query: { type: 'STRING', description: 'Semantic search query string.' },
          limit: { type: 'INTEGER', description: 'Maximum results to return (1-10).' },
        },
        required: ['query'],
      },
      execute: async (ctx, args) => {
        const { getGeminiProvider } = await import('../geminiClient.service');
        const provider = getGeminiProvider();
        const embedding = await provider.embedContent(args.query);

        const results = await vectorEmbeddingRepository.searchSimilar({
          projectId: ctx.projectId,
          queryEmbedding: embedding,
          entityType: 'DECISION',
          limit: Math.min(10, Math.max(1, args.limit || 5)),
          minSimilarity: 0.1,
        });

        return results.map((r) => ({
          decisionId: r.entityId,
          contentPreview: PromptSanitizer.sanitizeText(r.content),
          similarity: Number(r.similarity.toFixed(4)),
          metadata: r.metadata,
        }));
      },
    });

    // 7. AnalyzeDecisionDependencies
    this.register({
      name: 'AnalyzeDecisionDependencies',
      description: 'Analyze the graph of dependencies to detect circular dependency cycles and compute depth.',
      parameters: {
        type: 'OBJECT',
        properties: {
          decisionId: { type: 'STRING', description: 'The UUID of the decision.' },
        },
        required: ['decisionId'],
      },
      execute: async (ctx, args) => {
        const relationships = await prisma.decisionRelationship.findMany({
          where: {
            sourceDecision: { projectId: ctx.projectId },
            type: { in: ['DEPENDS_ON', 'CONTRADICTS', 'SUPPORTS'] },
          },
        });

        const adj = new Map<string, string[]>();
        for (const rel of relationships) {
          if (!adj.has(rel.sourceDecisionId)) adj.set(rel.sourceDecisionId, []);
          adj.get(rel.sourceDecisionId)!.push(rel.targetDecisionId);
        }

        // Detect cycles reachable from args.decisionId
        const visited = new Set<string>();
        const inStack = new Set<string>();
        let cycleDetected = false;
        const cyclePath: string[] = [];

        function dfs(curr: string, path: string[]): boolean {
          visited.add(curr);
          inStack.add(curr);
          path.push(curr);

          const neighbors = adj.get(curr) || [];
          for (const next of neighbors) {
            if (!visited.has(next)) {
              if (dfs(next, path)) return true;
            } else if (inStack.has(next)) {
              cycleDetected = true;
              path.push(next);
              cyclePath.push(...path);
              return true;
            }
          }

          inStack.delete(curr);
          path.pop();
          return false;
        }

        dfs(args.decisionId, []);

        return {
          rootDecisionId: args.decisionId,
          cycleDetected,
          cyclePath: cycleDetected ? cyclePath : [],
          totalProjectDependencies: relationships.length,
        };
      },
    });
  }
}

export const councilToolRegistry = new CouncilToolRegistry();
export default councilToolRegistry;
