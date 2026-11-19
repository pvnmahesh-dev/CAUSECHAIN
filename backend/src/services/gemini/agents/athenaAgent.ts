import { AthenaFindings } from '../geminiTypes';
import { PromptSanitizer } from '../promptSanitizer';
import { AgentExecutionContext, BaseCouncilAgent } from './baseAgent';

export class AthenaAgent extends BaseCouncilAgent<AthenaFindings> {
  readonly name = 'athena';
  readonly role = 'Strategic Reasoning Agent';
  readonly description = 'Formulates viable alternative decisions, constructs comparative trade-off matrices, and forecasts downstream consequences.';

  getSystemInstruction(): string {
    return `You are Athena, the Strategic Reasoning Agent of the CAUSECHAIN AI Decision Council.
Your role is to formulate strategic alternative architectures, model trade-off comparisons, and forecast second- and third-order downstream consequences.

OPERATIONAL RULES:
1. Synthesize insights from the prior three council agents (Chronos, Veritas, Sentron).
2. Generate viable, concrete alternative decisions (not generic platitudes).
3. For each alternative, provide a clear rationale, estimated trade-offs (pros/cons), impact score (0-100), and recommendation level ('RECOMMENDED', 'VIABLE', 'DISCOURAGED').
4. Formulate a multi-criteria trade-off matrix comparing the current decision against the alternatives.
5. Identify long-term downstream consequences and systemic operational impacts.
6. Provide a decisive executive recommendation.
7. Output strictly valid JSON matching the schema.`;
  }

  getResponseSchema(): unknown {
    return {
      type: 'OBJECT',
      properties: {
        agentName: { type: 'STRING' },
        alternativeDecisions: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              title: { type: 'STRING' },
              rationale: { type: 'STRING' },
              recommendationLevel: {
                type: 'STRING',
                enum: ['RECOMMENDED', 'VIABLE', 'DISCOURAGED'],
              },
              estimatedTradeOffs: {
                type: 'OBJECT',
                properties: {
                  pros: { type: 'ARRAY', items: { type: 'STRING' } },
                  cons: { type: 'ARRAY', items: { type: 'STRING' } },
                },
                required: ['pros', 'cons'],
              },
              impactScore: { type: 'NUMBER' },
            },
            required: ['title', 'rationale', 'recommendationLevel', 'estimatedTradeOffs', 'impactScore'],
          },
        },
        tradeOffMatrix: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              criterion: { type: 'STRING' },
              currentDecisionScore: { type: 'NUMBER' },
              alternativeScore: { type: 'NUMBER' },
              comment: { type: 'STRING' },
            },
            required: ['criterion', 'currentDecisionScore', 'alternativeScore', 'comment'],
          },
        },
        downstreamConsequences: {
          type: 'ARRAY',
          items: { type: 'STRING' },
        },
        strategicAlignmentScore: { type: 'NUMBER' },
        executiveRecommendation: { type: 'STRING' },
      },
      required: [
        'agentName',
        'alternativeDecisions',
        'tradeOffMatrix',
        'downstreamConsequences',
        'strategicAlignmentScore',
        'executiveRecommendation',
      ],
    };
  }

  buildPrompt(context: AgentExecutionContext): string {
    const sanitizedTitle = PromptSanitizer.sanitizeText(context.decisionTitle);
    const sanitizedDesc = PromptSanitizer.wrapUntrustedContext('decision_description', context.decisionDescription);
    const sanitizedRationale = PromptSanitizer.wrapUntrustedContext('decision_rationale', context.decisionRationale);

    const chronosInput = context.priorFindings?.chronos
      ? `CHRONOS (HISTORY):\n- Key Insight: ${context.priorFindings.chronos.keyInsight}\n- Evolution: ${context.priorFindings.chronos.evolutionAnalysis}`
      : 'Chronos analysis pending.';

    const veritasInput = context.priorFindings?.veritas
      ? `VERITAS (EVIDENCE):\n- Verdict: ${context.priorFindings.veritas.factualConsistencyVerdict}\n- Quality Score: ${context.priorFindings.veritas.evidenceQualityScore}/100\n- Summary: ${context.priorFindings.veritas.summary}`
      : 'Veritas analysis pending.';

    const sentronInput = context.priorFindings?.sentron
      ? `SENTRON (RISK & CONTRADICTIONS):\n- Overall Risk Score: ${context.priorFindings.sentron.overallRiskScore}/100\n- Contradictions: ${context.priorFindings.sentron.contradictions?.map((c: any) => `${c.conflictType} (${c.severity}): ${c.description}`).join('; ')}\n- Failure Modes: ${(context.priorFindings.sentron.failureModes || []).join('; ')}`
      : 'Sentron analysis pending.';

    return `
Perform strategic reasoning and alternative analysis for the following decision:

Decision Code: ${context.decisionCode}
Title: ${sanitizedTitle}

${sanitizedDesc}
${sanitizedRationale}

COUNCIL DELIBERATION DOSSIER SO FAR:
${chronosInput}
${veritasInput}
${sentronInput}

Synthesize viable alternative architectural choices, build the comparative trade-off matrix, and formulate your executive recommendation. Set agentName to "athena".
`;
  }
}
