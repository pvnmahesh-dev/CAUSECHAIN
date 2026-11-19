import { IGeminiProvider } from '../geminiTypes';
import { PromptSanitizer } from '../promptSanitizer';

export interface AgentExecutionContext {
  projectId: string;
  decisionId: string;
  decisionTitle: string;
  decisionCode: string;
  decisionDescription: string;
  decisionRationale: string;
  assumptions: Array<{ id: string; description: string; status: string }>;
  evidenceRefs: Array<{ refId: string; checksumSha256: string; note: string; fileName?: string }>;
  revisions: Array<{ version: string; summary: string; author: string; createdAt: string }>;
  scenarios: Array<{ id: string; name: string; impactScore: number; riskAssessment: string }>;
  relatedDecisions: Array<{ code: string; title: string; type: string }>;
  ragPrecedents?: Array<{ code: string; title: string; similarity: number; reasoningSnippet: string }>;
  ragEvidence?: Array<{ title: string; checksumSha256: string; similarity: number; summarySnippet: string }>;
  priorFindings?: {
    chronos?: any;
    veritas?: any;
    sentron?: any;
  };
}

export interface AgentExecutionResult<T> {
  agentName: string;
  findings: T;
  executionMs: number;
  tokensUsed: { inputTokens: number; outputTokens: number; totalTokens: number };
}

export abstract class BaseCouncilAgent<TFindings> {
  abstract readonly name: string;
  abstract readonly role: string;
  abstract readonly description: string;

  constructor(protected provider: IGeminiProvider) {}

  abstract getSystemInstruction(): string;
  abstract getResponseSchema(): unknown;
  abstract buildPrompt(context: AgentExecutionContext): string;

  async execute(context: AgentExecutionContext): Promise<AgentExecutionResult<TFindings>> {
    const startTime = Date.now();
    const prompt = this.buildPrompt(context);
    const systemInstruction = this.getSystemInstruction();

    const response = await this.provider.generateContent({
      contents: prompt,
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: this.getResponseSchema(),
      temperature: 0.2, // low temperature for precise factual reasoning
    });

    const executionMs = Date.now() - startTime;
    let findings: TFindings;

    if (response.parsedJson) {
      findings = response.parsedJson as TFindings;
    } else {
      findings = PromptSanitizer.parseJsonSafe<TFindings>(response.text);
    }

    return {
      agentName: this.name,
      findings,
      executionMs,
      tokensUsed: response.tokensUsed,
    };
  }

  async executeStream(
    context: AgentExecutionContext,
    onChunk?: (delta: string) => void
  ): Promise<AgentExecutionResult<TFindings>> {
    const startTime = Date.now();
    const prompt = this.buildPrompt(context);
    const systemInstruction = this.getSystemInstruction();

    let accumulatedText = '';
    let totalTokens = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };

    const stream = this.provider.generateContentStream({
      contents: prompt,
      systemInstruction,
      responseMimeType: 'application/json',
      responseSchema: this.getResponseSchema(),
      temperature: 0.2,
    });

    for await (const chunk of stream) {
      if (chunk.deltaText) {
        accumulatedText += chunk.deltaText;
        onChunk?.(chunk.deltaText);
      }
      if (chunk.tokensUsed) {
        totalTokens = chunk.tokensUsed;
      }
    }

    const executionMs = Date.now() - startTime;
    const findings = PromptSanitizer.parseJsonSafe<TFindings>(accumulatedText);

    return {
      agentName: this.name,
      findings,
      executionMs,
      tokensUsed:
        totalTokens.totalTokens > 0
          ? totalTokens
          : {
              inputTokens: Math.floor(prompt.length / 4),
              outputTokens: Math.floor(accumulatedText.length / 4),
              totalTokens: Math.floor((prompt.length + accumulatedText.length) / 4),
            },
    };
  }
}
