-- Down Migration: 20261124120000_add_vector_embeddings
-- Rolls back vector_embeddings table and indexes
DROP INDEX IF EXISTS "idx_vector_embeddings_hnsw";
DROP INDEX IF EXISTS "idx_vector_embeddings_entity";
DROP INDEX IF EXISTS "idx_vector_embeddings_project_type";
DROP INDEX IF EXISTS "idx_vector_embeddings_project_entity";
DROP TABLE IF EXISTS "vector_embeddings";
-- Note: DROP EXTENSION IF EXISTS vector is omitted to preserve extension state across migrations.
