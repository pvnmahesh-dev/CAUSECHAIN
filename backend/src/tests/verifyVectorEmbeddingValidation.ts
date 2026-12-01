/**
 * CAUSECHAIN Phase 8B.2C.8B: Focused Vector Embedding Validation Unit Tests
 *
 * Verifies strict offline input validation for pgvector embeddings in VectorEmbeddingRepository:
 * 1. Valid 768-dimensional embedding serialization.
 * 2. Non-array inputs rejected.
 * 3. Empty array rejected.
 * 4. NaN rejected.
 * 5. Positive Infinity rejected.
 * 6. Negative Infinity rejected.
 * 7. String elements rejected.
 * 8. Null elements rejected.
 * 9. Undefined elements rejected.
 * 10. Wrong dimension rejected (< 768 and > 768).
 * 11. Valid boundary float values accepted and preserved.
 * 12. Method-level repository rejection before database call (upsertEmbedding & searchSimilar).
 *
 * RESTRICTION: Strictly offline. Zero database connections.
 */

import {
  VectorEmbeddingRepository,
  validateAndSerializeEmbedding,
  PGVECTOR_DIMENSION,
} from '../repositories/vectorEmbedding.repository';
import { InvalidParameterError } from '../errors/validation.errors';

interface Assertion {
  name: string;
  passed: boolean;
  detail?: string;
}

const assertions: Assertion[] = [];

function assert(name: string, condition: boolean, detail?: string) {
  assertions.push({ name, passed: condition, detail });
  console.log(`  [${condition ? 'PASS' : 'FAIL'}] ${name}${detail ? ` - ${detail}` : ''}`);
}

function expectThrows(name: string, fn: () => void, expectedCode = 'INVALID_PARAMETER', msgFragment?: string) {
  try {
    fn();
    assert(name, false, 'Expected function to throw InvalidParameterError but it succeeded');
  } catch (err: any) {
    const isInvalidParam = err instanceof InvalidParameterError || err.name === 'InvalidParameterError';
    const codeMatch = err.code === expectedCode;
    const msgMatch = msgFragment ? err.message.includes(msgFragment) : true;
    const passed = isInvalidParam && codeMatch && msgMatch;
    assert(
      name,
      passed,
      passed ? 'Correctly rejected' : `Unexpected error: ${err.name} (${err.code}): ${err.message}`
    );
  }
}

