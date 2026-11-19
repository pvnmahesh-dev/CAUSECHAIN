import { SentronFindings } from '../geminiTypes';
import { PromptSanitizer } from '../promptSanitizer';
import { AgentExecutionContext, BaseCouncilAgent } from './baseAgent';

export class SentronAgent extends BaseCouncilAgent<SentronFindings> {
  readonly name = 'sentron';
  readonly role = 'Contradiction & Risk Analyst';
  readonly description = 'Detects logical contradictions, conflicting assumptions, circular dependencies, and hidden architectural risks.';

  getSystemInstruction(): string {
    return `You are Sentron, the Contradiction & Risk Analyst of the CAUSECHAIN AI Decision Council.
Your role is to detect hidden conflicts, invalidated assumptions, logical inconsistencies, and systemic failure modes across decisions and their dependencies.

OPERATIONAL RULES:
1. Examine relationships, assumptions, and findings from Chronos (history) and Veritas (evidence).
2. Look for direct contradictions (e.g., assuming low latency while using high-latency cross-region synchrony).
3. Look for circular dependency loops or dependency bottlenecks.
4. Categorize every contradiction by conflictType ('ASSUMPTION', 'DECISION_RELATIONSHIP', 'DOWNSTREAM_IMPACT') and severity ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL').
5. Provide actionable mitigations for each flagged contradiction.
6. Compute an overall risk score (0-100, where 0 is zero risk and 100 is catastrophic risk).
7. Output strictly valid JSON matching the schema.`;
  }

  getResponseSchema(): unknown {
    return {
      type: 'OBJECT',
      properties: {
        agentName: { type: 'STRING' },
        contradictions: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              conflictType: {
                type: 'STRING',
                enum: ['ASSUMPTION', 'DECISION_RELATIONSHIP', 'DOWNSTREAM_IMPACT'],
              },
              severity: {
                type: 'STRING',
                enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'],
              },
              sourceA: { type: 'STRING' },
              sourceB: { type: 'STRING' },
              description: { type: 'STRING' },
              mitigation: { type: 'STRING' },
            },
            required: ['conflictType', 'severity', 'sourceA', 'sourceB', 'description', 'mitigation'],
          },
        },
        dependencyLoopsDetected: { type: 'BOOLEAN' },
        invalidatedAssumptions: {
          type: 'ARRAY',
          items: { type: 'STRING' },
        },
        overallRiskScore: { type: 'NUMBER' },
        failureModes: {
          type: 'ARRAY',
          items: { type: 'STRING' },
        },
        confidenceRating: { type: 'NUMBER' },
        summary: { type: 'STRING' },
      },
      required: [
        'agentName',
        'contradictions',
        'dependencyLoopsDetected',
        'invalidatedAssumptions',
        'overallRiskScore',
        'failureModes',
        'confidenceRating',
        'summary',
      ],
    };
  }

  buildPrompt(context: AgentExecutionContext): string {
    const sanitizedTitle = PromptSanitizer.sanitizeText(context.decisionTitle);
    const sanitizedDesc = PromptSanitizer.wrapUntrustedContext('decision_description', context.decisionDescription);
    const sanitizedRationale = PromptSanitizer.wrapUntrustedContext('decision_rationale', context.decisionRationale);

    const assumptionsText = context.assumptions.length > 0
      ? context.assumptions.map((a) => `- [${a.status}] ${a.description}`).join('\n')
      : 'No assumptions recorded.';

    const relText = context.relatedDecisions.length > 0
      ? context.relatedDecisions.map((r) => `- [${r.code}] ${r.title} (Relation: ${r.type})`).join('\n')
      : 'No related decisions recorded.';

    const scenariosText = context.scenarios.length > 0
      ? context.scenarios.map((s) => `- Scenario: ${s.name} (Impact: ${s.impactScore}/100, Risk: ${s.riskAssessment})`).join('\n')
      : 'No what-if scenarios attached.';

    const chronosInput = context.priorFindings?.chronos
      ? `CHRONOS (HISTORY) FINDINGS:\n- Superseded Assumptions: ${JSON.stringify(context.priorFindings.chronos.supersededAssumptions || [])}\n- Key Insight: ${context.priorFindings.chronos.keyInsight || 'None'}`
      : 'Chronos findings not available.';

    const veritasInput = context.priorFindings?.veritas
      ? `VERITAS (EVIDENCE) FINDINGS:\n- Unverified Claims: ${JSON.stringify(context.priorFindings.veritas.unverifiedClaims || [])}\n- Evidence Quality: ${context.priorFindings.veritas.evidenceQualityScore || 'N/A'}/100\n- Verdict: ${context.priorFindings.veritas.factualConsistencyVerdict || 'N/A'}`
      : 'Veritas findings not available.';

    return `
Perform contradiction and risk analysis for the following decision:

Decision Code: ${context.decisionCode}
Title: ${sanitizedTitle}

${sanitizedDesc}
${sanitizedRationale}

CURRENT ASSUMPTIONS:
${assumptionsText}

DEPENDENCIES & RELATIONSHIPS:
${relText}

WHAT-IF SCENARIOS:
${scenariosText}

PRIOR AGENT INTELLIGENCE:
${chronosInput}
${veritasInput}

Identify all contradictions, calculate overall risk score (0-100), and formulate mitigations. Set agentName to "sentron".
`;
  }
}
