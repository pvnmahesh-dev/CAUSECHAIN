import prisma from '../../../config/database';
import { isMongoConnected } from '../../../config/mongo';
import EvidenceDocumentModel from '../../../models/evidenceDocument.model';
import vectorEmbeddingRepository from '../../../repositories/vectorEmbedding.repository';
import { getGeminiProvider } from '../geminiClient.service';
import { IGeminiProvider } from '../geminiTypes';
import { PromptSanitizer } from '../promptSanitizer';

export interface RagHistoricalPrecedent {
  decisionId: string;
  code: string;
  title: string;
  similarity: number;
  reasoningSnippet: string;
}

export interface RagEvidenceSnippet {
  evidenceId: string;
  checksumSha256: string;
  title: string;
  similarity: number;
  summarySnippet: string;
}

export interface RagContextBundle {
  targetDecisionId: string;
  precedents: RagHistoricalPrecedent[];
  evidenceSnippets: RagEvidenceSnippet[];
}

export class RagPipelineService {
  constructor(private provider?: IGeminiProvider) {}

  private getProvider(): IGeminiProvider {
    if (!this.provider) {
      this.provider = getGeminiProvider();
    }
    return this.provider;
  }

  /**
   * Indexes or updates a Decision's vector embedding in pgvector.
   * Scoped strictly to the decision's project.
   */
  async indexDecision(projectId: string, decisionId: string): Promise<void> {
    const decision = await prisma.decision.findFirst({
      where: { id: decisionId, projectId },
      include: { author: { select: { name: true } } },
    });
    if (!decision) return;

    const content = `ADR [${decision.code}]: ${decision.title}
Category: ${decision.category} | Priority: ${decision.priority} | Status: ${decision.status}
Description: ${PromptSanitizer.sanitizeText(decision.description)}
Reasoning: ${PromptSanitizer.sanitizeText(decision.reasoning)}
Expected Outcome: ${PromptSanitizer.sanitizeText(decision.expectedOutcome)}`.trim();

    const provider = this.getProvider();
    const embedding = await provider.embedContent(content);

    await vectorEmbeddingRepository.upsertEmbedding({
      projectId,
      entityType: 'DECISION',
      entityId: decision.id,
      content: content.slice(0, 1000),
      embedding,
      metadata: {
        code: decision.code,
        title: decision.title,
        category: decision.category,
        status: decision.status,
        author: decision.author?.name,
      },
    });
  }

  /**
   * Indexes or updates an Evidence Document's vector embedding in pgvector.
   */
  async indexEvidence(projectId: string, checksumSha256: string): Promise<void> {
    if (!isMongoConnected()) return;
    const doc = await EvidenceDocumentModel.findOne({
      project_id: projectId,
      checksum_sha256: checksumSha256,
    }).lean();
    if (!doc) return;

    const content = `Evidence Artifact: ${doc.title || doc.file_name}
Type: ${doc.type} | Verification: ${doc.verification_status} | SHA-256: ${doc.checksum_sha256}
Summary: ${PromptSanitizer.sanitizeText(doc.summary || '')}`.trim();

    const provider = this.getProvider();
    const embedding = await provider.embedContent(content);

    await vectorEmbeddingRepository.upsertEmbedding({
      projectId,
      entityType: 'EVIDENCE',
      entityId: doc.checksum_sha256,
      content: content.slice(0, 1000),
      embedding,
      metadata: {
        fileName: doc.file_name,
        type: doc.type,
        confidenceScore: doc.confidence_score,
        verificationStatus: doc.verification_status,
      },
    });
  }

  /**
   * Deletes an embedding when source record is removed or superseded.
   */
  async deleteEmbedding(
    projectId: string,
    entityType: 'DECISION' | 'EVIDENCE',
    entityId: string
  ): Promise<boolean> {
    return vectorEmbeddingRepository.deleteByEntity(projectId, entityType, entityId);
  }

  /**
   * Syncs embeddings for all decisions and evidence within a project.
   */
  async syncProjectEmbeddings(projectId: string): Promise<{ decisions: number; evidence: number }> {
    const decisions = await prisma.decision.findMany({ where: { projectId }, select: { id: true } });
    let evidenceDocs: Array<{ checksum_sha256: string }> = [];
    if (isMongoConnected()) {
      evidenceDocs = await EvidenceDocumentModel.find({ project_id: projectId }, { checksum_sha256: 1 }).lean();
    }

    for (const d of decisions) {
      await this.indexDecision(projectId, d.id);
    }
    for (const e of evidenceDocs) {
      await this.indexEvidence(projectId, e.checksum_sha256);
    }

    return { decisions: decisions.length, evidence: evidenceDocs.length };
  }

  /**
   * Performs semantic vector retrieval scoped strictly to the project.
   * Returns relevant historical precedents and evidence snippets.
   */
  async retrieveRagContext(
    projectId: string,
    targetDecisionId: string,
    queryText: string,
    limit = 5
  ): Promise<RagContextBundle> {
    const provider = this.getProvider();
    const queryEmbedding = await provider.embedContent(queryText);

    // Retrieve similar decisions (excluding the target decision itself)
    const similarDecisions = await vectorEmbeddingRepository.searchSimilar({
      projectId,
      queryEmbedding,
      entityType: 'DECISION',
      limit: limit + 1,
      minSimilarity: 0.1,
    });

    const precedents: RagHistoricalPrecedent[] = similarDecisions
      .filter((r) => r.entityId !== targetDecisionId)
      .slice(0, limit)
      .map((r) => ({
        decisionId: r.entityId,
        code: (r.metadata?.code as string) || 'DEC-???',
        title: (r.metadata?.title as string) || 'Historical Precedent',
        similarity: Number(r.similarity.toFixed(4)),
        reasoningSnippet: PromptSanitizer.sanitizeText(r.content.slice(0, 300)),
      }));

    // Retrieve similar evidence snippets
    const similarEvidence = await vectorEmbeddingRepository.searchSimilar({
      projectId,
      queryEmbedding,
      entityType: 'EVIDENCE',
      limit,
      minSimilarity: 0.1,
    });

    const evidenceSnippets: RagEvidenceSnippet[] = similarEvidence.map((r) => ({
      evidenceId: r.entityId,
      checksumSha256: r.entityId,
      title: (r.metadata?.fileName as string) || 'Evidence Artifact',
      similarity: Number(r.similarity.toFixed(4)),
      summarySnippet: PromptSanitizer.sanitizeText(r.content.slice(0, 300)),
    }));

    return {
      targetDecisionId,
      precedents,
      evidenceSnippets,
    };
  }
}

export const ragPipelineService = new RagPipelineService();
export default ragPipelineService;
