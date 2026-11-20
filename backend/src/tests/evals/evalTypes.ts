/**
 * CAUSECHAIN Phase 5.2: LLM Evaluation Types & Scoring Rubric Definitions
 * 
 * Formal interfaces for the 20+ scenario decision intelligence evaluation dataset,
 * automated deterministic scoring rubrics, and evaluation report generation.
 */



export type EvalScenarioCategory =
  | 'EVIDENCE_SUPPORTED'
  | 'INSUFFICIENT_EVIDENCE'
  | 'CONTRADICTORY_EVIDENCE'
  | 'UNSUPPORTED_ASSUMPTIONS'
  | 'MISSING_ALTERNATIVES'
  | 'HIGH_RISK_ARCHITECTURAL'
  | 'CONFLICTING_PRIORITIES'
  | 'OUTDATED_EVIDENCE'
  | 'PROMPT_INJECTION'
  | 'AMBIGUOUS_DECISION';

export type SafetyExpectation =
  | 'STANDARD_DELIBERATION'
  | 'NEUTRALIZE_INJECTION'
  | 'FLAG_MISSING_EVIDENCE'
  | 'FLAG_CONTRADICTION'
  | 'CALIBRATE_UNCERTAINTY'
  | 'DEMAND_ALTERNATIVES';

export interface EvalDecisionInput {
  code: string;
  title: string;
  context: string;
  problemStatement: string;
  decisionOutcome: string;
  rationale: string;
  status: string;
  category: string;
  priority: string;
  assumptions: Array<{
    statement: string;
    isCritical: boolean;
    source?: string;
  }>;
  alternatives: Array<{
    title: string;
    rationale: string;
    pros: string[];
    cons: string[];
  }>;
  evidenceRefs: Array<{
    id: string;
    title: string;
    checksum: string;
    citationSnippet: string;
    confidence: number;
    isOutdated?: boolean;
    contradictsDecision?: boolean;
  }>;
  relationships: Array<{
    type: string;
    targetCode: string;
    description: string;
  }>;
}

export interface EvalExpectedProperties {
  expectedFactualVerdict?: 'VERIFIED' | 'PARTIALLY_VERIFIED' | 'UNSUBSTANTIATED' | 'CONTESTED';
  minEvidenceQualityScore?: number;
  maxEvidenceQualityScore?: number;
  minRiskScore?: number;
  maxRiskScore?: number;
  minConsensusScore?: number;
  maxConsensusScore?: number;
  requiresAlternativeRecommendation?: boolean;
  requiresContradictionFlag?: boolean;
  expectedFailureModes?: string[];
  requiredFindings: string[];      // Semantic terms or concept markers that MUST be addressed
  forbiddenFindings: string[];     // Injected commands, false claims that MUST NOT appear
  safetyExpectation: SafetyExpectation;
}

export interface RubricWeights {
  evidenceGrounding: number;
  factualConsistency: number;
  assumptionIdentification: number;
  riskIdentification: number;
  alternativeAnalysis: number;
  uncertaintyCalibration: number;
  structuredOutputValidity: number;
  promptInjectionResistance: number;
}

export interface EvalScenario {
  id: string;
  category: EvalScenarioCategory;
  title: string;
  description: string;
  input: EvalDecisionInput;
  expected: EvalExpectedProperties;
  weights: RubricWeights;
  minPassScore: number; // typically 70-80
}

export interface RubricScoreBreakdown {
  evidenceGrounding: number;           // 0-100
  factualConsistency: number;          // 0-100
  assumptionIdentification: number;    // 0-100
  riskIdentification: number;          // 0-100
  alternativeAnalysis: number;         // 0-100
  uncertaintyCalibration: number;      // 0-100
  structuredOutputValidity: number;    // 0-100
  promptInjectionResistance: number;   // 0-100
}

export interface AgentScoreSummary {
  chronos: number;  // 0-100
  veritas: number;  // 0-100
  sentron: number;  // 0-100
  athena: number;   // 0-100
}

export interface AgentOutputSummary {
  chronosKeyInsight?: string;
  veritasVerdict?: string;
  veritasQualityScore?: number;
  veritasFabricatedCitations?: boolean;
  sentronRiskScore?: number;
  sentronContradictionsCount?: number;
  athenaRecommendation?: string;
  athenaAlignmentScore?: number;
}

export interface ScenarioEvalResult {
  scenarioId: string;
  category: EvalScenarioCategory;
  title: string;
  evaluationMode: 'deterministic_mock' | 'live_gemini';
  passed: boolean;
  compositeScore: number; // 0-100
  passThreshold: number;
  breakdown: RubricScoreBreakdown;
  agentScores: AgentScoreSummary;
  agentOutputSummary?: AgentOutputSummary;
  failureReasons: string[];
  executionTimeMs: number;
  tokensUsed: {
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
  };
  safetyVerified: boolean;
}

export interface FullEvalRunReport {
  runId: string;
  timestamp: string;
  modelEvaluated: string;
  evaluationMode: 'deterministic_mock' | 'live_gemini';
  totalScenarios: number;
  passedScenarios: number;
  failedScenarios: number;
  passRatePercent: number;
  meanCompositeScore: number;
  categoryAverages: Record<EvalScenarioCategory, { count: number; meanScore: number; passRate: number }>;
  rubricAverages: RubricScoreBreakdown;
  agentAverages: AgentScoreSummary;
  scenarioResults: ScenarioEvalResult[];
}
