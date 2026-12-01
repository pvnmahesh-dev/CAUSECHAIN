import prisma from '../config/database';
import { InvalidParameterError } from '../errors/validation.errors';

export const PGVECTOR_DIMENSION = 768;

export interface VectorEmbeddingRecord {
  id: string;
  projectId: string;
  entityType: 'DECISION' | 'EVIDENCE';
  entityId: string;
  content: string;
  similarity: number;
  metadata: Record<string, unknown>;
}

export interface UpsertEmbeddingInput {
  projectId: string;
  entityType: 'DECISION' | 'EVIDENCE';
  entityId: string;
  content: string;
  embedding: number[];
  metadata?: Record<string, unknown>;
}

export interface SearchSimilarInput {
  projectId: string;
  queryEmbedding: number[];
  entityType?: 'DECISION' | 'EVIDENCE';
  limit?: number;
  minSimilarity?: number;
}

/**
 * Validates a numerical embedding vector against strict pgvector constraints:
 * 1. Must be an actual array.
 * 2. Must not be empty.
 * 3. Must match the exact required dimension (768).
 * 4. Every element must be a finite JavaScript number (rejects NaN, Infinity, -Infinity, strings, null, undefined).
 *
 * Returns the validated serialized pgvector textual representation: `[x1,x2,...,x768]`.
 */
export function validateAndSerializeEmbedding(
  embedding: unknown,
  paramName = 'embedding',
  expectedDimension: number = PGVECTOR_DIMENSION
): string {
  if (!Array.isArray(embedding)) {
    throw new InvalidParameterError(
      paramName,
      `Parameter '${paramName}' must be a numeric array. Received: ${typeof embedding}`
    );
  }

  if (embedding.length === 0) {
    throw new InvalidParameterError(
      paramName,
      `Parameter '${paramName}' must not be empty.`
    );
  }

  if (embedding.length !== expectedDimension) {
    throw new InvalidParameterError(
      paramName,
      `Parameter '${paramName}' has invalid dimension ${embedding.length}. Expected exact dimension ${expectedDimension}.`
    );
  }

  for (let i = 0; i < embedding.length; i++) {
    const val = embedding[i];
    if (typeof val !== 'number' || !Number.isFinite(val)) {
      throw new InvalidParameterError(
        paramName,
        `Parameter '${paramName}' element at index ${i} is not a finite number. Received: ${String(val)}`
      );
    }
  }

  return `[${embedding.join(',')}]`;
}

export class VectorEmbeddingRepository {
  /**
   * Upsert a vector embedding record for a decision or evidence artifact.
   * Strictly scopes to the specified project.
   */
  async upsertEmbedding(input: UpsertEmbeddingInput): Promise<void> {
    const { projectId, entityType, entityId, content, embedding, metadata = {} } = input;
    const vectorString = validateAndSerializeEmbedding(embedding, 'embedding', PGVECTOR_DIMENSION);
    const metadataString = JSON.stringify(metadata);

    await prisma.$executeRawUnsafe(
      `
      INSERT INTO vector_embeddings (
        project_id,
        entity_type,
        entity_id,
        content,
        embedding,
        metadata,
        created_at,
        updated_at
      )
      VALUES (
        $1::uuid,
        $2,
        $3,
        $4,
        $5::vector,
        $6::jsonb,
        NOW(),
        NOW()
      )
      ON CONFLICT (project_id, entity_type, entity_id)
      DO UPDATE SET
        content = EXCLUDED.content,
        embedding = EXCLUDED.embedding,
        metadata = EXCLUDED.metadata,
        updated_at = NOW();
      `,
      projectId,
      entityType,
      entityId,
      content,
      vectorString,
      metadataString
    );
  }

  /**
   * Search for similar embeddings using cosine distance (<=>).
   * Strict project boundary isolation is always enforced.
   */
  async searchSimilar(input: SearchSimilarInput): Promise<VectorEmbeddingRecord[]> {
    const {
      projectId,
      queryEmbedding,
      entityType,
      limit = 5,
      minSimilarity = 0.0,
    } = input;

    const vectorString = validateAndSerializeEmbedding(queryEmbedding, 'queryEmbedding', PGVECTOR_DIMENSION);

    type RawRow = {
      id: string;
      projectId: string;
      entityType: 'DECISION' | 'EVIDENCE';
      entityId: string;
      content: string;
      metadata: Record<string, unknown> | null;
      similarity: number;
    };

    const rows = await prisma.$queryRawUnsafe<RawRow[]>(
      `
      SELECT
        id,
        project_id AS "projectId",
        entity_type AS "entityType",
        entity_id AS "entityId",
        content,
        metadata,
        (1.0 - (embedding <=> $2::vector)) AS similarity
      FROM vector_embeddings
      WHERE project_id = $1::uuid
        AND ($3::text IS NULL OR entity_type = $3)
        AND (1.0 - (embedding <=> $2::vector)) >= $4::float8
      ORDER BY embedding <=> $2::vector ASC
      LIMIT $5::int;
      `,
      projectId,
      vectorString,
      entityType || null,
      minSimilarity,
      limit
    );

    return rows.map((r) => ({
      ...r,
      metadata: r.metadata || {},
      similarity: Number(r.similarity),
    }));
  }

  /**
   * Delete an embedding record by entity within project.
   */
  async deleteByEntity(
    projectId: string,
    entityType: 'DECISION' | 'EVIDENCE',
    entityId: string
  ): Promise<boolean> {
    const count = await prisma.$executeRawUnsafe(
      `DELETE FROM vector_embeddings WHERE project_id = $1::uuid AND entity_type = $2 AND entity_id = $3`,
      projectId,
      entityType,
      entityId
    );
    return count > 0;
  }

  /**
   * Count total embeddings for a project.
   */
  async countByProject(projectId: string): Promise<number> {
    type CountRow = { count: bigint | number };
    const rows = await prisma.$queryRawUnsafe<CountRow[]>(
      `SELECT COUNT(*)::int AS count FROM vector_embeddings WHERE project_id = $1::uuid`,
      projectId
    );
    return Number(rows[0]?.count || 0);
  }

  /**
   * Purge all embeddings for a project.
   */
  async deleteByProject(projectId: string): Promise<number> {
    return prisma.$executeRawUnsafe(
      `DELETE FROM vector_embeddings WHERE project_id = $1::uuid`,
      projectId
    );
  }
}

export const vectorEmbeddingRepository = new VectorEmbeddingRepository();
export default vectorEmbeddingRepository;