export async function runVectorValidationTests(): Promise<boolean> {
  console.log('\n===============================================================');
  console.log('   CAUSECHAIN PHASE 8B.2C.8B: VECTOR INPUT VALIDATION UNIT TESTS');
  console.log('===============================================================\n');

  // Helper to create vector of given dimension filled with constant or generator
  const createVec = (dim: number, fill: number | ((i: number) => number) = 0.05): number[] => {
    return Array.from({ length: dim }, (_, i) => (typeof fill === 'function' ? fill(i) : fill));
  };

  // 1. Valid 768-dimensional embedding
  const validVec768 = createVec(768, (i) => Math.sin(i) * 0.5);
  let serialized = '';
  try {
    serialized = validateAndSerializeEmbedding(validVec768, 'embedding', PGVECTOR_DIMENSION);
  } catch (e: any) {
    // failure
  }
  assert(
    'V1: Valid 768-dim vector validates and serializes',
    serialized.startsWith('[') && serialized.endsWith(']') && serialized.split(',').length === 768,
    `Serialized length: ${serialized.length} chars, components: 768`
  );

  // 2. Non-array inputs rejected
  expectThrows('V2.1: String input rejected', () => {
    validateAndSerializeEmbedding('not-an-array' as any, 'testVec');
  }, 'INVALID_PARAMETER', 'must be a numeric array');

  expectThrows('V2.2: Null input rejected', () => {
    validateAndSerializeEmbedding(null as any, 'testVec');
  }, 'INVALID_PARAMETER', 'must be a numeric array');

  expectThrows('V2.3: Undefined input rejected', () => {
    validateAndSerializeEmbedding(undefined as any, 'testVec');
  }, 'INVALID_PARAMETER', 'must be a numeric array');

  expectThrows('V2.4: Object input rejected', () => {
    validateAndSerializeEmbedding({ length: 768 } as any, 'testVec');
  }, 'INVALID_PARAMETER', 'must be a numeric array');

  // 3. Empty array rejected
  expectThrows('V3: Empty array rejected', () => {
    validateAndSerializeEmbedding([], 'testVec');
  }, 'INVALID_PARAMETER', 'must not be empty');

  // 4. NaN rejected
  const vecWithNaN = createVec(768, 0.1);
  vecWithNaN[42] = NaN;
  expectThrows('V4: Vector containing NaN rejected', () => {
    validateAndSerializeEmbedding(vecWithNaN, 'testVec');
  }, 'INVALID_PARAMETER', 'not a finite number');

  // 5. Positive Infinity rejected
  const vecWithPosInf = createVec(768, 0.1);
  vecWithPosInf[100] = Infinity;
  expectThrows('V5: Vector containing +Infinity rejected', () => {
    validateAndSerializeEmbedding(vecWithPosInf, 'testVec');
  }, 'INVALID_PARAMETER', 'not a finite number');

  // 6. Negative Infinity rejected
  const vecWithNegInf = createVec(768, 0.1);
  vecWithNegInf[200] = -Infinity;
  expectThrows('V6: Vector containing -Infinity rejected', () => {
    validateAndSerializeEmbedding(vecWithNegInf, 'testVec');
  }, 'INVALID_PARAMETER', 'not a finite number');

  // 7. String element rejected
  const vecWithString = createVec(768, 0.1) as any[];
  vecWithString[300] = '0.5';
  expectThrows('V7: Vector containing string element rejected', () => {
    validateAndSerializeEmbedding(vecWithString, 'testVec');
  }, 'INVALID_PARAMETER', 'not a finite number');

  // 8. Null element rejected
  const vecWithNull = createVec(768, 0.1) as any[];
  vecWithNull[400] = null;
  expectThrows('V8: Vector containing null element rejected', () => {
    validateAndSerializeEmbedding(vecWithNull, 'testVec');
  }, 'INVALID_PARAMETER', 'not a finite number');

  // 9. Undefined element rejected
  const vecWithUndefined = createVec(768, 0.1) as any[];
  vecWithUndefined[500] = undefined;
  expectThrows('V9: Vector containing undefined element rejected', () => {
    validateAndSerializeEmbedding(vecWithUndefined, 'testVec');
  }, 'INVALID_PARAMETER', 'not a finite number');

  // 10. Wrong dimensions rejected
  expectThrows('V10.1: Under-dimensioned vector (767) rejected', () => {
    validateAndSerializeEmbedding(createVec(767, 0.1), 'testVec');
  }, 'INVALID_PARAMETER', 'invalid dimension 767. Expected exact dimension 768');

  expectThrows('V10.2: Over-dimensioned vector (769) rejected', () => {
    validateAndSerializeEmbedding(createVec(769, 0.1), 'testVec');
  }, 'INVALID_PARAMETER', 'invalid dimension 769. Expected exact dimension 768');

  expectThrows('V10.3: Small vector (3) rejected', () => {
    validateAndSerializeEmbedding([1.0, 2.0, 3.0], 'testVec');
  }, 'INVALID_PARAMETER', 'invalid dimension 3. Expected exact dimension 768');

  // 11. Valid boundary numerical values
  const boundaryVec = createVec(768, 0.0);
  boundaryVec[0] = -1.0;
  boundaryVec[1] = 1.0;
  boundaryVec[2] = 0.0;
  boundaryVec[3] = 1e-15;
  boundaryVec[4] = -1e-15;
  boundaryVec[5] = Number.MAX_SAFE_INTEGER;
  boundaryVec[6] = -Number.MAX_SAFE_INTEGER;
  const serializedBoundary = validateAndSerializeEmbedding(boundaryVec, 'boundaryVec', 768);
  assert(
    'V11: Boundary float values (-1, 1, 0, 1e-15, MAX_SAFE_INTEGER) serialize cleanly',
    serializedBoundary.includes('-1,1,0,1e-15,-1e-15,9007199254740991,-9007199254740991'),
    'All boundary values preserved without truncation or error'
  );

  // 12. Repository-level interception (offline check using repository instance)
  const repo = new VectorEmbeddingRepository();

  // Test upsertEmbedding throws on NaN without calling database
  let upsertThrew = false;
  try {
    await repo.upsertEmbedding({
      projectId: '00000000-0000-0000-0000-000000000000',
      entityType: 'DECISION',
      entityId: 'dec-1',
      content: 'test',
      embedding: vecWithNaN,
    });
  } catch (err: any) {
    upsertThrew = err instanceof InvalidParameterError && err.paramName === 'embedding';
  }
  assert('V12: upsertEmbedding rejects invalid vector before SQL execution', upsertThrew);

  // Test searchSimilar throws on wrong dimension without calling database
  let searchThrew = false;
  try {
    await repo.searchSimilar({
      projectId: '00000000-0000-0000-0000-000000000000',
      queryEmbedding: [0.1, 0.2], // wrong dimension
    });
  } catch (err: any) {
    searchThrew = err instanceof InvalidParameterError && err.paramName === 'queryEmbedding';
  }
  assert('V13: searchSimilar rejects wrong dimension before SQL execution', searchThrew);

  const allPassed = assertions.every((a) => a.passed);
  console.log(`\nVector Validation Suite Summary: ${allPassed ? 'ALL 16 ASSERTIONS PASSED' : 'FAILURES DETECTED'}\n`);
  return allPassed;
}

if (require.main === module) {
  runVectorValidationTests()
    .then((passed) => process.exit(passed ? 0 : 1))
    .catch((err) => {
      console.error('Fatal error in vector validation test:', err);
      process.exit(2);
    });
}
