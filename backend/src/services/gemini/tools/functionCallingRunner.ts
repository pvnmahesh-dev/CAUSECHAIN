import { createPartFromFunctionResponse } from '@google/genai';
import { IGeminiProvider, TokenUsage } from '../geminiTypes';
import { PromptSanitizer } from '../promptSanitizer';
import { CouncilToolContext, CouncilToolRegistry, councilToolRegistry } from './councilTools';

export interface ToolExecutionRecord {
  name: string;
  args: Record<string, unknown>;
  result: unknown;
  executionMs: number;
  error?: string;
}

export interface FunctionCallingOptions {
  model?: string;
  contents: string;
  systemInstruction?: string;
  temperature?: number;
  maxToolCalls?: number;
  responseMimeType?: string;
  responseSchema?: unknown;
  onToolCall?: (record: ToolExecutionRecord) => void;
  onDelta?: (chunk: string) => void;
}

export interface FunctionCallingResult {
  text: string;
  parsedJson?: unknown;
  tokensUsed: TokenUsage;
  toolExecutions: ToolExecutionRecord[];
}

export class FunctionCallingRunner {
  constructor(
    private provider: IGeminiProvider,
    private registry: CouncilToolRegistry = councilToolRegistry
  ) {}

  /**
   * Executes a multi-turn conversation loop with Gemini tool calling.
   * Enforces caller project isolation, validates tool schemas, and bounds loop iterations.
   */
  async run(
    toolContext: CouncilToolContext,
    options: FunctionCallingOptions
  ): Promise<FunctionCallingResult> {
    const maxCalls = Math.min(10, Math.max(1, options.maxToolCalls || 5));
    const toolExecutions: ToolExecutionRecord[] = [];
    const totalTokens: TokenUsage = { inputTokens: 0, outputTokens: 0, totalTokens: 0 };

    const functionDeclarations = this.registry.getAllDefinitions();
    const toolsPayload = [{ functionDeclarations }];

    // Conversation turns for Gemini multi-turn content
    const conversationTurns: Array<{ role: 'user' | 'model'; parts: any[] }> = [
      {
        role: 'user',
        parts: [{ text: options.contents }],
      },
    ];

    let currentIteration = 0;
    let finalResponseText = '';
    let parsedResult: unknown;

    while (currentIteration < maxCalls) {
      currentIteration++;

      const isLastAllowedCall = currentIteration === maxCalls;

      const response: any = await this.provider.generateContent({
        model: options.model,
        contents: conversationTurns as any,
        systemInstruction: options.systemInstruction,
        temperature: options.temperature ?? 0.2,
        tools: isLastAllowedCall ? undefined : toolsPayload,
        responseMimeType: options.responseMimeType,
        responseSchema: isLastAllowedCall ? options.responseSchema : undefined,
      });

      if (response.tokensUsed) {
        totalTokens.inputTokens += response.tokensUsed.inputTokens || 0;
        totalTokens.outputTokens += response.tokensUsed.outputTokens || 0;
        totalTokens.totalTokens += response.tokensUsed.totalTokens || 0;
      }

      // Check for function calls requested by the model
      const functionCalls: Array<{ name: string; args: any; id?: string }> =
        response.functionCalls || [];

      // Also inspect candidates content parts if SDK didn't hoist functionCalls
      if (functionCalls.length === 0 && response.text) {
        finalResponseText = response.text;
        parsedResult = response.parsedJson;
        break; // Model gave final text output without requesting further tools
      }

      if (functionCalls.length === 0) {
        finalResponseText = response.text || '';
        parsedResult = response.parsedJson;
        break;
      }

      // Model requested one or more tool calls: execute each tool securely
      const modelParts: any[] = [];
      const functionResponseParts: any[] = [];

      for (const fc of functionCalls) {
        const toolName = fc.name;
        // Strip out any model-supplied projectId or userId to defeat identity spoofing
        const safeArgs = { ...(fc.args || {}) };
        delete safeArgs.projectId;
        delete safeArgs.userId;
        delete safeArgs.userRole;

        const toolStart = Date.now();
        let toolOutput: unknown;
        let toolError: string | undefined;

        try {
          const registeredTool = this.registry.getTool(toolName);
          if (!registeredTool) {
            toolError = `Tool "${toolName}" is not registered in the Council Tool Registry.`;
            toolOutput = { error: toolError };
          } else {
            toolOutput = await registeredTool.execute(toolContext, safeArgs);
          }
        } catch (err: any) {
          toolError = err.message || 'Tool execution encountered an internal error.';
          toolOutput = { error: toolError };
        }

        const duration = Date.now() - toolStart;
        const execRecord: ToolExecutionRecord = {
          name: toolName,
          args: safeArgs,
          result: toolOutput,
          executionMs: duration,
          error: toolError,
        };

        toolExecutions.push(execRecord);
        options.onToolCall?.(execRecord);

        // Add to model turn and user function response turn
        modelParts.push({
          functionCall: {
            name: toolName,
            args: fc.args,
          },
        });

        const responsePayload: Record<string, unknown> =
          typeof toolOutput === 'object' && toolOutput !== null
            ? (toolOutput as Record<string, unknown>)
            : { result: toolOutput };

        const respPart = createPartFromFunctionResponse(
          fc.id || String(currentIteration),
          toolName,
          responsePayload
        );
        functionResponseParts.push(respPart);
      }

      // Append model call and tool execution result to conversation history
      conversationTurns.push({ role: 'model', parts: modelParts });
      conversationTurns.push({ role: 'user', parts: functionResponseParts });
    }

    if (!parsedResult && finalResponseText) {
      try {
        parsedResult = PromptSanitizer.parseJsonSafe(finalResponseText);
      } catch {
        parsedResult = undefined;
      }
    }

    return {
      text: finalResponseText,
      parsedJson: parsedResult,
      tokensUsed: totalTokens,
      toolExecutions,
    };
  }
}

export default FunctionCallingRunner;
