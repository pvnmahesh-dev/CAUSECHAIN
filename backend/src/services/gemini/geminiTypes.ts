export interface TokenUsage {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
}

export interface GeminiContentParams {
  model?: string;
  contents: string;
  systemInstruction?: string;
  temperature?: number;
  maxOutputTokens?: number;
  responseMimeType?: string;
  responseSchema?: unknown;
  tools?: unknown[];
}

export interface GeminiContentResult {
  text: string;
  parsedJson?: unknown;
  tokensUsed: TokenUsage;
  finishReason?: string;
  functionCalls?: Array<{ name: string; args: Record<string, any>; id?: string }>;
}

export interface GeminiStreamChunk {
  deltaText: string;
  isFinal: boolean;
  finishReason?: string;
  tokensUsed?: TokenUsage;
}

export interface IGeminiProvider {
  generateContent(params: GeminiContentParams): Promise<GeminiContentResult>;
  generateContentStream(params: GeminiContentParams): AsyncIterable<GeminiStreamChunk>;
  embedContent(text: string): Promise<number[]>;
  countTokens(text: string): Promise<number>;
}

// =========================================================================
// AGENT SPECIFIC FINDINGS SCHEMAS & TYPES
// =========================================================================

export interface HistoricalPrecedent {
  decisionCode: string;
  title: string;
  relevance: string;
  outcome: string;
}

export interface ChronosFindings {
  agentName: 'chronos';
  timeline: Array<{
    timestamp: string;
    version: string;
    author: string;
    summary: string;
    context: string;
  }>;
  evolutionAnalysis: string;
  supersededAssumptions: string[];
  historicalPrecedents: HistoricalPrecedent[];
  confidenceRating: number; // 0-100
  keyInsight: string;
}

export interface VerifiedFact {
  claim: string;
  evidenceRefId: string;
  evidenceChecksum: string;
  confidence: number; // 0-100
  quote: string;
}

export interface UnverifiedClaim {
  claim: string;
  reason: string;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
}

export interface VeritasFindings {
  agentName: 'veritas';
  verifiedFacts: VerifiedFact[];
  unverifiedClaims: UnverifiedClaim[];
  evidenceQualityScore: number; // 0-100
  factualConsistencyVerdict: 'VERIFIED' | 'PARTIALLY_VERIFIED' | 'UNSUBSTANTIATED' | 'CONTESTED';
  fabricatedCitationsDetected: boolean;
  summary: string;
}

export interface ContradictionItem {
  conflictType: 'ASSUMPTION' | 'DECISION_RELATIONSHIP' | 'DOWNSTREAM_IMPACT';
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  sourceA: string;
  sourceB: string;
  description: string;
  mitigation: string;
}

export interface SentronFindings {
  agentName: 'sentron';
  contradictions: ContradictionItem[];
  dependencyLoopsDetected: boolean;
  invalidatedAssumptions: string[];
  overallRiskScore: number; // 0-100
  failureModes: string[];
  confidenceRating: number; // 0-100
  summary: string;
}

export interface AlternativeDecision {
  title: string;
  rationale: string;
  recommendationLevel: 'RECOMMENDED' | 'VIABLE' | 'DISCOURAGED';
  estimatedTradeOffs: {
    pros: string[];
    cons: string[];
  };
  impactScore: number; // 0-100
}

export interface TradeOffItem {
  criterion: string;
  currentDecisionScore: number; // 0-100
  alternativeScore: number; // 0-100
  comment: string;
}

export interface AthenaFindings {
  agentName: 'athena';
  alternativeDecisions: AlternativeDecision[];
  tradeOffMatrix: TradeOffItem[];
  downstreamConsequences: string[];
  strategicAlignmentScore: number; // 0-100
  executiveRecommendation: string;
}

export type AgentFindings =
  | ChronosFindings
  | VeritasFindings
  | SentronFindings
  | AthenaFindings;

export type AgentStatus = 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'SKIPPED';

export interface CouncilDegradedMode {
  isDegraded: boolean;
  evidenceEnriched: boolean;
  dossierPersisted: boolean;
  reason?: string;
}

export interface CouncilConsolidatedReport {
  sessionId: string;
  projectId: string;
  decisionId: string;
  decisionCode: string;
  decisionTitle: string;
  executiveSummary: string;
  consensusScore: number; // 0-100
  tensionsAndDisagreements: string[];
  actionableRecommendations: string[];
  agentFindings: {
    chronos?: ChronosFindings;
    veritas?: VeritasFindings;
    sentron?: SentronFindings;
    athena?: AthenaFindings;
  };
  agentStatuses: Record<'chronos' | 'veritas' | 'sentron' | 'athena', AgentStatus>;
  totalExecutionMs: number;
  totalTokensUsed: TokenUsage;
  estimatedCostUsd: number;
  integrityHash: string;
  degradedMode?: CouncilDegradedMode;
}

// SSE Event Stream Protocol
export type CouncilSseEvent =
  | {
      type: 'council_init';
      data: {
        sessionId: string;
        decisionId: string;
        decisionTitle: string;
        agents: string[];
        degradedNotice?: {
          isDegraded: boolean;
          reason: string;
        };
      };
    }
  | { type: 'agent_start'; data: { agent: string; timestamp: string; role: string } }
  | { type: 'agent_chunk'; data: { agent: string; delta: string } }
  | { type: 'agent_complete'; data: { agent: string; findings: AgentFindings; durationMs: number } }
  | { type: 'agent_error'; data: { agent: string; error: string; durationMs: number } }
  | { type: 'synthesis_start'; data: { timestamp: string } }
  | { type: 'synthesis_complete'; data: { report: CouncilConsolidatedReport } }
  | { type: 'council_complete'; data: { sessionId: string; totalExecutionMs: number; consensusScore: number } }
  | { type: 'error'; data: { message: string; code?: string } };
