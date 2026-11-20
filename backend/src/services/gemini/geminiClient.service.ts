import { GoogleGenAI } from '@google/genai';
import crypto from 'crypto';
import { config } from '../../config/env';
import {
  GeminiApiError,
  GeminiAuthenticationError,
  GeminiRateLimitError,
  GeminiTimeoutError,
} from './geminiErrors';
import {
  GeminiContentParams,
  GeminiContentResult,
  GeminiStreamChunk,
  IGeminiProvider,
  TokenUsage,
} from './geminiTypes';
import PromptSanitizer from './promptSanitizer';

// =========================================================================
// LIVE GEMINI PROVIDER (OFFICIAL @google/genai SDK)
// =========================================================================

export class LiveGeminiProvider implements IGeminiProvider {
  private ai: GoogleGenAI;
  private defaultModel: string;
  private defaultEmbeddingModel: string;
  private timeoutMs: number;
  private maxRetries: number;

  constructor(apiKey?: string) {
    const key = apiKey !== undefined ? apiKey.trim() : config.geminiApiKey;
    if (!key) {
      throw new GeminiAuthenticationError('GEMINI_API_KEY is not configured.');
    }
    this.ai = new GoogleGenAI({ apiKey: key });
    this.defaultModel = config.geminiModel || 'gemini-3.1-flash-lite';
    this.defaultEmbeddingModel = config.geminiEmbeddingModel || 'gemini-embedding-001';
    this.timeoutMs = config.geminiTimeoutMs || 30000;
    this.maxRetries = config.geminiMaxRetries || 3;
  }

