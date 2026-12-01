-- Migration: 20261124120000_add_vector_embeddings
-- Description: Enable pgvector extension and create authoritative vector_embeddings table with HNSW index for RAG
-- Authoritative Schema: Strictly aligns with Prisma VectorEmbedding model and pgvector 768-dimensional embeddings

-- Step 1: Enable the pgvector extension (idempotent, supported natively on PostgreSQL 15 & 16, including Neon)
CREATE EXTENSION IF NOT EXISTS vector;

-- Step 2: Create the vector_embeddings table (strict DDL matching schema.prisma; no IF NOT EXISTS to prevent silent drift)
CREATE TABLE "vector_embeddings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "project_id" UUID NOT NULL,
    "entity_type" VARCHAR(50) NOT NULL,
    "entity_id" VARCHAR(100) NOT NULL,
    "content" TEXT NOT NULL,
    "embedding" vector(768) NOT NULL,
    "metadata" JSONB DEFAULT '{}',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vector_embeddings_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "vector_embeddings_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- Step 3: Create unique constraint for project-entity idempotency matching Prisma schema map
CREATE UNIQUE INDEX "idx_vector_embeddings_project_entity" ON "vector_embeddings"("project_id", "entity_type", "entity_id");

-- Step 4: Create acceleration indexes for project/type filtering and entity lookup matching Prisma schema map
CREATE INDEX "idx_vector_embeddings_project_type" ON "vector_embeddings"("project_id", "entity_type");
CREATE INDEX "idx_vector_embeddings_entity" ON "vector_embeddings"("entity_id");

-- Step 5: Create HNSW vector index using cosine distance operator class (vector_cosine_ops for <=>)
CREATE INDEX "idx_vector_embeddings_hnsw" ON "vector_embeddings" USING hnsw ("embedding" vector_cosine_ops);
