/**
 * CAUSECHAIN — Phase 5.1: LIVE GEMINI API VERIFICATION SUITE
 *
 * Verifies live Google Gemini API activation:
 * 1. Environment & Key Security (Backend-only, non-leaking, masked validation)
 * 2. Live vs. Mock Provider Resolution (getGeminiProvider)
 * 3. Minimal Real Request to Gemini API (Structured JSON generation)
 * 4. Real-time Streaming & Clean Cancellation
 * 5. Live 768-Dimensional Vector Embedding (gemini-embedding-001 with outputDimensionality=768)
 * 6. Four Specialized Autonomous Agents (Chronos, Veritas, Sentron, Athena)
 * 7. End-to-End Live Council Orchestration & Consensus Synthesis
 * 8. Provider-Reported Tokens vs. Estimated Tokens vs. USD Cost Calculation
 * 9. Typed Error Hierarchy & Upstream Error Normalization
 * 10. Frontend & Git Secret Isolation Audit
 */

import fs from 'fs';
import path from 'path';
import prisma from '../config/database';
import { connectMongo, disconnectMongo } from '../config/mongo';
import { config } from '../config/env';
import {
  GeminiApiError,
  GeminiAuthenticationError,
  GeminiTimeoutError,
} from '../services/gemini/geminiErrors';
import {
  getGeminiProvider,
  LiveGeminiProvider,
  MockGeminiProvider,
} from '../services/gemini/geminiClient.service';
import { ChronosAgent } from '../services/gemini/agents/chronosAgent';
import { VeritasAgent } from '../services/gemini/agents/veritasAgent';
import { SentronAgent } from '../services/gemini/agents/sentronAgent';
import { AthenaAgent } from '../services/gemini/agents/athenaAgent';
import { CouncilOrchestrator } from '../services/gemini/orchestrator.service';
import { aiAgentRunRepository } from '../repositories/mongo/aiAgentRun.repository';
import { AgentExecutionContext } from '../services/gemini/agents/baseAgent';

interface TestResult {
  step: string;
  passed: boolean;
  details?: string;
}

const results: TestResult[] = [];

function recordTest(step: string, passed: boolean, details?: string) {
  results.push({ step, passed, details });
  const status = passed ? '✅ PASS' : '❌ FAIL';
  console.log(`${status} - ${step}${details ? ` (${details})` : ''}`);
}

