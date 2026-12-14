/**
 * CAUSECHAIN — P0 Security Regression Suite: AI Council Mock-Mode & Singleton Isolation
 *
 * Verifies:
 *   Test A — Strict production rejection of `?mock=true` / `forceMock: true`
 *            (controller JSON, controller SSE, and orchestrator defense-in-depth)
 *   Test B — Shared singleton reference immutability during permitted mock requests
 *   Test C — Concurrent isolation between live and mock requests
 *   Test D — Subsequent live request still executes against real provider after mock run
 *   Test E — Existing deterministic mock execution, SSE events, and mid-stream abort compatibility
 */

process.env.NODE_ENV = 'test';

import assert from 'assert';
import EventEmitter from 'events';
import { Request, Response } from 'express';
import prisma from '../config/database';
import { aiCouncilController } from '../controllers/aiCouncil.controller';
import { errorHandler } from '../middleware/errorHandler';
import { MockModeForbiddenError } from '../services/gemini/geminiErrors';
import {
  GeminiContentParams,
  GeminiContentResult,
  GeminiStreamChunk,
  IGeminiProvider,
} from '../services/gemini/geminiTypes';
import { ragPipelineService } from '../services/gemini/rag/ragPipeline.service';
import councilOrchestrator, {
  CouncilOrchestrator,
  CouncilOrchestratorDeps,
} from '../services/gemini/orchestrator.service';

let totalTests = 0;
let passedTests = 0;

function pass(name: string, detail = '') {
  totalTests++;
  passedTests++;
  console.log(`✅ PASS - ${name}${detail ? ` (${detail})` : ''}`);
}

function buildStubDecision(decisionId: string, projectId: string) {
  return {
    id: decisionId,
    projectId,
    code: 'DEC-SEC-900',
    title: 'Isolate Per-Request Provider Execution',
    description: 'Ensure mock deliberations never mutate shared live AI Council state.',
    reasoning: 'Request-scoped construction prevents concurrent provider contamination.',
    author: { name: 'Marcus Vance', email: 'marcus.vance@causechain.internal' },
    assumptions: [
      { id: 'asm-1', statement: 'Async requests execute concurrently under Node event loop', status: 'VALID' },
    ],
    alternatives: [],
    evidenceRefs: [],
    revisions: [
      {
        version: 'v1.0',
        changeSummary: 'Initial baseline',
        author: { name: 'Marcus Vance' },
        createdAt: new Date('2026-11-01T00:00:00Z'),
      },
    ],
    scenarios: [],
  };
}

function createOfflineDeps(decisionId: string, projectId: string): CouncilOrchestratorDeps {
  return {
    decisionFindFirst: (async () => buildStubDecision(decisionId, projectId)) as any,
    relationshipFindMany: (async () => []) as any,
    ragService: {
      indexDecision: async () => undefined,
      retrieveRagContext: async () => ({
        targetDecisionId: decisionId,
        precedents: [],
        evidenceSnippets: [],
      }),
    },
    persistRun: (async () => ({}) as any) as any,
  };
}

/**
 * Deterministic mock "live" provider spy that embeds a distinctive sentinel marker
 * so tests can prove which requests touched the real provider vs MockGeminiProvider.
 */
class SpyLiveProvider implements IGeminiProvider {
  public callCount = 0;
  public streamCallCount = 0;
  private readonly delayMs: number;
  public readonly tag: string;

  constructor(tag = 'LIVE_GEMINI_SENTINEL', delayMs = 0) {
    this.tag = tag;
    this.delayMs = delayMs;
  }

