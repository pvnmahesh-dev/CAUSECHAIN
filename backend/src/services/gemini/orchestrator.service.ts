import crypto from 'crypto';
import { config } from '../../config/env';
import prisma from '../../config/database';
import { isMongoConnected } from '../../config/mongo';
import EvidenceDocumentModel from '../../models/evidenceDocument.model';
import { AgentRole, IAgentFinding } from '../../models/aiAgentRun.model';
import { aiAgentRunRepository } from '../../repositories/mongo/aiAgentRun.repository';
import { AthenaAgent } from './agents/athenaAgent';
import { ChronosAgent } from './agents/chronosAgent';
import { SentronAgent } from './agents/sentronAgent';
import { VeritasAgent } from './agents/veritasAgent';
import { getGeminiProvider } from './geminiClient.service';
import { MockModeForbiddenError } from './geminiErrors';
import { ragPipelineService } from './rag/ragPipeline.service';
import {
  AgentStatus,
  AthenaFindings,
  ChronosFindings,
  CouncilConsolidatedReport,
  CouncilSseEvent,
  IGeminiProvider,
  SentronFindings,
  TokenUsage,
  VeritasFindings,
} from './geminiTypes';

export function isProductionRuntime(): boolean {
  const nodeEnv = (process.env.NODE_ENV || config.nodeEnv || 'development').trim().toLowerCase();
  const appEnv = (process.env.APP_ENV || '').trim().toLowerCase();
  return nodeEnv === 'production' || appEnv === 'production';
}

export interface CouncilOrchestratorDeps {
  decisionFindFirst?: typeof prisma.decision.findFirst;
  relationshipFindMany?: typeof prisma.decisionRelationship.findMany;
  ragService?: Pick<typeof ragPipelineService, 'indexDecision' | 'retrieveRagContext'>;
  persistRun?: typeof aiAgentRunRepository.create;
}

export interface DeliberateOptions {
  projectId: string;
  decisionId: string;
  userId: string;
  userRole: string;
  onEvent?: (event: CouncilSseEvent) => void;
  forceMock?: boolean;
}

export class CouncilOrchestrator {
  private readonly provider: IGeminiProvider;
  private readonly hasCustomProvider: boolean;
  private readonly chronos: ChronosAgent;
  private readonly veritas: VeritasAgent;
  private readonly sentron: SentronAgent;
  private readonly athena: AthenaAgent;
  private readonly deps: CouncilOrchestratorDeps;

  constructor(provider?: IGeminiProvider, deps: CouncilOrchestratorDeps = {}) {
    this.hasCustomProvider = Boolean(provider);
    this.provider = provider || getGeminiProvider();
    this.chronos = new ChronosAgent(this.provider);
    this.veritas = new VeritasAgent(this.provider);
    this.sentron = new SentronAgent(this.provider);
    this.athena = new AthenaAgent(this.provider);
    this.deps = deps;
  }

  public getProvider(): IGeminiProvider {
    return this.provider;
  }

  public getAgents(): {
    chronos: ChronosAgent;
    veritas: VeritasAgent;
    sentron: SentronAgent;
    athena: AthenaAgent;
  } {
    return {
      chronos: this.chronos,
      veritas: this.veritas,
      sentron: this.sentron,
      athena: this.athena,
    };
  }