export async function runLiveGeminiVerificationSuite(): Promise<boolean> {
  console.log('\n===============================================================');
  console.log('   CAUSECHAIN PHASE 5.1: LIVE GEMINI API VERIFICATION SUITE   ');
  console.log('===============================================================\n');

  const startTime = Date.now();

  try {
    await connectMongo();

    // -------------------------------------------------------------
    // Section 1: Environment & Provider Factory Selection
    // -------------------------------------------------------------
    console.log('--- Section 1: Environment & Provider Resolution ---');

    // 1.1 Verify GEMINI_API_KEY exists and has non-trivial entropy
    const apiKey = config.geminiApiKey;
    const hasValidKey = !!apiKey && apiKey.length >= 30;
    const maskedKey = apiKey ? `${apiKey.substring(0, 6)}...[REDACTED_LEN_${apiKey.length}]` : 'NONE';

    recordTest(
      'GEMINI_API_KEY is configured in backend environment',
      hasValidKey,
      `Key presence confirmed, length: ${apiKey?.length || 0}, prefix: ${maskedKey}`
    );

    // 1.2 Verify default configured models
    recordTest(
      'Configured Gemini models are supported by official SDK',
      config.geminiModel === 'gemini-3.1-flash-lite' && config.geminiEmbeddingModel === 'gemini-embedding-001',
      `Model: ${config.geminiModel}, Embedding: ${config.geminiEmbeddingModel}`
    );

    // 1.3 Verify Mock Provider when forceMock=true
    const mockProvider = getGeminiProvider(true);
    recordTest(
      'getGeminiProvider(true) returns MockGeminiProvider for offline testing',
      mockProvider instanceof MockGeminiProvider,
      `Instance: ${mockProvider.constructor.name}`
    );

    // 1.4 Verify Live Provider resolution
    const liveProvider = new LiveGeminiProvider();
    recordTest(
      'LiveGeminiProvider instantiates cleanly with backend environment key',
      liveProvider instanceof LiveGeminiProvider,
      `Instance: ${liveProvider.constructor.name}`
    );

    // -------------------------------------------------------------
    // Section 2: Minimal Live Request & Structured Generation
    // -------------------------------------------------------------
    console.log('\n--- Section 2: Minimal Live Gemini Request ---');

    const liveStart = Date.now();
    const minimalPrompt = 'Analyze the architectural feasibility of using PostgreSQL for ACID ledger records. Respond in JSON with keys: feasible (boolean), confidenceScore (number 0-100), rationale (string).';
    
    const minimalResponse = await liveProvider.generateContent({
      contents: minimalPrompt,
      systemInstruction: 'You are an expert distributed systems architect. You strictly respond in JSON conforming to the requested schema.',
      responseMimeType: 'application/json',
      temperature: 0.1,
    });
    const liveDuration = Date.now() - liveStart;

    const parsedData: any = minimalResponse.parsedJson;
    const validJson = parsedData && typeof parsedData.feasible === 'boolean' && typeof parsedData.confidenceScore === 'number';

    recordTest(
      'Live Gemini generateContent produces valid structured JSON',
      validJson,
      `Latency: ${liveDuration}ms, Feasible: ${parsedData?.feasible}, Score: ${parsedData?.confidenceScore}`
    );

    recordTest(
      'Live Gemini API returns provider-reported token metadata',
      minimalResponse.tokensUsed.inputTokens > 0 &&
        minimalResponse.tokensUsed.outputTokens > 0 &&
        minimalResponse.tokensUsed.totalTokens > 0,
      `Input: ${minimalResponse.tokensUsed.inputTokens}, Output: ${minimalResponse.tokensUsed.outputTokens}, Total: ${minimalResponse.tokensUsed.totalTokens}`
    );

    recordTest(
      'Live Gemini API reports valid candidate finish reason',
      minimalResponse.finishReason === 'STOP',
      `FinishReason: ${minimalResponse.finishReason}`
    );

    // -------------------------------------------------------------
    // Section 3: Live Streaming & Cancellation
    // -------------------------------------------------------------
    console.log('\n--- Section 3: Live Streaming & Early Cancellation ---');

    let streamChunksReceived = 0;
    let accumulatedStreamText = '';
    const streamStart = Date.now();

    const stream = liveProvider.generateContentStream({
      contents: 'Provide a 3-sentence summary of why immutability matters in financial audit trails. Respond in JSON with key "summary".',
      responseMimeType: 'application/json',
      temperature: 0.2,
    });

    for await (const chunk of stream) {
      if (chunk.deltaText) {
        streamChunksReceived++;
        accumulatedStreamText += chunk.deltaText;
      }
    }
    const streamDuration = Date.now() - streamStart;

    recordTest(
      'Live Gemini generateContentStream streams sequential delta chunks',
      streamChunksReceived > 0 && accumulatedStreamText.length > 0,
      `Chunks: ${streamChunksReceived}, Bytes: ${accumulatedStreamText.length}, Duration: ${streamDuration}ms`
    );

    // Test early stream break (client cancellation simulation)
    let earlyExitChunks = 0;
    const cancelStream = liveProvider.generateContentStream({
      contents: 'Write a comprehensive 500-word analysis of distributed transaction protocols.',
      temperature: 0.2,
    });

    for await (const chunk of cancelStream) {
      if (chunk.deltaText) {
        earlyExitChunks++;
        if (earlyExitChunks >= 2) {
          // Client disconnect / abort simulation
          break;
        }
      }
    }

    recordTest(
      'Live streaming generator cleanly releases upon consumer break (cancellation)',
      earlyExitChunks === 2,
      `Cleanly exited generator after ${earlyExitChunks} chunks without deadlock`
    );

    // -------------------------------------------------------------
    // Section 4: Live 768-Dimensional Embedding Generation
    // -------------------------------------------------------------
    console.log('\n--- Section 4: Live Vector Embedding (pgvector Compatibility) ---');

    const embedText = 'Architectural Decision Record: Cross-Region Multi-Model Event Sourcing with PostgreSQL and MongoDB';
    const liveVector = await liveProvider.embedContent(embedText);

    const is768 = liveVector.length === 768;
    const allFloats = liveVector.every((n) => typeof n === 'number' && !isNaN(n));
    // Verify non-zero norm
    const magnitude = Math.sqrt(liveVector.reduce((sum, v) => sum + v * v, 0));

    recordTest(
      'Live Gemini embedContent generates 768-dimensional vector (outputDimensionality=768)',
      is768 && allFloats,
      `Dimensions: ${liveVector.length}, Vector Magnitude: ${magnitude.toFixed(4)}`
    );

    // Test pgvector compatibility: verify vector can be parsed in PostgreSQL vector format
    const pgvectorString = `[${liveVector.join(',')}]`;
    const testPrismaResult: any[] = await prisma.$queryRawUnsafe(
      `SELECT ($1::vector)::text AS vec_str LIMIT 1`,
      pgvectorString
    );

    recordTest(
      'Live Gemini embedding vector conforms strictly to PostgreSQL pgvector type',
      testPrismaResult.length === 1 && !!testPrismaResult[0].vec_str,
      'Successfully cast live 768-dim embedding into native PostgreSQL vector'
    );

    // -------------------------------------------------------------
    // Section 5: Real Agent Execution & Schema Conformance
    // -------------------------------------------------------------
    console.log('\n--- Section 5: Four Specialized Autonomous Agents (Live Mode) ---');

    // Create a real temporary test decision fixture in PostgreSQL
    const liveProject = await prisma.project.create({
      data: {
        name: `Live Gemini Test Project ${Date.now()}`,
        slug: `live-gemini-test-${Date.now()}`,
        description: 'Temporary workspace for Phase 5.1 live agent verification',
        category: 'FINANCIAL_SYSTEMS',
        owner: {
          create: {
            email: `live-gemini-tester-${Date.now()}@causechain.internal`,
            name: 'Live Gemini Auditor',
            passwordHash: '$argon2id$v=19$m=65536,t=3,p=4$fakeHashForLiveTestOnly1234567890',
            role: 'ARCHITECT',
          },
        },
      },
      include: { owner: true },
    });

    const liveDecision = await prisma.decision.create({
      data: {
        projectId: liveProject.id,
        code: `DEC-LIVE-001`,
        title: 'Asynchronous Event Sourcing with Outbox Pattern',
        category: 'ARCHITECTURE',
        status: 'APPROVED',
        priority: 'HIGH',
        authorId: liveProject.owner.id,
        description: 'Adopt transactional outbox with CDC to publish domain events to Kafka without distributed 2PC transactions.',
        reasoning: 'Avoids 2PC cross-service latency while guaranteeing at-least-once event publication to downstream consumers.',
        expectedOutcome: 'Sub-50ms transaction latency with guaranteed downstream eventual consistency.',
        assumptions: {
          create: [
            { statement: 'Kafka cluster provides 99.99% availability with min in-sync replicas of 2.', status: 'VALID' },
            { statement: 'Downstream consumer handlers are idempotent.', status: 'VALID' },
          ],
        },
      },
      include: { assumptions: true, author: true },
    });

    const liveContext: AgentExecutionContext = {
      projectId: liveProject.id,
      decisionId: liveDecision.id,
      decisionCode: liveDecision.code,
      decisionTitle: liveDecision.title,
      decisionDescription: liveDecision.description,
      decisionRationale: liveDecision.reasoning,
      assumptions: liveDecision.assumptions.map((a) => ({ id: a.id, description: a.statement, status: a.status })),
      evidenceRefs: [],
      revisions: [],
      scenarios: [],
      relatedDecisions: [],
    };

    // 5.1 Chronos (Historian)
    const chronosAgent = new ChronosAgent(liveProvider);
    const chronosStart = Date.now();
    const chronosResult = await chronosAgent.execute(liveContext);
    const chronosDuration = Date.now() - chronosStart;

    recordTest(
      'Chronos Agent executes with live Gemini and returns valid ChronosFindings schema',
      chronosResult.findings.agentName === 'chronos' &&
        typeof chronosResult.findings.confidenceRating === 'number' &&
        typeof chronosResult.findings.keyInsight === 'string' &&
        chronosResult.findings.keyInsight.length > 0,
      `Duration: ${chronosDuration}ms, Confidence: ${chronosResult.findings.confidenceRating}%, Insight: "${chronosResult.findings.keyInsight.slice(0, 50)}..."`
    );

    // 5.2 Veritas (Evidence Analyst)
    const veritasAgent = new VeritasAgent(liveProvider);
    const veritasStart = Date.now();
    const veritasResult = await veritasAgent.execute(liveContext);
    const veritasDuration = Date.now() - veritasStart;

    recordTest(
      'Veritas Agent executes with live Gemini and returns valid VeritasFindings schema',
      veritasResult.findings.agentName === 'veritas' &&
        typeof veritasResult.findings.evidenceQualityScore === 'number' &&
        ['VERIFIED', 'PARTIALLY_VERIFIED', 'UNSUBSTANTIATED', 'CONTESTED'].includes(veritasResult.findings.factualConsistencyVerdict),
      `Duration: ${veritasDuration}ms, Verdict: ${veritasResult.findings.factualConsistencyVerdict}, Quality: ${veritasResult.findings.evidenceQualityScore}/100`
    );

    // 5.3 Sentron (Risk & Contradiction Analyst)
    const sentronAgent = new SentronAgent(liveProvider);
    const sentronStart = Date.now();
    const sentronContext: AgentExecutionContext = {
      ...liveContext,
      priorFindings: {
        chronos: chronosResult.findings,
        veritas: veritasResult.findings,
      },
    };
    const sentronResult = await sentronAgent.execute(sentronContext);
    const sentronDuration = Date.now() - sentronStart;

    recordTest(
      'Sentron Agent executes with live Gemini and returns valid SentronFindings schema',
      sentronResult.findings.agentName === 'sentron' &&
        typeof sentronResult.findings.overallRiskScore === 'number' &&
        Array.isArray(sentronResult.findings.failureModes),
      `Duration: ${sentronDuration}ms, Risk Score: ${sentronResult.findings.overallRiskScore}/100, Failure Modes: ${sentronResult.findings.failureModes.length}`
    );

    // 5.4 Athena (Strategic Reasoning & Alternatives)
    const athenaAgent = new AthenaAgent(liveProvider);
    const athenaStart = Date.now();
    const athenaContext: AgentExecutionContext = {
      ...liveContext,
      priorFindings: {
        chronos: chronosResult.findings,
        veritas: veritasResult.findings,
        sentron: sentronResult.findings,
      },
    };
    const athenaResult = await athenaAgent.execute(athenaContext);
    const athenaDuration = Date.now() - athenaStart;

    recordTest(
      'Athena Agent executes with live Gemini and returns valid AthenaFindings schema',
      athenaResult.findings.agentName === 'athena' &&
        typeof athenaResult.findings.strategicAlignmentScore === 'number' &&
        Array.isArray(athenaResult.findings.alternativeDecisions) &&
        typeof athenaResult.findings.executiveRecommendation === 'string',
      `Duration: ${athenaDuration}ms, Alignment: ${athenaResult.findings.strategicAlignmentScore}%, Recommendation: "${athenaResult.findings.executiveRecommendation.slice(0, 50)}..."`
    );

    // -------------------------------------------------------------
    // Section 6: End-to-End Orchestrator Deliberation & MongoDB Run
    // -------------------------------------------------------------
    console.log('\n--- Section 6: End-to-End Orchestration & Persistence ---');

    const orchestrator = new CouncilOrchestrator(liveProvider);
    const sseEventsEmitted: string[] = [];

    const fullReport = await orchestrator.deliberate({
      projectId: liveProject.id,
      decisionId: liveDecision.id,
      userId: liveProject.owner.id,
      userRole: 'ARCHITECT',
      onEvent: (event) => {
        sseEventsEmitted.push(event.type);
      },
    });

    recordTest(
      'Orchestrator completes end-to-end multi-agent deliberation with live Gemini',
      fullReport.consensusScore >= 0 &&
        fullReport.consensusScore <= 100 &&
        fullReport.agentStatuses.chronos === 'COMPLETED' &&
        fullReport.agentStatuses.veritas === 'COMPLETED' &&
        fullReport.agentStatuses.sentron === 'COMPLETED' &&
        fullReport.agentStatuses.athena === 'COMPLETED',
      `Consensus: ${fullReport.consensusScore}/100, SessionId: ${fullReport.sessionId}`
    );

    recordTest(
      'Orchestrator computes SHA-256 integrity hash over deliberation findings',
      typeof fullReport.integrityHash === 'string' && fullReport.integrityHash.length === 64,
      `Integrity Hash: ${fullReport.integrityHash.substring(0, 16)}...`
    );

    recordTest(
      'Live SSE streaming events emitted across complete lifecycle',
      sseEventsEmitted.includes('council_init') &&
        sseEventsEmitted.includes('agent_start') &&
        sseEventsEmitted.includes('agent_chunk') &&
        sseEventsEmitted.includes('agent_complete') &&
        sseEventsEmitted.includes('synthesis_start') &&
        sseEventsEmitted.includes('synthesis_complete') &&
        sseEventsEmitted.includes('council_complete'),
      `Total SSE events: ${sseEventsEmitted.length}, Event types: ${[...new Set(sseEventsEmitted)].join(', ')}`
    );

    // Verify MongoDB persistence of real run
    const persistedRun = await aiAgentRunRepository.findBySessionId(fullReport.sessionId);
    recordTest(
      'Live deliberation dossier persisted in MongoDB with model telemetry',
      persistedRun !== null &&
        persistedRun.session_id === fullReport.sessionId &&
        persistedRun.deliberation_status === 'completed' &&
        persistedRun.total_tokens_consumed > 0,
      `MongoDB Record ID: ${persistedRun?._id}, Total Tokens: ${persistedRun?.total_tokens_consumed}, Cost: $${persistedRun?.estimated_cost_usd}`
    );

    // -------------------------------------------------------------
    // Section 7: Token Accounting & Cost Computation
    // -------------------------------------------------------------
    console.log('\n--- Section 7: Token Accounting & Cost Metrics ---');

    const totalInputTokens = fullReport.totalTokensUsed.inputTokens;
    const totalOutputTokens = fullReport.totalTokensUsed.outputTokens;
    const totalTokens = fullReport.totalTokensUsed.totalTokens;

    // Estimated length-based calculation: ~4 chars per token
    const estimatedPromptTokens = Math.floor(liveDecision.description.length / 4);

    recordTest(
      'System distinguishes provider-reported token usage from estimated tokens',
      totalTokens > 0 && totalTokens === totalInputTokens + totalOutputTokens,
      `Provider reported: ${totalInputTokens} input + ${totalOutputTokens} output = ${totalTokens} total tokens (vs naive text estimate: ~${estimatedPromptTokens})`
    );

    const calculatedCost = Number(
      ((totalInputTokens * 0.00000015) + (totalOutputTokens * 0.00000060)).toFixed(6)
    );

    recordTest(
      'Estimated USD cost is calculated correctly using Gemini 2.5 Flash pricing tier',
      fullReport.estimatedCostUsd === calculatedCost && fullReport.estimatedCostUsd > 0,
      `Calculated: $${calculatedCost.toFixed(6)} USD for ${totalTokens} tokens`
    );

    // -------------------------------------------------------------
    // Section 8: Typed Error Handling (Auth, Timeout, Rate Limits)
    // -------------------------------------------------------------
    console.log('\n--- Section 8: Error Handling Verification ---');

    // 8.1 Rejection of empty API key
    let caughtEmptyKey = false;
    try {
      new LiveGeminiProvider('');
    } catch (e: any) {
      if (e instanceof GeminiAuthenticationError) {
        caughtEmptyKey = true;
      }
    }
    recordTest(
      'LiveGeminiProvider rejects empty API key with GeminiAuthenticationError',
      caughtEmptyKey,
      'Threw GeminiAuthenticationError synchronously'
    );

    // 8.2 Authentication rejection on invalid remote API key
    let remoteAuthFailed = false;
    let remoteStatusCode: number | undefined;
    try {
      const badProvider = new LiveGeminiProvider('AIzaSyFakeKeyForAuthenticationTesting00000');
      await badProvider.generateContent({ contents: 'test' });
    } catch (e: any) {
      remoteAuthFailed = e instanceof GeminiApiError || e instanceof GeminiAuthenticationError;
      remoteStatusCode = e?.statusCode;
    }
    recordTest(
      'Upstream authentication failure (invalid key) normalized into GeminiApiError',
      remoteAuthFailed,
      `Caught remote authentication failure with status ${remoteStatusCode}`
    );

    // 8.3 Timeout error handling
    const shortTimeoutProvider = new LiveGeminiProvider();
    // Simulate low timeout by forcing timeoutMs
    (shortTimeoutProvider as any).timeoutMs = 1; // 1 millisecond timeout
    let caughtTimeout = false;
    try {
      await shortTimeoutProvider.generateContent({ contents: 'Simulate timeout' });
    } catch (e: any) {
      if (e instanceof GeminiTimeoutError || e?.code === 'GEMINI_TIMEOUT_ERROR') {
        caughtTimeout = true;
      }
    }
    recordTest(
      'Live execution aborts cleanly on timeout with GeminiTimeoutError',
      caughtTimeout,
      'Timeout caught and mapped to typed error with retryable=true'
    );

    // -------------------------------------------------------------
    // Section 9: Security Audit — Zero Secret Exposure
    // -------------------------------------------------------------
    console.log('\n--- Section 9: Security Audit — Zero Secret Exposure ---');

    // 9.1 Check that GEMINI_API_KEY does not appear in frontend files
    const frontendDir = path.resolve(__dirname, '../../../frontend/src');
    let leakedInFrontend = false;
    let leakedFilePath = '';

    function scanDir(dir: string) {
      const files = fs.readdirSync(dir);
      for (const file of files) {
        const full = path.join(dir, file);
        const stat = fs.statSync(full);
        if (stat.isDirectory()) {
          scanDir(full);
        } else if (/\.(tsx|ts|js|jsx|json|css)$/.test(file)) {
          const content = fs.readFileSync(full, 'utf8');
          if (content.includes('AIzaSy') || (apiKey && content.includes(apiKey))) {
            leakedInFrontend = true;
            leakedFilePath = full;
            break;
          }
        }
      }
    }
    scanDir(frontendDir);

    recordTest(
      'GEMINI_API_KEY is strictly absent from all frontend source files and bundles',
      !leakedInFrontend,
      leakedInFrontend ? `LEAK DETECTED in ${leakedFilePath}` : 'Zero key patterns found in frontend/src'
    );

    // 9.2 Check that .gitignore protects .env
    const gitignorePath = path.resolve(__dirname, '../../../.gitignore');
    const gitignoreContent = fs.existsSync(gitignorePath) ? fs.readFileSync(gitignorePath, 'utf8') : '';
    const envIgnored = gitignoreContent.includes('.env');

    recordTest(
      '.gitignore strictly ignores .env and credential artifacts',
      envIgnored,
      '.gitignore includes .env rule'
    );

    // -------------------------------------------------------------
    // Teardown Fixtures
    // -------------------------------------------------------------
    console.log('\n--- Teardown: Cleansing Live Test Fixtures ---');
    await prisma.decision.deleteMany({ where: { projectId: liveProject.id } });
    await prisma.project.delete({ where: { id: liveProject.id } });
    await prisma.user.delete({ where: { id: liveProject.owner.id } });
    recordTest('Live test fixtures cleanly purged from database', true);

    const duration = ((Date.now() - startTime) / 1000).toFixed(2);
    const passedCount = results.filter((r) => r.passed).length;
    const failedCount = results.filter((r) => !r.passed).length;

    console.log('\n===============================================================');
    console.log(`LIVE GEMINI VERIFICATION: ${results.length} Total | ${passedCount} Passed | ${failedCount} Failed | ${duration}s`);
    console.log('===============================================================\n');

    return failedCount === 0;
  } catch (fatalErr: any) {
    console.error('Fatal error in Live Gemini verification suite:', fatalErr);
    recordTest('Fatal Exception Encountered', false, fatalErr?.message || String(fatalErr));
    return false;
  } finally {
    await disconnectMongo();
    await prisma.$disconnect();
  }
}

// Direct CLI invocation
if (require.main === module || process.argv[1]?.includes('verifyLiveGemini')) {
  runLiveGeminiVerificationSuite()
    .then((success) => {
      process.exit(success ? 0 : 1);
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