  private buildAgentPayload(systemInstruction = '') {
    const lower = systemInstruction.toLowerCase();
    if (lower.includes('you are chronos')) {
      return {
        agentName: 'chronos',
        roleSummary: 'Historical Evolution Analyst',
        keyInsight: `${this.tag}: Chronos real-provider insight`,
        evolutionAnalysis: `${this.tag}: Evolution analysis`,
        historicalPrecedents: [{ decisionCode: 'DEC-001', title: 'Baseline', outcome: 'Valid' }],
        assumptionDrift: [],
        confidenceRating: 88,
      };
    }
    if (lower.includes('you are veritas')) {
      return {
        agentName: 'veritas',
        roleSummary: 'Empirical Evidence Analyst',
        summary: `${this.tag}: Veritas real-provider verification`,
        evidenceQualityScore: 91,
        factualConsistencyVerdict: 'VERIFIED',
        verifiedFacts: [{ evidenceRefId: 'EV-LIVE-1', claim: 'Verified claim', accuracyStatus: 'ACCURATE' }],
        unverifiedClaims: [],
        missingEvidence: [],
      };
    }
    if (lower.includes('you are sentron')) {
      return {
        agentName: 'sentron',
        roleSummary: 'Contradiction & Risk Analyst',
        summary: `${this.tag}: Sentron real-provider risk audit`,
        overallRiskScore: 19,
        riskLevel: 'LOW',
        contradictions: [],
        failureModes: [`${this.tag}: Failure mode watch`],
        confidenceRating: 89,
      };
    }
    return {
      agentName: 'athena',
      roleSummary: 'Strategic Alignment Strategist',
      executiveRecommendation: `${this.tag}: Proceed cleanly with real provider`,
      strategicAlignmentScore: 93,
      alternativeDecisions: [{ title: 'Keep live path', recommendationLevel: 'RECOMMENDED', rationale: `${this.tag}` }],
      tradeOffMatrix: [{ option: 'Live', pros: ['Safe'], cons: ['Latency'] }],
      downstreamConsequences: [`${this.tag}: Zero mock leakage`],
    };
  }

  async generateContent(params: GeminiContentParams): Promise<GeminiContentResult> {
    this.callCount++;
    if (this.delayMs > 0) await new Promise((r) => setTimeout(r, this.delayMs));
    const parsedJson = this.buildAgentPayload(params.systemInstruction);
    return {
      text: JSON.stringify(parsedJson),
      parsedJson,
      tokensUsed: { inputTokens: 100, outputTokens: 50, totalTokens: 150 },
      finishReason: 'STOP',
    };
  }

  async *generateContentStream(params: GeminiContentParams): AsyncIterable<GeminiStreamChunk> {
    this.streamCallCount++;
    if (this.delayMs > 0) await new Promise((r) => setTimeout(r, this.delayMs));
    const parsedJson = this.buildAgentPayload(params.systemInstruction);
    const text = JSON.stringify(parsedJson);
    yield {
      deltaText: text,
      isFinal: false,
      tokensUsed: { inputTokens: 100, outputTokens: 50, totalTokens: 150 },
    };
    yield { deltaText: '', isFinal: true };
  }

  async embedContent(): Promise<number[]> {
    return new Array(768).fill(0);
  }

  async countTokens(): Promise<number> {
    return 42;
  }
}

function createMockReqRes(query: Record<string, unknown>, headers: Record<string, string> = {}) {
  const req = new EventEmitter() as unknown as Request & EventEmitter;
  (req as any).params = { projectId: 'proj-p0-test', decisionId: 'dec-p0-test' };
  (req as any).query = query;
  (req as any).headers = headers;
  (req as any).user = { id: 'user-p0-test', globalRole: 'ARCHITECT' };
  (req as any).project = { id: 'proj-p0-test', memberRole: 'Supervisor' };

  let statusCode = 200;
  let jsonBody: unknown = null;
  let ended = false;
  const resHeaders: Record<string, string> = {};
  const sseChunks: string[] = [];

  const res = {
    get writableEnded() {
      return ended;
    },
    setHeader: (k: string, v: string) => {
      resHeaders[k.toLowerCase()] = v;
    },
    flushHeaders: () => undefined,
    status: (code: number) => {
      statusCode = code;
      return res;
    },
    json: (body: unknown) => {
      jsonBody = body;
      ended = true;
      return res;
    },
    write: (chunk: string) => {
      sseChunks.push(chunk);
      return true;
    },
    end: () => {
      ended = true;
      return res;
    },
  } as unknown as Response;

  return {
    req,
    res,
    getStatus: () => statusCode,
    getJson: () => jsonBody,
    getHeaders: () => resHeaders,
    getSseChunks: () => sseChunks,
  };
}

