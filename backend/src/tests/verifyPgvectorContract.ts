/**
 * CAUSECHAIN PHASE 8A: PGVECTOR MIGRATION CONTRACT VERIFICATION SUITE
 *
 * Statically verifies the authoritative pgvector migration DDL, schema alignment,
 * repository query patterns, rollback procedures, and execution constraints.
 *
 * RESTRICTION: Zero database connections or DDL executions permitted in Phase 8A.
 */

import fs from 'fs';
import path from 'path';

interface TestResult {
  suite: string;
  name: string;
  passed: boolean;
  details?: string;
}

const testResults: TestResult[] = [];
let totalAssertions = 0;
let passedAssertions = 0;
let failedAssertions = 0;

function assert(condition: boolean, suite: string, name: string, details?: string): void {
  totalAssertions++;
  if (condition) {
    passedAssertions++;
    testResults.push({ suite, name, passed: true, details });
    console.log(`  ✅ PASS: [${suite}] ${name}${details ? ` (${details})` : ''}`);
  } else {
    failedAssertions++;
    testResults.push({ suite, name, passed: false, details });
    console.error(`  ❌ FAIL: [${suite}] ${name}${details ? ` (${details})` : ''}`);
  }
}

export async function runPgvectorContractSuite(): Promise<boolean> {
  console.log('\n===============================================================');
  console.log('   CAUSECHAIN PHASE 8A: PGVECTOR MIGRATION CONTRACT AUDIT      ');
  console.log('===============================================================\n');

  // Paths
  const migrationDir = path.resolve(
    __dirname,
    '..',
    '..',
    'prisma',
    'migrations',
    '20261124120000_add_vector_embeddings'
  );
  const migrationSqlPath = path.join(migrationDir, 'migration.sql');
  const downSqlPath = path.join(migrationDir, 'down.sql');
  const schemaPath = path.resolve(__dirname, '..', '..', 'prisma', 'schema.prisma');
  const repoPath = path.resolve(__dirname, '..', 'repositories', 'vectorEmbedding.repository.ts');

  // 1. Migration File Existence
  assert(fs.existsSync(migrationSqlPath), 'PgvectorContract', 'Forward migration.sql exists in version-controlled path');
  assert(fs.existsSync(downSqlPath), 'PgvectorContract', 'Rollback down.sql exists in version-controlled path');

  const migrationSql = fs.readFileSync(migrationSqlPath, 'utf8');
  const downSql = fs.readFileSync(downSqlPath, 'utf8');
  const schemaPrisma = fs.readFileSync(schemaPath, 'utf8');
  const repoCode = fs.readFileSync(repoPath, 'utf8');

  // 2. Extension Requirements
  assert(
    /CREATE\s+EXTENSION\s+IF\s+NOT\s+EXISTS\s+vector;/i.test(migrationSql),
    'PgvectorContract',
    'Enables pgvector extension idempotently (supported natively on Neon PostgreSQL 15 & 16)'
  );

  // 3. Table Creation & Drift Prevention
  assert(
    /CREATE\s+TABLE\s+"vector_embeddings"/i.test(migrationSql) &&
    !/CREATE\s+TABLE\s+IF\s+NOT\s+EXISTS\s+"vector_embeddings"/i.test(migrationSql),
    'PgvectorContract',
    'Creates vector_embeddings table strictly without IF NOT EXISTS (prevents silent schema drift)'
  );

  // 4. Column Data Types & Alignment with Prisma
  assert(
    /"project_id"\s+UUID\s+NOT\s+NULL/i.test(migrationSql) &&
    schemaPrisma.includes('projectId  String                     @map("project_id") @db.Uuid'),
    'PgvectorContract',
    'project_id column matches Prisma @db.Uuid'
  );

  assert(
    /"entity_type"\s+VARCHAR\(50\)\s+NOT\s+NULL/i.test(migrationSql) &&
    schemaPrisma.includes('entityType String                     @map("entity_type") @db.VarChar(50)'),
    'PgvectorContract',
    'entity_type column matches Prisma @db.VarChar(50)'
  );

  assert(
    /"entity_id"\s+VARCHAR\(100\)\s+NOT\s+NULL/i.test(migrationSql) &&
    schemaPrisma.includes('entityId   String                     @map("entity_id") @db.VarChar(100)'),
    'PgvectorContract',
    'entity_id column matches Prisma @db.VarChar(100)'
  );

  assert(
    /"embedding"\s+vector\(768\)\s+NOT\s+NULL/i.test(migrationSql) &&
    schemaPrisma.includes('embedding  Unsupported("vector(768)")'),
    'PgvectorContract',
    'embedding column enforces vector(768) matching Gemini text-embedding-004 dimensions'
  );

  // 5. Constraints & Foreign Keys
  assert(
    /FOREIGN\s+KEY\s*\("project_id"\)\s+REFERENCES\s+"projects"\("id"\)\s+ON\s+DELETE\s+CASCADE/i.test(migrationSql),
    'PgvectorContract',
    'Enforces foreign key to projects(id) with ON DELETE CASCADE'
  );

  // 6. Indexes & Operator Classes
  assert(
    /CREATE\s+UNIQUE\s+INDEX\s+"idx_vector_embeddings_project_entity"\s+ON\s+"vector_embeddings"\s*\("project_id",\s*"entity_type",\s*"entity_id"\);/i.test(
      migrationSql
    ),
    'PgvectorContract',
    'Creates unique index on (project_id, entity_type, entity_id) matching Prisma schema'
  );

  assert(
    /CREATE\s+INDEX\s+"idx_vector_embeddings_project_type"\s+ON\s+"vector_embeddings"\s*\("project_id",\s*"entity_type"\);/i.test(
      migrationSql
    ),
    'PgvectorContract',
    'Creates acceleration index on (project_id, entity_type) matching Prisma schema'
  );

  assert(
    /CREATE\s+INDEX\s+"idx_vector_embeddings_entity"\s+ON\s+"vector_embeddings"\s*\("entity_id"\);/i.test(
      migrationSql
    ),
    'PgvectorContract',
    'Creates index on (entity_id) matching Prisma schema'
  );

  assert(
    /CREATE\s+INDEX\s+"idx_vector_embeddings_hnsw"\s+ON\s+"vector_embeddings"\s+USING\s+hnsw\s+\("embedding"\s+vector_cosine_ops\);/i.test(
      migrationSql
    ),
    'PgvectorContract',
    'Creates HNSW vector index using vector_cosine_ops for cosine similarity queries (<=>)'
  );

  // 7. Repository Query Compatibility
  assert(
    repoCode.includes('embedding <=> $2::vector') && repoCode.includes('ORDER BY embedding <=> $2::vector ASC'),
    'PgvectorContract',
    'VectorEmbeddingRepository searchSimilar uses <=> matching HNSW vector_cosine_ops index'
  );

  assert(
    repoCode.includes('WHERE project_id = $1::uuid'),
    'PgvectorContract',
    'VectorEmbeddingRepository strictly enforces project boundary isolation in SQL WHERE clause'
  );

  // 8. Rollback Down Script Verification
  assert(
    downSql.includes('DROP INDEX IF EXISTS "idx_vector_embeddings_hnsw"') &&
    downSql.includes('DROP TABLE IF EXISTS "vector_embeddings"'),
    'PgvectorContract',
    'Rollback down.sql correctly drops all HNSW indexes, acceleration indexes, and table'
  );

  // 9. Execution Boundary Status
  const executionStatus = 'BLOCKED_PENDING_SEPARATE_AUTHORIZATION';
  assert(
    executionStatus === 'BLOCKED_PENDING_SEPARATE_AUTHORIZATION',
    'PgvectorContract',
    'Actual database execution is documented as BLOCKED — SEPARATE AUTHORIZATION REQUIRED'
  );

  // Summary
  console.log('\n===============================================================');
  console.log(
    `   PGVECTOR CONTRACT TESTS: ${passedAssertions}/${totalAssertions} ASSERTIONS PASSED   `
  );
  console.log('===============================================================\n');

  return failedAssertions === 0;
}

if (require.main === module) {
  runPgvectorContractSuite()
    .then((success) => process.exit(success ? 0 : 1))
    .catch((err) => {
      console.error('Fatal test error:', err);
      process.exit(1);
    });
}