  private async executeWithRetry<T>(operation: () => Promise<T>): Promise<T> {
    let lastError: unknown;
    for (let attempt = 1; attempt <= this.maxRetries; attempt++) {
      try {
        const timeoutPromise = new Promise<never>((_, reject) =>
          setTimeout(() => reject(new GeminiTimeoutError(this.timeoutMs)), this.timeoutMs)
        );
        return await Promise.race([operation(), timeoutPromise]);
      } catch (err: any) {
        lastError = err;
        const status = err?.status || err?.statusCode || err?.code;
        const isRateLimit = status === 429 || err?.message?.includes('RESOURCE_EXHAUSTED');
        const isTimeout = err instanceof GeminiTimeoutError || err?.code === 'GEMINI_TIMEOUT_ERROR' || err?.code === 'ETIMEDOUT';
        const isTransient = isRateLimit || isTimeout || status >= 500;

        if (attempt === this.maxRetries || !isTransient) {
          if (isRateLimit) {
            throw new GeminiRateLimitError(err.message);
          }
          if (isTimeout) {
            throw err instanceof GeminiTimeoutError ? err : new GeminiTimeoutError(this.timeoutMs, err.message);
          }
          throw new GeminiApiError(err.message, status, err);
        }

        const baseDelay = isRateLimit ? 2000 : 500;
        const delay = baseDelay * Math.pow(2, attempt - 1) + Math.random() * 200;
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
    throw lastError;
  }

  async generateContent(params: GeminiContentParams): Promise<GeminiContentResult> {
    return this.executeWithRetry(async () => {
      const model = params.model || this.defaultModel;
      const genConfig: any = {};
      if (params.systemInstruction) {
        genConfig.systemInstruction = params.systemInstruction;
      }
      if (params.temperature !== undefined) {
        genConfig.temperature = params.temperature;
      }
      if (params.maxOutputTokens !== undefined) {
        genConfig.maxOutputTokens = params.maxOutputTokens;
      }
      if (params.responseMimeType) {
        genConfig.responseMimeType = params.responseMimeType;
      }
      if (params.responseSchema) {
        genConfig.responseSchema = params.responseSchema;
      }
      if (params.tools) {
        genConfig.tools = params.tools;
      }

      const response: any = await this.ai.models.generateContent({
        model,
        contents: params.contents,
        config: Object.keys(genConfig).length > 0 ? genConfig : undefined,
      });

      const text = response.text || '';
      const usageMetadata = response.usageMetadata || {};
      const tokensUsed: TokenUsage = {
        inputTokens: usageMetadata.promptTokenCount || 0,
        outputTokens: usageMetadata.candidatesTokenCount || 0,
        totalTokens: usageMetadata.totalTokenCount || 0,
      };

      let parsedJson: unknown;
      if (params.responseMimeType === 'application/json' || params.responseSchema) {
        try {
          parsedJson = PromptSanitizer.parseJsonSafe(text);
        } catch {
          parsedJson = undefined;
        }
      }

      const functionCalls = response.functionCalls || [];

      return {
        text,
        parsedJson,
        tokensUsed,
        finishReason: response.candidates?.[0]?.finishReason,
        functionCalls: functionCalls.length > 0 ? functionCalls : undefined,
      };
    });
  }

  async *generateContentStream(params: GeminiContentParams): AsyncIterable<GeminiStreamChunk> {
    const model = params.model || this.defaultModel;
    const genConfig: any = {};
    if (params.systemInstruction) {
      genConfig.systemInstruction = params.systemInstruction;
    }
    if (params.temperature !== undefined) {
      genConfig.temperature = params.temperature;
    }
    if (params.responseMimeType) {
      genConfig.responseMimeType = params.responseMimeType;
    }
    if (params.responseSchema) {
      genConfig.responseSchema = params.responseSchema;
    }

    const streamResponse: any = await this.ai.models.generateContentStream({
      model,
      contents: params.contents,
      config: Object.keys(genConfig).length > 0 ? genConfig : undefined,
    });

    for await (const chunk of streamResponse) {
      const delta = chunk.text || '';
      const usageMetadata = chunk.usageMetadata;
      yield {
        deltaText: delta,
        isFinal: false,
        tokensUsed: usageMetadata
          ? {
              inputTokens: usageMetadata.promptTokenCount || 0,
              outputTokens: usageMetadata.candidatesTokenCount || 0,
              totalTokens: usageMetadata.totalTokenCount || 0,
            }
          : undefined,
      };
    }

    yield {
      deltaText: '',
      isFinal: true,
    };
  }

  async embedContent(text: string): Promise<number[]> {
    return this.executeWithRetry(async () => {
      const response: any = await this.ai.models.embedContent({
        model: this.defaultEmbeddingModel,
        contents: text,
        config: { outputDimensionality: 768 },
      });
      return response.embeddings?.[0]?.values || response.embedding?.values || [];
    });
  }

  async countTokens(text: string): Promise<number> {
    const response: any = await this.ai.models.countTokens({
      model: this.defaultModel,
      contents: text,
    });
    return response.totalTokens || 0;
  }
}

// =========================================================================
// MOCK GEMINI PROVIDER (FOR 100% DETERMINISTIC OFFLINE TESTING)
// =========================================================================

export class MockGeminiProvider implements IGeminiProvider {
  private failedAgents: Set<string> = new Set();
  private simulateTimeout = false;
  private simulateRateLimit = false;
  private simulateToolCall = false;
  private simulatedToolName = 'RetrieveEvidence';
  private simulatedToolArgs: Record<string, any> = { decisionId: 'current' };

  setAgentFailure(agentName: string, fail = true): void {
    if (fail) {
      this.failedAgents.add(agentName.toLowerCase());
    } else {
      this.failedAgents.delete(agentName.toLowerCase());
    }
  }

  setSimulateTimeout(enable: boolean): void {
    this.simulateTimeout = enable;
  }

  setSimulateRateLimit(enable: boolean): void {
    this.simulateRateLimit = enable;
  }

  setSimulateToolCall(
    enable: boolean,
    toolName = 'RetrieveEvidence',
    args: Record<string, any> = { decisionId: 'current' }
  ): void {
    this.simulateToolCall = enable;
    this.simulatedToolName = toolName;
    this.simulatedToolArgs = args;
  }

  clearFaults(): void {
    this.failedAgents.clear();
    this.simulateTimeout = false;
    this.simulateRateLimit = false;
    this.simulateToolCall = false;
  }

  async generateContent(params: GeminiContentParams): Promise<GeminiContentResult> {
    if (this.simulateTimeout) {
      throw new GeminiTimeoutError(1000, 'Mock timeout simulation');
    }
    if (this.simulateRateLimit) {
      throw new GeminiRateLimitError('Mock rate limit simulation');
    }

    const rawContentsStr =
      typeof params.contents === 'string'
        ? params.contents
        : JSON.stringify(params.contents);
    const hasFunctionResponse = rawContentsStr.includes('functionResponse');

    // Simulate model requesting a tool execution
    if (this.simulateToolCall && params.tools && !hasFunctionResponse) {
      return {
        text: '',
        functionCalls: [
          {
            name: this.simulatedToolName,
            args: this.simulatedToolArgs,
            id: 'mock-call-1',
          },
        ],
        tokensUsed: { inputTokens: 40, outputTokens: 20, totalTokens: 60 },
        finishReason: 'TOOL_CALL',
      };
    }

    const sys = (params.systemInstruction || '').toLowerCase();
    const contents = rawContentsStr.toLowerCase();

    // Check if an agent should fail
    for (const failed of this.failedAgents) {
      if (
        sys.includes(`you are ${failed}`) ||
        contents.includes(`agentname to "${failed}"`) ||
        contents.includes(`role: ${failed}`)
      ) {
        throw new GeminiApiError(`Simulated failure for agent: ${failed}`, 500);
      }
    }

    const resultData = this.buildMockPayload(sys, contents);
    const text = JSON.stringify(resultData);

    return {
      text,
      parsedJson: resultData,
      tokensUsed: {
        inputTokens: Math.floor(params.contents.length / 4) + 50,
        outputTokens: Math.floor(text.length / 4) + 20,
        totalTokens: Math.floor((params.contents.length + text.length) / 4) + 70,
      },
      finishReason: 'STOP',
    };
  }

  async *generateContentStream(params: GeminiContentParams): AsyncIterable<GeminiStreamChunk> {
    const result = await this.generateContent(params);
    const text = result.text;
    const chunkSize = Math.max(10, Math.floor(text.length / 5));

    for (let i = 0; i < text.length; i += chunkSize) {
      yield {
        deltaText: text.substring(i, Math.min(i + chunkSize, text.length)),
        isFinal: false,
      };
    }

    yield {
      deltaText: '',
      isFinal: true,
      finishReason: 'STOP',
      tokensUsed: result.tokensUsed,
    };
  }

  async embedContent(text: string): Promise<number[]> {
    // Generate deterministic 768-dimensional normalized unit vector
    const hash = crypto.createHash('sha256').update(text).digest();
    const vec: number[] = new Array(768);
    let sumSq = 0;

    for (let i = 0; i < 768; i++) {
      const byte = hash[i % hash.length];
      const val = (byte / 128.0) - 1.0 + Math.sin(i * 0.1);
      vec[i] = val;
      sumSq += val * val;
    }

    const norm = Math.sqrt(sumSq) || 1;
    for (let i = 0; i < 768; i++) {
      vec[i] = Number((vec[i] / norm).toFixed(6));
    }

    return vec;
  }

  async countTokens(text: string): Promise<number> {
    return Math.max(1, Math.floor(text.length / 4));
  }

  private buildMockPayload(sys: string, contents: string): any {
    if (sys.includes('you are sentron') || contents.includes('agentname to "sentron"') || contents.includes('role: sentron')) {
      return {
        agentName: 'sentron',
        contradictions: [
          {
            conflictType: 'ASSUMPTION',
            severity: 'MEDIUM',
            sourceA: 'Assumption #1: Sub-50ms global query latency',
            sourceB: 'Infrastructure Decision DEC-078: Cross-region relational read replication',
            description: 'Cross-region network latency constraints contradict sub-50ms requirement without regional edge caching.',
            mitigation: 'Implement edge caching layer with TTL-bounded invalidation.'
          }
        ],
        dependencyLoopsDetected: false,
        invalidatedAssumptions: [
          'Assumed client devices will always maintain persistent WebSocket connectivity.'
        ],
        overallRiskScore: 34,
        failureModes: [
          'Database connection exhaustion during burst deliberation traffic.',
          'Partial consensus starvation under asymmetric network partitions.'
        ],
        confidenceRating: 90,
        summary: 'Low-to-moderate risk profile. One active assumption contradiction identified and paired with actionable mitigation.'
      };
    }

    if (sys.includes('you are athena') || contents.includes('agentname to "athena"') || contents.includes('role: athena')) {
      return {
        agentName: 'athena',
        alternativeDecisions: [
          {
            title: 'Read-Optimized Asynchronous Materialized Projection',
            rationale: 'Decouples heavy relational analytics queries from transactional write paths.',
            recommendationLevel: 'RECOMMENDED',
            estimatedTradeOffs: {
              pros: ['90% reduction in query contention', 'Predictable P95 read latencies'],
              cons: ['Eventual consistency window of 500ms', 'Additional worker maintenance']
            },
            impactScore: 84
          },
          {
            title: 'Synchronous Direct-to-Relational Querying',
            rationale: 'Simpler architecture with zero lag, but higher connection contention.',
            recommendationLevel: 'DISCOURAGED',
            estimatedTradeOffs: {
              pros: ['Immediate strong consistency', 'No synchronization workers needed'],
              cons: ['Connection saturation under load', 'High database CPU utilization']
            },
            impactScore: 45
          }
        ],
        tradeOffMatrix: [
          {
            criterion: 'Operational Simplicity',
            currentDecisionScore: 80,
            alternativeScore: 65,
            comment: 'Direct querying is simpler initially but degrades at scale.'
          },
          {
            criterion: 'Peak Throughput Resilience',
            currentDecisionScore: 60,
            alternativeScore: 92,
            comment: 'Materialized projection handles 5x higher concurrency.'
          }
        ],
        downstreamConsequences: [
          'Requires background synchronization queue monitoring.',
          'Enables zero-downtime database maintenance during analytical loads.'
        ],
        strategicAlignmentScore: 89,
        executiveRecommendation: 'Adopt the asynchronous materialized projection pattern with automated health monitoring.'
      };
    }

    if (sys.includes('you are veritas') || contents.includes('agentname to "veritas"') || contents.includes('role: veritas')) {
      return {
        agentName: 'veritas',
        verifiedFacts: [
          {
            claim: 'PostgreSQL pgvector supports sub-10ms similarity search up to 1M 768-dimensional vectors.',
            evidenceRefId: 'ev-ref-benchmark-01',
            evidenceChecksum: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
            confidence: 96,
            quote: 'Benchmark results confirmed P99 latency of 8.2ms under HNSW cosine indexing.'
          }
        ],
        unverifiedClaims: [
          {
            claim: 'Zero cold-start latency observed on serverless cloud deployment.',
            reason: 'Empirical telemetry missing for multi-region serverless scale-out.',
            riskLevel: 'MEDIUM'
          }
        ],
        evidenceQualityScore: 88,
        factualConsistencyVerdict: 'VERIFIED',
        fabricatedCitationsDetected: false,
        summary: 'All primary technical claims correlate to authenticated benchmark artifacts. No fabricated citations detected.'
      };
    }

    if (sys.includes('you are chronos') || contents.includes('agentname to "chronos"') || contents.includes('role: chronos')) {
      return {
        agentName: 'chronos',
        timeline: [
          {
            timestamp: new Date(Date.now() - 86400000 * 7).toISOString(),
            version: 'v1.0',
            author: 'Lead Architect',
            summary: 'Initial architectural baseline established with monolithic PostgreSQL storage.',
            context: 'Approved during Q3 architectural summit.'
          },
          {
            timestamp: new Date().toISOString(),
            version: 'v1.1',
            author: 'Current User',
            summary: 'Evaluated hybrid multi-model architecture incorporating MongoDB and pgvector.',
            context: 'Current deliberation context.'
          }
        ],
        evolutionAnalysis: 'The decision trajectory demonstrates progressive modularization, transitioning from synchronous relational patterns to decoupled event-driven workflows.',
        supersededAssumptions: [
          'Assumed single-region PostgreSQL could sustain peak global write throughput.',
          'Assumed synchronous RPC would suffice for cross-service evidence reconciliation.'
        ],
        historicalPrecedents: [
          {
            decisionCode: 'DEC-042',
            title: 'Asynchronous Evidence Ingestion Pipeline',
            relevance: 'High similarity in streaming ingestion latency profiles.',
            outcome: 'Approved and sustained 40% reduction in API gateway latency.'
          }
        ],
        confidenceRating: 92,
        keyInsight: 'Historical precedent shows early asynchronous decoupling reduced operational risk by 65%.'
      };
    }

    // Default synthesis
    return {
      executiveSummary: 'The AI Decision Council reached strong consensus (88/100) endorsing the proposed architecture subject to targeted mitigation of cross-region read latencies.',
      consensusScore: 88,
      tensionsAndDisagreements: [
        'Trade-off between strict immediate relational consistency vs scalable eventual consistency for analytical views.'
      ],
      actionableRecommendations: [
        'Deploy HNSW index on vector embeddings for sub-10ms RAG retrieval.',
        'Address Sentron contradiction regarding cross-region latency via regional edge caching.',
        'Maintain authenticated evidence references for all empirical claims.'
      ]
    };
  }
}

// =========================================================================
// PROVIDER FACTORY SINGLETON
// =========================================================================

let defaultProvider: IGeminiProvider | null = null;
let mockProviderInstance: MockGeminiProvider | null = null;

export function getGeminiProvider(forceMock = false): IGeminiProvider {
  if (forceMock || process.env.NODE_ENV === 'test' || !config.geminiApiKey) {
    if (!mockProviderInstance) {
      mockProviderInstance = new MockGeminiProvider();
    }
    return mockProviderInstance;
  }

  if (!defaultProvider) {
    try {
      defaultProvider = new LiveGeminiProvider();
    } catch {
      // Fallback to mock provider if live provider initialization fails
      if (!mockProviderInstance) {
        mockProviderInstance = new MockGeminiProvider();
      }
      return mockProviderInstance;
    }
  }

  return defaultProvider;
}

export function getMockGeminiProvider(): MockGeminiProvider {
  if (!mockProviderInstance) {
    mockProviderInstance = new MockGeminiProvider();
  }
  return mockProviderInstance;
}