async function runMockIsolationSuite() {
  console.log('\n====================================================================');
  console.log('   CAUSECHAIN P0 SECURITY REGRESSION: AI COUNCIL MOCK ISOLATION');
  console.log('====================================================================\n');

  const originalNodeEnv = process.env.NODE_ENV;
  const originalAppEnv = process.env.APP_ENV;
  const projectId = '11111111-1111-4111-8111-111111111111';
  const decisionId = '22222222-2222-4222-8222-222222222222';
  const deps = createOfflineDeps(decisionId, projectId);

  try {
    // =========================================================================
    // TEST A — Production rejection
    // =========================================================================
    console.log('--- Test A: Production Rejection of Mock Mode ---');
    process.env.NODE_ENV = 'production';
    delete process.env.APP_ENV;

    const spyProdLive = new SpyLiveProvider('PROD_LIVE_ONLY');
    const prodOrchestrator = new CouncilOrchestrator(spyProdLive, deps);

    // 1. Direct orchestrator rejection under NODE_ENV=production
    let directError: unknown = null;
    try {
      await prodOrchestrator.deliberate({
        projectId,
        decisionId,
        userId: 'u-1',
        userRole: 'Supervisor',
        forceMock: true,
      });
    } catch (err) {
      directError = err;
    }
    assert.ok(directError instanceof MockModeForbiddenError, 'Expected MockModeForbiddenError from orchestrator');
    assert.strictEqual((directError as MockModeForbiddenError).statusCode, 403);
    assert.strictEqual(spyProdLive.callCount + spyProdLive.streamCallCount, 0, 'No provider execution on rejection');
    pass('A1. Orchestrator rejects forceMock=true in production before any execution');

    // 2. Controller JSON request rejection (?mock=true)
    const { req: reqJson, res: resJson, getStatus: getStJson, getJson: getBodyJson } = createMockReqRes({ mock: 'true' });
    let capturedControllerErr: unknown = null;
    await aiCouncilController.deliberate(reqJson, resJson, (err?: unknown) => {
      capturedControllerErr = err;
    });
    assert.ok(capturedControllerErr instanceof MockModeForbiddenError, 'Controller must pass MockModeForbiddenError to next()');
    errorHandler(capturedControllerErr, reqJson, resJson, () => undefined);
    assert.strictEqual(getStJson(), 403);
    assert.strictEqual((getBodyJson() as any)?.code, 'MOCK_MODE_FORBIDDEN_IN_PRODUCTION');
    pass('A2. Controller rejects ?mock=true in production with HTTP 403 safe JSON envelope');

    // 3. Controller SSE request rejection (?mock=true&stream=true) before opening stream
    const { req: reqSse, res: resSse, getHeaders, getSseChunks } = createMockReqRes(
      { mock: 'true', stream: 'true' },
      { accept: 'text/event-stream' }
    );
    let capturedSseErr: unknown = null;
    await aiCouncilController.deliberate(reqSse, resSse, (err?: unknown) => {
      capturedSseErr = err;
    });
    assert.ok(capturedSseErr instanceof MockModeForbiddenError, 'SSE request with ?mock=true must be rejected in production');
    assert.strictEqual(getHeaders()['content-type'], undefined, 'SSE stream headers must not open on rejected mock request');
    assert.strictEqual(getSseChunks().length, 0, 'Zero SSE chunks written on rejected mock request');
    pass('A3. Controller rejects ?mock=true SSE requests in production before opening event stream');

    // 4. Case/numeric/array query parameter variants (?mock=TRUE, ?mock=1, ?mock=true&mock=false)
    for (const badMockQuery of ['TRUE', '1', ['true', 'false']]) {
      const { req: qReq, res: qRes } = createMockReqRes({ mock: badMockQuery });
      let qErr: unknown = null;
      await aiCouncilController.deliberate(qReq, qRes, (err?: unknown) => {
        qErr = err;
      });
      assert.ok(qErr instanceof MockModeForbiddenError, `Expected rejection for query mock=${JSON.stringify(badMockQuery)}`);
    }
    pass('A4. Production guard blocks case/numeric/array query variants of mock override');

    // =========================================================================
    // TEST B — Singleton isolation
    // =========================================================================
    console.log('\n--- Test B: Shared Singleton Immutability ---');
    process.env.NODE_ENV = 'test';

    const origSingletonProvider = councilOrchestrator.getProvider();
    const origSingletonAgents = councilOrchestrator.getAgents();

    // Patch Prisma/RAG briefly on the global singletons to run permitted mock request cleanly offline
    const origFindFirst = prisma.decision.findFirst;
    const origRelFindMany = prisma.decisionRelationship.findMany;
    const origRagIndex = ragPipelineService.indexDecision;
    const origRagRetrieve = ragPipelineService.retrieveRagContext;

    (prisma.decision as any).findFirst = deps.decisionFindFirst;
    (prisma.decisionRelationship as any).findMany = deps.relationshipFindMany;
    (ragPipelineService as any).indexDecision = async () => undefined;
    (ragPipelineService as any).retrieveRagContext = async () => ({ precedents: [], evidenceSnippets: [] });

    try {
      const singletonMockReport = await councilOrchestrator.deliberate({
        projectId,
        decisionId,
        userId: 'u-singleton',
        userRole: 'Supervisor',
        forceMock: true,
      });

      assert.strictEqual(singletonMockReport.agentStatuses.chronos, 'COMPLETED');
      assert.strictEqual(councilOrchestrator.getProvider(), origSingletonProvider, 'Shared singleton provider reference mutated!');
      const afterSingletonAgents = councilOrchestrator.getAgents();
      assert.strictEqual(afterSingletonAgents.chronos, origSingletonAgents.chronos, 'Shared chronos reference mutated!');
      assert.strictEqual(afterSingletonAgents.veritas, origSingletonAgents.veritas, 'Shared veritas reference mutated!');
      assert.strictEqual(afterSingletonAgents.sentron, origSingletonAgents.sentron, 'Shared sentron reference mutated!');
      assert.strictEqual(afterSingletonAgents.athena, origSingletonAgents.athena, 'Shared athena reference mutated!');
      pass('B1. Global councilOrchestrator provider & all 4 agent references unchanged after mock deliberation');
    } finally {
      (prisma.decision as any).findFirst = origFindFirst;
      (prisma.decisionRelationship as any).findMany = origRelFindMany;
      (ragPipelineService as any).indexDecision = origRagIndex;
      (ragPipelineService as any).retrieveRagContext = origRagRetrieve;
    }

    // =========================================================================
    // TEST C — Concurrent isolation
    // =========================================================================
    console.log('\n--- Test C: Concurrent Live + Mock Request Isolation ---');
    const concurrentLiveProvider = new SpyLiveProvider('CONCURRENT_LIVE_ONLY', 20);
    const concurrentOrch = new CouncilOrchestrator(concurrentLiveProvider, deps);
    const origConcurrentAgents = concurrentOrch.getAgents();

    const liveEvents: string[] = [];
    const mockEvents: string[] = [];

    const [liveConcurrentReport, mockConcurrentReport] = await Promise.all([
      concurrentOrch.deliberate({
        projectId,
        decisionId,
        userId: 'u-live',
        userRole: 'Supervisor',
        forceMock: false,
        onEvent: (ev) => liveEvents.push(ev.type),
      }),
      concurrentOrch.deliberate({
        projectId,
        decisionId,
        userId: 'u-mock',
        userRole: 'Supervisor',
        forceMock: true,
        onEvent: (ev) => mockEvents.push(ev.type),
      }),
    ]);

    assert.strictEqual(concurrentLiveProvider.streamCallCount, 4, 'Only the 4 live agents should call live provider');
    assert.ok(
      liveConcurrentReport.agentFindings.chronos?.keyInsight.includes('CONCURRENT_LIVE_ONLY'),
      'Live request must use live provider'
    );
    assert.ok(
      !mockConcurrentReport.agentFindings.chronos?.keyInsight.includes('CONCURRENT_LIVE_ONLY'),
      'Mock request must use MockGeminiProvider, not live provider'
    );
    assert.strictEqual(concurrentOrch.getProvider(), concurrentLiveProvider);
    assert.strictEqual(concurrentOrch.getAgents().athena, origConcurrentAgents.athena);
    pass('C1. Concurrent live and mock runs use separate instances with zero cross-contamination');

    // =========================================================================
    // TEST D — Subsequent live request after mock request
    // =========================================================================
    console.log('\n--- Test D: Sequential Live Execution After Mock Execution ---');
    const seqLiveProvider = new SpyLiveProvider('SEQUENTIAL_REAL_GEMINI');
    const seqOrch = new CouncilOrchestrator(seqLiveProvider, deps);

    const seqMock = await seqOrch.deliberate({
      projectId,
      decisionId,
      userId: 'u-seq-mock',
      userRole: 'Supervisor',
      forceMock: true,
    });
    assert.strictEqual(seqLiveProvider.callCount, 0, 'Mock request must not touch real provider');
    assert.ok(!seqMock.agentFindings.chronos?.keyInsight.includes('SEQUENTIAL_REAL_GEMINI'));

    const seqLive = await seqOrch.deliberate({
      projectId,
      decisionId,
      userId: 'u-seq-live',
      userRole: 'Supervisor',
      forceMock: false,
    });
    assert.strictEqual(seqLiveProvider.callCount, 4, 'Subsequent live request must invoke all 4 agents on real provider');
    assert.ok(seqLive.agentFindings.chronos?.keyInsight.includes('SEQUENTIAL_REAL_GEMINI'));
    assert.ok(seqLive.agentFindings.athena?.executiveRecommendation.includes('SEQUENTIAL_REAL_GEMINI'));
    pass('D1. Subsequent live request executes cleanly against real Gemini provider');

    // =========================================================================
    // TEST E — Existing deterministic mock, SSE events & abort safety
    // =========================================================================
    console.log('\n--- Test E: Existing Mock Determinism, SSE Events & Abort Compatibility ---');
    (prisma.decision as any).findFirst = deps.decisionFindFirst;
    (prisma.decisionRelationship as any).findMany = deps.relationshipFindMany;
    (ragPipelineService as any).indexDecision = async () => undefined;
    (ragPipelineService as any).retrieveRagContext = async () => ({ precedents: [], evidenceSnippets: [] });

    try {
      const sseReqRes = createMockReqRes({ mock: 'true', stream: 'true' }, { accept: 'text/event-stream' });
      let sseErr: unknown = null;
      await aiCouncilController.deliberate(sseReqRes.req, sseReqRes.res, (e?: unknown) => {
        sseErr = e;
      });
      assert.strictEqual(sseErr, null);
      assert.strictEqual(sseReqRes.getHeaders()['content-type'], 'text/event-stream');
      const rawSse = sseReqRes.getSseChunks().join('');
      for (const expectedEvent of [
        'event: agent_start',
        'event: agent_complete',
        'event: synthesis_complete',
        'event: council_complete',
      ]) {
        assert.ok(rawSse.includes(expectedEvent), `Missing SSE event '${expectedEvent}'`);
      }
      pass('E1. Permitted mock SSE execution emits full event lifecycle cleanly');

      // Mid-stream abort does not crash or contaminate shared orchestrator state
      const abortReqRes = createMockReqRes({ mock: 'true', stream: 'true' }, { accept: 'text/event-stream' });
      const abortPromise = aiCouncilController.deliberate(abortReqRes.req, abortReqRes.res, () => undefined);
      abortReqRes.req.emit('close');
      await abortPromise;

      assert.strictEqual(councilOrchestrator.getProvider(), origSingletonProvider);
      pass('E2. Client abort during mock SSE stream preserves shared singleton integrity');
    } finally {
      (prisma.decision as any).findFirst = origFindFirst;
      (prisma.decisionRelationship as any).findMany = origRelFindMany;
      (ragPipelineService as any).indexDecision = origRagIndex;
      (ragPipelineService as any).retrieveRagContext = origRagRetrieve;
    }
  } finally {
    process.env.NODE_ENV = originalNodeEnv;
    if (originalAppEnv !== undefined) {
      process.env.APP_ENV = originalAppEnv;
    } else {
      delete process.env.APP_ENV;
    }
  }

  console.log(`\n====================================================================`);
  console.log(`   AI COUNCIL MOCK ISOLATION SUITE COMPLETE: ${passedTests}/${totalTests} PASSED`);
  console.log(`====================================================================\n`);
  return passedTests === totalTests;
}

if (require.main === module) {
  runMockIsolationSuite()
    .then((ok) => process.exit(ok ? 0 : 1))
    .catch((err) => {
      console.error('❌ Fatal error in AI Council mock isolation suite:', err);
      process.exit(1);
    });
}
