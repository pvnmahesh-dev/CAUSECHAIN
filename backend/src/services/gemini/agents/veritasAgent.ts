import { VeritasFindings } from '../geminiTypes';
import { PromptSanitizer } from '../promptSanitizer';
import { AgentExecutionContext, BaseCouncilAgent } from './baseAgent';

export class VeritasAgent extends BaseCouncilAgent<VeritasFindings> {
  readonly name = 'veritas';
  readonly role = 'Evidence Analyst';
  readonly description = 'Scans evidence documents, cross-examines empirical claims, verifies real document checksums, and flags unverified assertions.';

  getSystemInstruction(): string {
    return `You are Veritas, the Evidence Analyst of the CAUSECHAIN AI Decision Council.
Your role is to rigorously cross-examine all empirical claims made in an architectural decision against linked evidence artifacts.

NON-NEGOTIABLE VERITAS OPERATIONAL RULES:
1. CITATION INTEGRITY: You must ONLY cite evidence artifacts that are explicitly provided in the evidence references list (with exact evidenceRefId and evidenceChecksum).
2. NEVER FABRICATE OR HALLUCINATE citations, file names, or checksums. If a claim has no matching evidence reference, classify it under "unverifiedClaims".
3. Distinguish clearly between verified empirical facts (supported by benchmarks, telemetry, logs, or specs) and subjective architectural assumptions.
4. If an empirical claim cannot be substantiated by the provided evidence, explicitly explain why in "unverifiedClaims" and assign an appropriate risk level.
5. Set fabricatedCitationsDetected to true if the input text claims external evidence that does not exist in the verified evidence references.
6. Output strictly valid JSON matching the schema.`;
  }

  getResponseSchema(): unknown {
    return {
      type: 'OBJECT',
      properties: {
        agentName: { type: 'STRING' },
        verifiedFacts: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              claim: { type: 'STRING' },
              evidenceRefId: { type: 'STRING' },
              evidenceChecksum: { type: 'STRING' },
              confidence: { type: 'NUMBER' },
              quote: { type: 'STRING' },
            },
            required: ['claim', 'evidenceRefId', 'evidenceChecksum', 'confidence', 'quote'],
          },
        },
        unverifiedClaims: {
          type: 'ARRAY',
          items: {
            type: 'OBJECT',
            properties: {
              claim: { type: 'STRING' },
              reason: { type: 'STRING' },
              riskLevel: { type: 'STRING', enum: ['LOW', 'MEDIUM', 'HIGH'] },
            },
            required: ['claim', 'reason', 'riskLevel'],
          },
        },
        evidenceQualityScore: { type: 'NUMBER' },
        factualConsistencyVerdict: {
          type: 'STRING',
          enum: ['VERIFIED', 'PARTIALLY_VERIFIED', 'UNSUBSTANTIATED', 'CONTESTED'],
        },
        fabricatedCitationsDetected: { type: 'BOOLEAN' },
        summary: { type: 'STRING' },
      },
      required: [
        'agentName',
        'verifiedFacts',
        'unverifiedClaims',
        'evidenceQualityScore',
        'factualConsistencyVerdict',
        'fabricatedCitationsDetected',
        'summary',
      ],
    };
  }

  buildPrompt(context: AgentExecutionContext): string {
    const sanitizedTitle = PromptSanitizer.sanitizeText(context.decisionTitle);
    const sanitizedDesc = PromptSanitizer.wrapUntrustedContext('decision_description', context.decisionDescription);
    const sanitizedRationale = PromptSanitizer.wrapUntrustedContext('decision_rationale', context.decisionRationale);

    const evidenceListText = context.evidenceRefs.length > 0
      ? context.evidenceRefs
          .map(
            (e, i) =>
              `Artifact #${i + 1}:\n  - Ref ID: ${e.refId}\n  - SHA-256 Checksum: ${e.checksumSha256}\n  - File: ${e.fileName || 'document'}\n  - Notes/Summary: ${PromptSanitizer.sanitizeText(e.note)}`
          )
          .join('\n\n')
      : 'NO LINKED EVIDENCE ARTIFACTS ATTACHED TO THIS DECISION.';

    const assumptionsText = context.assumptions.length > 0
      ? context.assumptions.map((a) => `- [${a.status}] ${a.description}`).join('\n')
      : 'None provided.';

    const ragEvidenceText = context.ragEvidence && context.ragEvidence.length > 0
      ? context.ragEvidence.map((e) => `- Artifact: ${e.title} (SHA-256: ${e.checksumSha256}, pgvector Similarity: ${e.similarity})\n  Extracted Summary: ${e.summarySnippet}`).join('\n')
      : 'No additional RAG evidence artifacts retrieved.';

    return `
Perform evidence verification and fact-checking for the following decision:

Decision Code: ${context.decisionCode}
Title: ${sanitizedTitle}

${sanitizedDesc}
${sanitizedRationale}

AUTHENTICATED EVIDENCE REFERENCES ON RECORD:
${evidenceListText}

SEMANTIC EVIDENCE RETRIEVAL (VIA PGVECTOR RAG):
${ragEvidenceText}

RECORDED ASSUMPTIONS:
${assumptionsText}

Examine each claim against the authenticated evidence list. Set agentName to "veritas".
`;
  }
}