  async deliberate(options: DeliberateOptions): Promise<CouncilConsolidatedReport> {
    const { projectId, decisionId, onEvent, forceMock } = options;
    const startTime = Date.now();
    const sessionId = `COUNCIL-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;

    const isProd = isProductionRuntime();
    const isStaging = (process.env.APP_ENV || config.appEnv || '').trim().toLowerCase() === 'staging';

    // Strict server-side policy: never permit mock deliberation mode in production
    if (forceMock && isProd) {
      throw new MockModeForbiddenError();
    }

    if (isProd && !isStaging && !this.hasCustomProvider && !config.geminiApiKey) {
      throw new Error('FATAL: GEMINI_API_KEY must be configured for AI Council deliberation in production.');
    }

    // Request-scoped agent resolution: never mutate shared singleton properties
    let activeChronos = this.chronos;
    let activeVeritas = this.veritas;
    let activeSentron = this.sentron;
    let activeAthena = this.athena;

    if (forceMock) {
      const mockProvider = getGeminiProvider(true);
      activeChronos = new ChronosAgent(mockProvider);
      activeVeritas = new VeritasAgent(mockProvider);
      activeSentron = new SentronAgent(mockProvider);
      activeAthena = new AthenaAgent(mockProvider);
    }

    // 1. Gather all Decision Context
    const findDecision = this.deps.decisionFindFirst || prisma.decision.findFirst.bind(prisma.decision);
    const decision = await findDecision({
      where: { id: decisionId, projectId },
      include: {
        author: { select: { name: true, email: true } },
        assumptions: true,
        alternatives: true,
        evidenceRefs: true,
        revisions: {
          include: { author: { select: { name: true } } },
          orderBy: { createdAt: 'desc' },
          take: 10,
        },
        scenarios: true,
      },
    });

    if (!decision) {
      const errEvent: CouncilSseEvent = {
        type: 'error',
        data: { message: 'Decision not found within authorized project boundary.' },
      };
      onEvent?.(errEvent);
      throw new Error('Decision not found within authorized project boundary.');
    }

    // Related decisions
    const findRelationships =
      this.deps.relationshipFindMany ||
      prisma.decisionRelationship.findMany.bind(prisma.decisionRelationship);
    const [outboundRels, inboundRels] = await Promise.all([
      findRelationships({
        where: { sourceDecisionId: decisionId },
        include: { targetDecision: { select: { code: true, title: true } } },
      }),
      findRelationships({
        where: { targetDecisionId: decisionId },
        include: { sourceDecision: { select: { code: true, title: true } } },
      }),
    ]);

    const relatedDecisions = [
      ...outboundRels.map((r) => ({ code: r.targetDecision.code, title: r.targetDecision.title, type: r.type })),
      ...inboundRels.map((r) => ({ code: r.sourceDecision.code, title: r.sourceDecision.title, type: `${r.type} (inbound)` })),
    ];

    // Evidence enrichment from MongoDB (skipped when MongoDB is deferred or disconnected)
    const checksums = decision.evidenceRefs.map((r) => r.checksumSha256);
    let mongoDocs: any[] = [];
    if (isMongoConnected()) {
      try {
        mongoDocs = await EvidenceDocumentModel.find({
          project_id: projectId,
          checksum_sha256: { $in: checksums },
        }).lean();
      } catch {
        // Document metadata optional
      }
    }
    const docMap = new Map(mongoDocs.map((d: any) => [d.checksum_sha256, d]));

    const evidenceRefs = decision.evidenceRefs.map((r) => ({
      refId: r.id,
      checksumSha256: r.checksumSha256,
      note: `Reference type: ${r.referenceType}, relevance: ${r.relevanceScore}`,
      fileName: docMap.get(r.checksumSha256)?.file_name,
    }));

    // Complete RAG Pipeline: Sync decision embedding and retrieve semantic context
    const rag = this.deps.ragService || ragPipelineService;
    let ragContextBundle = { precedents: [] as any[], evidenceSnippets: [] as any[] };
    try {
      await rag.indexDecision(projectId, decisionId);
      ragContextBundle = await rag.retrieveRagContext(
        projectId,
        decisionId,
        `${decision.title}\n\n${decision.description}\n\n${decision.reasoning}`,
        5
      );
    } catch {
      // Non-fatal if RAG embedding or retrieval encounters a transient issue
    }

    // Base agent execution context
    const baseContext = {
      projectId,
      decisionId,
      decisionTitle: decision.title,
      decisionCode: decision.code,
      decisionDescription: decision.description,
      decisionRationale: decision.reasoning,
      assumptions: decision.assumptions.map((a) => ({ id: a.id, description: a.statement, status: a.status })),
      evidenceRefs,
      revisions: decision.revisions.map((r) => ({
        version: r.version,
        summary: r.changeSummary,
        author: r.author.name,
        createdAt: r.createdAt.toISOString(),
      })),
      scenarios: decision.scenarios.map((s) => ({
        id: s.id,
        name: s.name,
        impactScore: s.impactScore,
        riskAssessment: s.riskAssessment,
      })),
      relatedDecisions,
      ragPrecedents: ragContextBundle.precedents,
      ragEvidence: ragContextBundle.evidenceSnippets,
    };

    const isDegraded = !isMongoConnected();
    const degradedNotice = isDegraded
      ? {
          isDegraded: true,
          reason: 'MongoDB is unavailable or deferred. Evidence enrichment and dossier persistence are degraded.',
        }
      : undefined;

    // Emit Init Event
    onEvent?.({
      type: 'council_init',
      data: {
        sessionId,
        decisionId,
        decisionTitle: decision.title,
        agents: ['chronos', 'veritas', 'sentron', 'athena'],
        degradedNotice,
      },
    });

    const tokens: TokenUsage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };
    const agentStatuses: Record<'chronos' | 'veritas' | 'sentron' | 'athena', AgentStatus> = {
      chronos: 'PENDING',
      veritas: 'PENDING',
      sentron: 'PENDING',
      athena: 'PENDING',
    };
    const agentFindings: {
      chronos?: ChronosFindings;
      veritas?: VeritasFindings;
      sentron?: SentronFindings;
      athena?: AthenaFindings;
    } = {};

    function addTokens(usage?: TokenUsage) {
      if (!usage) return;
      tokens.inputTokens += usage.inputTokens || 0;
      tokens.outputTokens += usage.outputTokens || 0;
      tokens.totalTokens += usage.totalTokens || 0;
    }

    // =========================================================================
    // PHASE 2: Parallel Execution of Chronos & Veritas (with live token streaming)
    // =========================================================================
    agentStatuses.chronos = 'RUNNING';
    agentStatuses.veritas = 'RUNNING';
    onEvent?.({ type: 'agent_start', data: { agent: 'chronos', role: activeChronos.role, timestamp: new Date().toISOString() } });
    onEvent?.({ type: 'agent_start', data: { agent: 'veritas', role: activeVeritas.role, timestamp: new Date().toISOString() } });

    const [chronosResult, veritasResult] = await Promise.allSettled([
      onEvent
        ? activeChronos.executeStream(baseContext, (delta) =>
            onEvent({ type: 'agent_chunk', data: { agent: 'chronos', delta } })
          )
        : activeChronos.execute(baseContext),
      onEvent
        ? activeVeritas.executeStream(baseContext, (delta) =>
            onEvent({ type: 'agent_chunk', data: { agent: 'veritas', delta } })
          )
        : activeVeritas.execute(baseContext),
    ]);

    // Handle Chronos
    if (chronosResult.status === 'fulfilled') {
      agentStatuses.chronos = 'COMPLETED';
      agentFindings.chronos = chronosResult.value.findings;
      addTokens(chronosResult.value.tokensUsed);
      onEvent?.({
        type: 'agent_complete',
        data: { agent: 'chronos', findings: chronosResult.value.findings, durationMs: chronosResult.value.executionMs },
      });
    } else {
      agentStatuses.chronos = 'FAILED';
      onEvent?.({
        type: 'agent_error',
        data: { agent: 'chronos', error: chronosResult.reason?.message || 'Execution error', durationMs: 0 },
      });
    }

    // Handle Veritas
    if (veritasResult.status === 'fulfilled') {
      agentStatuses.veritas = 'COMPLETED';
      agentFindings.veritas = veritasResult.value.findings;
      addTokens(veritasResult.value.tokensUsed);
      onEvent?.({
        type: 'agent_complete',
        data: { agent: 'veritas', findings: veritasResult.value.findings, durationMs: veritasResult.value.executionMs },
      });
    } else {
      agentStatuses.veritas = 'FAILED';
      onEvent?.({
        type: 'agent_error',
        data: { agent: 'veritas', error: veritasResult.reason?.message || 'Execution error', durationMs: 0 },
      });
    }

    // =========================================================================
    // PHASE 3: Sentron (Contradiction & Risk Analyst, with live token streaming)
    // =========================================================================
    agentStatuses.sentron = 'RUNNING';
    onEvent?.({ type: 'agent_start', data: { agent: 'sentron', role: activeSentron.role, timestamp: new Date().toISOString() } });

    try {
      const sentronContext = {
        ...baseContext,
        priorFindings: {
          chronos: agentFindings.chronos,
          veritas: agentFindings.veritas,
        },
      };
      const sentronRes = onEvent
        ? await activeSentron.executeStream(sentronContext, (delta) =>
            onEvent({ type: 'agent_chunk', data: { agent: 'sentron', delta } })
          )
        : await activeSentron.execute(sentronContext);

      agentStatuses.sentron = 'COMPLETED';
      agentFindings.sentron = sentronRes.findings;
      addTokens(sentronRes.tokensUsed);
      onEvent?.({
        type: 'agent_complete',
        data: { agent: 'sentron', findings: sentronRes.findings, durationMs: sentronRes.executionMs },
      });
    } catch (err: any) {
      agentStatuses.sentron = 'FAILED';
      onEvent?.({
        type: 'agent_error',
        data: { agent: 'sentron', error: err.message || 'Execution error', durationMs: 0 },
      });
    }

    // =========================================================================
    // PHASE 4: Athena (Strategic Reasoning Agent, with live token streaming)
    // =========================================================================
    agentStatuses.athena = 'RUNNING';
    onEvent?.({ type: 'agent_start', data: { agent: 'athena', role: activeAthena.role, timestamp: new Date().toISOString() } });

    try {
      const athenaContext = {
        ...baseContext,
        priorFindings: {
          chronos: agentFindings.chronos,
          veritas: agentFindings.veritas,
          sentron: agentFindings.sentron,
        },
      };
      const athenaRes = onEvent
        ? await activeAthena.executeStream(athenaContext, (delta) =>
            onEvent({ type: 'agent_chunk', data: { agent: 'athena', delta } })
          )
        : await activeAthena.execute(athenaContext);

      agentStatuses.athena = 'COMPLETED';
      agentFindings.athena = athenaRes.findings;
      addTokens(athenaRes.tokensUsed);
      onEvent?.({
        type: 'agent_complete',
        data: { agent: 'athena', findings: athenaRes.findings, durationMs: athenaRes.executionMs },
      });
    } catch (err: any) {
      agentStatuses.athena = 'FAILED';
      onEvent?.({
        type: 'agent_error',
        data: { agent: 'athena', error: err.message || 'Execution error', durationMs: 0 },
      });
    }

    // =========================================================================
    // PHASE 5: Synthesis & Consensus Computation
    // =========================================================================
    onEvent?.({ type: 'synthesis_start', data: { timestamp: new Date().toISOString() } });

    const totalExecutionMs = Date.now() - startTime;
    const { consensusScore, executiveSummary, tensions, recommendations } = this.synthesizeConsensus(
      decision.title,
      agentFindings,
      agentStatuses
    );

    // Compute integrity hash (SHA-256 of stringified findings and summary)
    const contentToHash = JSON.stringify({
      sessionId,
      decisionId,
      executiveSummary,
      consensusScore,
      agentFindings,
    });
    const integrityHash = crypto.createHash('sha256').update(contentToHash).digest('hex');

    // Estimate cost: approx $0.15 per 1M input tokens, $0.60 per 1M output tokens for Flash
    const estimatedCostUsd = Number(
      ((tokens.inputTokens * 0.00000015) + (tokens.outputTokens * 0.00000060)).toFixed(6)
    );

    const degradedMode = {
      isDegraded,
      evidenceEnriched: isMongoConnected() && mongoDocs.length > 0,
      dossierPersisted: isMongoConnected(),
      reason: isDegraded
        ? 'Operating in degraded mode: MongoDB persistence and full evidence document retrieval are unavailable or deferred.'
        : undefined,
    };

    const report: CouncilConsolidatedReport = {
      sessionId,
      projectId,
      decisionId,
      decisionCode: decision.code,
      decisionTitle: decision.title,
      executiveSummary,
      consensusScore,
      tensionsAndDisagreements: tensions,
      actionableRecommendations: recommendations,
      agentFindings,
      agentStatuses,
      totalExecutionMs,
      totalTokensUsed: tokens,
      estimatedCostUsd,
      integrityHash,
      degradedMode,
    };

    onEvent?.({ type: 'synthesis_complete', data: { report } });
    onEvent?.({
      type: 'council_complete',
      data: { sessionId, totalExecutionMs, consensusScore },
    });

    // =========================================================================
    // PHASE 6: Persist in MongoDB ai_agent_runs
    // =========================================================================
    try {
      const findingsList: IAgentFinding[] = [];

      if (agentFindings.chronos) {
        findingsList.push({
          agent_role: 'historian',
          agent_name: 'Chronos',
          headline: agentFindings.chronos.keyInsight,
          type: 'historical_context',
          severity: 'info',
          content: agentFindings.chronos.evolutionAnalysis,
          citations: agentFindings.chronos.historicalPrecedents.map((p) => `${p.decisionCode}: ${p.title}`),
          confidence_score: agentFindings.chronos.confidenceRating,
        });
      }

      if (agentFindings.veritas) {
        findingsList.push({
          agent_role: 'evidence_analyst',
          agent_name: 'Veritas',
          headline: `Evidence Quality: ${agentFindings.veritas.evidenceQualityScore}/100 (${agentFindings.veritas.factualConsistencyVerdict})`,
          type: 'evidence_assessment',
          severity: agentFindings.veritas.factualConsistencyVerdict === 'VERIFIED' ? 'success' : 'warning',
          content: agentFindings.veritas.summary,
          citations: agentFindings.veritas.verifiedFacts.map((f) => `Ref ${f.evidenceRefId}: ${f.claim}`),
          confidence_score: agentFindings.veritas.evidenceQualityScore,
        });
      }

      if (agentFindings.sentron) {
        findingsList.push({
          agent_role: 'risk_analyst',
          agent_name: 'Sentron',
          headline: `Overall Risk Score: ${agentFindings.sentron.overallRiskScore}/100`,
          type: 'risk_warning',
          severity: agentFindings.sentron.overallRiskScore > 60 ? 'critical' : 'warning',
          content: agentFindings.sentron.summary,
          citations: agentFindings.sentron.contradictions.map((c) => `${c.conflictType} (${c.severity}): ${c.description}`),
          confidence_score: agentFindings.sentron.confidenceRating,
        });
      }

      if (agentFindings.athena) {
        findingsList.push({
          agent_role: 'strategist',
          agent_name: 'Athena',
          headline: agentFindings.athena.executiveRecommendation,
          type: 'alternative_recommendation',
          severity: 'info',
          content: agentFindings.athena.downstreamConsequences.join('; '),
          citations: agentFindings.athena.alternativeDecisions.map((a) => `${a.title} (${a.recommendationLevel})`),
          confidence_score: agentFindings.athena.strategicAlignmentScore,
        });
      }

      const activeAgents: AgentRole[] = [];
      if (agentStatuses.chronos === 'COMPLETED') activeAgents.push('historian');
      if (agentStatuses.veritas === 'COMPLETED') activeAgents.push('evidence_analyst');
      if (agentStatuses.sentron === 'COMPLETED') activeAgents.push('risk_analyst');
      if (agentStatuses.athena === 'COMPLETED') activeAgents.push('strategist');

      const allSuccess = Object.values(agentStatuses).every((s) => s === 'COMPLETED');
      const allFailed = Object.values(agentStatuses).every((s) => s === 'FAILED');

      const persistRun = this.deps.persistRun || aiAgentRunRepository.create.bind(aiAgentRunRepository);
      if (this.deps.persistRun || isMongoConnected()) {
        await persistRun({
          decision_id: decisionId,
          project_id: projectId,
          session_id: sessionId,
          prompt_input: `Deliberation request for ADR ${decision.code}: ${decision.title}`,
          deliberation_status: allSuccess ? 'completed' : allFailed ? 'failed' : 'flagged',
          total_tokens_consumed: tokens.totalTokens,
          total_execution_ms: totalExecutionMs,
          agents_participated: activeAgents,
          findings: findingsList,
          synthesis_summary: executiveSummary,
          integrity_hash: integrityHash,
          raw_report: report,
          model_name: config.geminiModel || 'gemini-3.1-flash-lite',
          estimated_cost_usd: estimatedCostUsd,
        });
      }
    } catch (persistErr) {
      console.error('Failed to persist AI Council run in MongoDB:', persistErr);
    }

    return report;
  }

  private synthesizeConsensus(
    title: string,
    findings: {
      chronos?: ChronosFindings;
      veritas?: VeritasFindings;
      sentron?: SentronFindings;
      athena?: AthenaFindings;
    },
    statuses: Record<string, AgentStatus>
  ): {
    consensusScore: number;
    executiveSummary: string;
    tensions: string[];
    recommendations: string[];
  } {
    let weightedSum = 0;
    let totalWeight = 0;

    if (findings.veritas) {
      weightedSum += findings.veritas.evidenceQualityScore * 0.3;
      totalWeight += 0.3;
    }
    if (findings.sentron) {
      const safetyScore = Math.max(0, 100 - findings.sentron.overallRiskScore);
      weightedSum += safetyScore * 0.3;
      totalWeight += 0.3;
    }
    if (findings.athena) {
      weightedSum += findings.athena.strategicAlignmentScore * 0.25;
      totalWeight += 0.25;
    }
    if (findings.chronos) {
      weightedSum += findings.chronos.confidenceRating * 0.15;
      totalWeight += 0.15;
    }

    const consensusScore = totalWeight > 0 ? Math.round(weightedSum / totalWeight) : 50;

    const tensions: string[] = [];
    if (findings.sentron && findings.sentron.contradictions.length > 0) {
      findings.sentron.contradictions.forEach((c) => {
        tensions.push(`[${c.severity}] ${c.description} (Mitigation: ${c.mitigation})`);
      });
    }
    if (findings.veritas && findings.veritas.unverifiedClaims.length > 0) {
      findings.veritas.unverifiedClaims.forEach((u) => {
        tensions.push(`[UNVERIFIED CLAIM] ${u.claim} - ${u.reason}`);
      });
    }

    const recommendations: string[] = [];
    if (findings.athena) {
      recommendations.push(findings.athena.executiveRecommendation);
      findings.athena.alternativeDecisions
        .filter((a) => a.recommendationLevel === 'RECOMMENDED')
        .forEach((a) => recommendations.push(`Consider Alternative: ${a.title} - ${a.rationale}`));
    }
    if (findings.sentron?.failureModes) {
      findings.sentron.failureModes.forEach((f) => recommendations.push(`Address Failure Mode: ${f}`));
    }
    if (recommendations.length === 0) {
      recommendations.push('Maintain active architectural monitoring and document empirical verification artifacts.');
    }

    const failedAgents = Object.entries(statuses)
      .filter(([_, st]) => st === 'FAILED')
      .map(([name]) => name);

    let executiveSummary = `The AI Decision Council evaluated "${title}" with an overall consensus score of ${consensusScore}/100. `;
    if (failedAgents.length > 0) {
      executiveSummary += `Note: Partial agent execution occurred (${failedAgents.join(', ')} failed). `;
    }
    if (findings.athena) {
      executiveSummary += findings.athena.executiveRecommendation;
    } else {
      executiveSummary += 'Architectural consensus reached across active evaluation vectors.';
    }

    return {
      consensusScore,
      executiveSummary,
      tensions,
      recommendations,
    };
  }
}

export const councilOrchestrator = new CouncilOrchestrator();
export default councilOrchestrator;
