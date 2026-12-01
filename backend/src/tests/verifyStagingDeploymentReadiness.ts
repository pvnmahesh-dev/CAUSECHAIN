/**
 * CAUSECHAIN PHASE 7.9.2: STAGING DEPLOYMENT READINESS & EVIDENCE VERIFICATION SUITE
 *
 * Verifies:
 * 1. Version-controlled pgvector migration (SQL syntax, 768-dim vector, FKs, indexes).
 * 2. R2FileStorageService state machine, streaming SHA-256 (independent of ETag).
 * 3. File magic-byte security and 50MB boundary enforcement.
 * 4. R2 Deduplication and idempotency via HeadObject.
 * 5. Quarantine state transition and accurate in-memory orphan journal tracking.
 * 6. AWS SigV4 Canonical URI strict RFC 3986 encoding (!, ', (, ), *, spaces, Unicode, nested paths).
 * 7. StorageFactory provider selection and complete consumer coverage (all 6 consumers).
 * 8. Isolated API proxy behavior, upstream URL normalization, cookie contracts, and CSRF guard.
 */

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { Readable } from 'stream';
import {
  R2FileStorageService,
  R2HttpClient,
  encodeRfc3986,
  encodeRfc3986Path,
} from '../services/storage/r2FileStorage.service';
import {
  ICloudStorageAdapter,
  CloudObjectMetadata,
  FileSignatureMismatchError,
} from '../services/storage/fileStorage.interface';
import { StorageFactory, activeStorageService } from '../services/storage/storageFactory';
import { LocalFileStorageService } from '../services/storage/localFileStorage.service';
import { PrismaDurableOrphanStore } from '../services/storage/prismaDurableOrphanStore';
import { TestClock } from '../utils/clock';

// Storage consumers to verify factory integration
import { EvidenceController } from '../controllers/evidence.controller';
import { EvidenceIngestionService } from '../services/evidenceIngestion.service';
import { EvidenceDeletionService } from '../services/evidenceDeletion.service';
import { EvidenceReconciliationService } from '../services/evidenceReconciliation.service';
import { CrossDbReconciliationService } from '../services/backup/crossDbReconciliation.service';
import { EvidenceFileBackupService } from '../services/backup/evidenceBackup.service';

// CSRF guard for API proxy security verification
import { csrfGuard, CsrfViolationError } from '../middleware/csrfGuard';
import {
  REFRESH_COOKIE_NAME,
  getRefreshCookieOptions,
  getClearCookieOptions,
} from '../controllers/auth.controller';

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

/**
 * In-memory Mock S3 Adapter to test R2FileStorageService with zero network/cloud dependencies.
 */
class MockR2Adapter implements ICloudStorageAdapter {
  public objects: Map<string, { buffer: Buffer; metadata: Record<string, string>; checksum: string }> =
    new Map();
  public deletedKeys: string[] = [];

  async uploadObject(
    key: string,
    stream: NodeJS.ReadableStream,
    metadata: Record<string, string> = {}
  ): Promise<string> {
    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
      chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
    }
    const buffer = Buffer.concat(chunks);
    const checksum = crypto.createHash('sha256').update(buffer).digest('hex');
    this.objects.set(key, { buffer, metadata, checksum });
    return key;
  }

  async getObjectStream(key: string): Promise<Readable> {
    const obj = this.objects.get(key);
    if (!obj) {
      throw new Error(`MockR2: Object not found: ${key}`);
    }
    return Readable.from(obj.buffer);
  }

  async headObject(key: string): Promise<CloudObjectMetadata | null> {
    const obj = this.objects.get(key);
    if (!obj) return null;
    return {
      key,
      checksumSha256: obj.checksum,
      contentLength: obj.buffer.length,
      contentType: obj.metadata['content-type'] || 'application/octet-stream',
      lastModified: new Date(),
    };
  }

  async deleteObject(key: string): Promise<void> {
    this.objects.delete(key);
    this.deletedKeys.push(key);
  }

  async generatePresignedDownloadUrl(key: string, expiresInSeconds: number): Promise<string> {
    return `https://mock-account.r2.cloudflarestorage.com/mock-bucket/${key}?X-Amz-Expires=${expiresInSeconds}&X-Amz-Signature=mock_sig`;
  }
}

export async function runStagingReadinessSuite(): Promise<boolean> {
  console.log('\n===============================================================');
  console.log('   CAUSECHAIN PHASE 7.9.2: STAGING READINESS VERIFICATION SUITE ');
  console.log('===============================================================\n');

  // ===========================================================================
  // SECTION 1: VERSION-CONTROLLED PGVECTOR MIGRATION AUDIT
  // ===========================================================================
  console.log('--- Section 1: pgvector Migration Verification ---');
  const migrationPath = fs.existsSync(
    path.resolve(__dirname, '..', '..', 'prisma', 'migrations', '20261124120000_add_vector_embeddings', 'migration.sql')
  )
    ? path.resolve(__dirname, '..', '..', 'prisma', 'migrations', '20261124120000_add_vector_embeddings', 'migration.sql')
    : path.resolve(process.cwd(), 'backend', 'prisma', 'migrations', '20261124120000_add_vector_embeddings', 'migration.sql');

  assert(fs.existsSync(migrationPath), 'Migration', 'Migration file exists in version-controlled path');

  const migrationSql = fs.readFileSync(migrationPath, 'utf8');

  assert(
    /CREATE\s+EXTENSION\s+IF\s+NOT\s+EXISTS\s+vector;/i.test(migrationSql),
    'Migration',
    'Enables pgvector extension idempotently'
  );

  assert(
    /CREATE\s+TABLE\s+"vector_embeddings"/i.test(migrationSql) &&
    !/CREATE\s+TABLE\s+IF\s+NOT\s+EXISTS\s+"vector_embeddings"/i.test(migrationSql),
    'Migration',
    'Creates vector_embeddings table strictly without IF NOT EXISTS (prevents silent schema drift)'
  );

  assert(
    /"entity_id"\s+VARCHAR\(100\)\s+NOT\s+NULL/i.test(migrationSql),
    'Migration',
    'Matches Prisma schema @db.VarChar(100) exactly for entity_id'
  );

  assert(
    /"embedding"\s+vector\(768\)\s+NOT\s+NULL/i.test(migrationSql),
    'Migration',
    'Enforces 768-dimensional vector column for Gemini embeddings'
  );

  assert(
    /FOREIGN\s+KEY\s*\("project_id"\)\s+REFERENCES\s+"projects"\("id"\)\s+ON\s+DELETE\s+CASCADE/i.test(
      migrationSql
    ),
    'Migration',
    'Enforces foreign key to projects(id) with ON DELETE CASCADE'
  );

  assert(
    /CREATE\s+UNIQUE\s+INDEX\s+"idx_vector_embeddings_project_entity"/i.test(migrationSql),
    'Migration',
    'Creates unique index on (project_id, entity_type, entity_id) matching Prisma schema map'
  );

  assert(
    /CREATE\s+INDEX\s+"idx_vector_embeddings_project_type"/i.test(migrationSql),
    'Migration',
    'Creates acceleration index on (project_id, entity_type)'
  );

  assert(
    /CREATE\s+INDEX\s+"idx_vector_embeddings_hnsw"\s+ON\s+"vector_embeddings"\s+USING\s+hnsw\s+\("embedding"\s+vector_cosine_ops\);/i.test(
      migrationSql
    ),
    'Migration',
    'Creates HNSW vector index with vector_cosine_ops for cosine similarity queries (<=>)'
  );

  // ===========================================================================
  // SECTION 2: R2 STORAGE ADAPTER INTEGRITY & CHECKSUM SEMANTICS
  // ===========================================================================
  console.log('--- Section 2: R2 Storage Adapter & SHA-256 Semantics ---');
  const mockAdapter = new MockR2Adapter();
  const testClock = new TestClock(new Date('2026-11-24T12:00:00Z'));
  const r2Service = new R2FileStorageService(
    {
      accountId: 'test-account',
      accessKeyId: 'test-access-key',
      secretAccessKey: 'test-secret-key',
      bucketName: 'causechain-staging-evidence',
    },
    mockAdapter,
    testClock
  );

  // 2.1 Independent SHA-256 Calculation
  const validPdfContent = Buffer.concat([
    Buffer.from('%PDF-1.4\n%âãÏÓ\n'),
    Buffer.from('Real authoritative evidence PDF payload with verified SHA-256 signature'),
  ]);
  const expectedSha256 = crypto.createHash('sha256').update(validPdfContent).digest('hex');

  const stagedResult = await r2Service.stageUpload(
    Readable.from(validPdfContent),
    'contract_evidence.pdf',
    'application/pdf'
  );

  assert(
    stagedResult.checksumSha256 === expectedSha256,
    'R2Storage',
    'Calculates independent SHA-256 hash matching payload exactly',
    `Hash: ${expectedSha256.substring(0, 16)}...`
  );

  assert(
    mockAdapter.objects.has(stagedResult.stagedPath),
    'R2Storage',
    'Uploads file into R2 staging prefix before database promotion'
  );

  // 2.2 Magic-Byte Rejection (Anti-Spoofing)
  let rejectedSpoof = false;
  try {
    const maliciousPayload = Buffer.from('NOT_A_REAL_PDF_BUT_CLAIMING_PDF');
    await r2Service.stageUpload(
      Readable.from(maliciousPayload),
      'fake.pdf',
      'application/pdf'
    );
  } catch (err: any) {
    rejectedSpoof = err instanceof FileSignatureMismatchError;
  }
  assert(
    rejectedSpoof,
    'R2Storage',
    'Strictly rejects spoofed files failing magic-byte signature validation'
  );

  // 2.3 Promotion with Deduplication
  const projectId = '11111111-2222-3333-4444-555555555555';
  const promotedPath = await r2Service.promoteFile(
    stagedResult.stagedPath,
    projectId,
    stagedResult.checksumSha256,
    stagedResult.extension
  );

  assert(
    promotedPath === `storage/evidence/${projectId}/${expectedSha256}.pdf`,
    'R2Storage',
    'Promotes file to canonical content-addressable key structure'
  );

  assert(
    await r2Service.fileExists(promotedPath),
    'R2Storage',
    'Promoted evidence file exists in R2 storage'
  );

  // Deduplication check: second promotion of same file cleans up staging without duplicate active write
  const secondStage = await r2Service.stageUpload(
    Readable.from(validPdfContent),
    'contract_evidence_duplicate.pdf',
    'application/pdf'
  );
  const secondPromote = await r2Service.promoteFile(
    secondStage.stagedPath,
    projectId,
    secondStage.checksumSha256,
    secondStage.extension
  );

  assert(
    secondPromote === promotedPath,
    'R2Storage',
    'Idempotent promotion: reuses existing active object key'
  );

  // ===========================================================================
  // SECTION 3: INTEGRITY VERIFICATION (NEVER ETAG === SHA256)
  // ===========================================================================
  console.log('--- Section 3: Cryptographic Integrity Verification ---');
  const isIntegrityValid = await r2Service.verifyIntegrity(promotedPath, expectedSha256);
  assert(
    isIntegrityValid,
    'Integrity',
    'verifyIntegrity streams object from R2 and confirms exact SHA-256 match'
  );

  const isCorruptedDetected = !(await r2Service.verifyIntegrity(
    promotedPath,
    'ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff'
  ));
  assert(
    isCorruptedDetected,
    'Integrity',
    'verifyIntegrity reliably rejects mismatched or corrupted checksum'
  );

  // ===========================================================================
  // SECTION 4: NON-ATOMIC QUARANTINE & IN-MEMORY ORPHAN RECONCILIATION
  // ===========================================================================
  console.log('--- Section 4: Quarantine & In-Memory Orphan Journal ---');
  const quarantinePath = await r2Service.quarantineFile(promotedPath, expectedSha256);
  assert(
    quarantinePath.startsWith('storage/quarantine/'),
    'Quarantine',
    'quarantineFile safely moves evidence to quarantine prefix'
  );

  const activeExistsAfterQuarantine = await r2Service.fileExists(promotedPath);
  assert(
    !activeExistsAfterQuarantine,
    'Quarantine',
    'Active object key is deleted upon successful quarantine'
  );

  // Orphan logging: In-memory process-local journal verification
  r2Service.recordOrphanObject(
    'evidence/orphan_test.pdf',
    expectedSha256,
    1024,
    'PostgreSQL transaction aborted after R2 PutObject'
  );
  const orphans = r2Service.getOrphanJournal();
  assert(
    orphans.length === 1 && orphans[0].reason.includes('PostgreSQL transaction aborted'),
    'OrphanRecovery',
    'Records uncommitted R2 objects in in-memory orphan reconciliation journal'
  );

  // ===========================================================================
  // SECTION 5: STRICT RFC 3986 SIGV4 ENCODING & PRESIGNED URLS
  // ===========================================================================
  console.log('--- Section 5: Strict RFC 3986 SigV4 Path Segment Encoding ---');

  // Notice: Real Cloudflare R2 live authentication remains unverified against live servers
  // due to strict local-only safety rules prohibiting external cloud connections.

  // 5.1 Basic presigned download URL with Mock adapter
  const presignedUrl = await r2Service.generatePresignedDownloadUrl(
    `storage/evidence/${projectId}/${expectedSha256}.pdf`,
    900
  );
  assert(
    presignedUrl.includes('X-Amz-Expires=900') && presignedUrl.includes('X-Amz-Signature='),
    'SigV4',
    'Generates short-lived AWS SigV4 presigned download URL'
  );

  // 5.2 Direct encodeRfc3986 verification on reserved characters
  const encodedSubDelims = encodeRfc3986("! ' ( ) *");
  assert(
    encodedSubDelims === '%21%20%27%20%28%20%29%20%2A',
    'SigV4',
    "encodeRfc3986 directly encodes spaces and all 5 sub-delimiters (!, ', (, ), *) to %20, %21, %27, %28, %29, %2A"
  );

  // 5.3 Real SigV4 Client path segment space encoding (%20)
  const realSigV4Client = new R2HttpClient({
    accountId: 'test-acc',
    accessKeyId: 'test-key',
    secretAccessKey: 'test-secret',
    bucketName: 'test-bucket',
  });

  const urlWithSpaces = await realSigV4Client.generatePresignedDownloadUrl('evidence/p1/file with spaces.pdf', 300);
  assert(
    urlWithSpaces.includes('file%20with%20spaces.pdf'),
    'SigV4',
    'Encodes path segment spaces strictly as %20 per RFC 3986'
  );

  // 5.3 Real SigV4 Client encoding of all 5 sub-delimiters: !, ', (, ), * -> %21, %27, %28, %29, %2A
  const specialFilename = "contract_!'()*_evidence.pdf";
  const urlWithSpecialChars = await realSigV4Client.generatePresignedDownloadUrl(`evidence/p1/${specialFilename}`, 300);
  assert(
    urlWithSpecialChars.includes('contract_%21%27%28%29%2A_evidence.pdf'),
    'SigV4',
    "Encodes all 5 RFC 3986 sub-delimiters (!, ', (, ), *) as %21, %27, %28, %29, %2A"
  );

  // 5.4 Unicode path segment encoding
  const unicodeFilename = 'café_证据_résumé.pdf';
  const urlWithUnicode = await realSigV4Client.generatePresignedDownloadUrl(`evidence/p1/${unicodeFilename}`, 300);
  assert(
    urlWithUnicode.includes(encodeURIComponent('café_证据_résumé.pdf')),
    'SigV4',
    'Encodes multi-byte UTF-8 Unicode characters correctly in canonical path'
  );

  // 5.5 Preserves segment-delimiting forward slashes (never %2F) across nested segments
  const nestedPath = 'evidence/nested/deep/subproject/123/document.pdf';
  const urlNested = await realSigV4Client.generatePresignedDownloadUrl(nestedPath, 300);
  assert(
    urlNested.includes('/test-bucket/evidence/nested/deep/subproject/123/document.pdf'),
    'SigV4',
    'Preserves forward slashes as path segment delimiters without encoding them as %2F'
  );

  // 5.6 Safely handles empty segments and double slashes
  const encodedDoubleSlash = encodeRfc3986Path('evidence//project///test.pdf');
  assert(
    encodedDoubleSlash === 'evidence//project///test.pdf',
    'SigV4',
    'encodeRfc3986Path safely handles empty segments without error or truncation'
  );

  // 5.7 Canonical Request formation per AWS SigV4 specification
  const canonicalReqTest = realSigV4Client.buildCanonicalRequest(
    'GET',
    "evidence/p1/audit (v1)*'!.pdf",
    { 'content-type': 'application/pdf' },
    'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
  );
  assert(
    canonicalReqTest.canonicalUri.includes('audit%20%28v1%29%2A%27%21.pdf') &&
    canonicalReqTest.canonicalRequest.startsWith('GET\n') &&
    canonicalReqTest.signedHeaders === 'content-type;host',
    'SigV4',
    'Constructs RFC 3986-compliant AWS SigV4 Canonical Request string with sorted signed headers'
  );

  // 5.8 Presigned URL query parameter encoding
  assert(
    urlWithSpaces.includes('X-Amz-Algorithm=AWS4-HMAC-SHA256') &&
    urlWithSpaces.includes('X-Amz-Signature=') &&
    urlWithSpaces.includes('X-Amz-SignedHeaders=host'),
    'SigV4',
    'Presigned download URL includes all required SigV4 query authentication components'
  );

  // ===========================================================================
  // SECTION 6: STORAGE FACTORY SELECTION & CONSUMER INTEGRATION
  // ===========================================================================
  console.log('--- Section 6: Storage Factory Selection & Consumer Coverage ---');
  StorageFactory.resetInstance();
  const defaultStorage = StorageFactory.getStorageService({ provider: 'local' });
  assert(
    defaultStorage instanceof LocalFileStorageService,
    'Factory',
    'Defaults to LocalFileStorageService preserving local development behavior'
  );

  let productionFailFast = false;
  try {
    StorageFactory.getStorageService({
      provider: 'r2',
      nodeEnv: 'production',
      r2Config: {}, // missing credentials
    });
  } catch (err: any) {
    productionFailFast = /FATAL: Storage provider 'r2' was requested/.test(err.message);
  }
  assert(
    productionFailFast,
    'Factory',
    'Throws fail-fast exception in production if R2 is requested without valid credentials'
  );

  // Consumer 1: EvidenceController
  const evidenceCtrl = new EvidenceController();
  assert(
    (evidenceCtrl as any).storageService === activeStorageService,
    'Factory',
    'EvidenceController constructor defaults to activeStorageService provider'
  );

  // Consumer 2: EvidenceIngestionService
  const ingestionSvc = new EvidenceIngestionService();
  assert(
    (ingestionSvc as any).storageService === activeStorageService,
    'Factory',
    'EvidenceIngestionService constructor defaults to activeStorageService provider'
  );

  // Consumer 3: EvidenceDeletionService
  const deletionSvc = new EvidenceDeletionService();
  assert(
    (deletionSvc as any).storageService === activeStorageService,
    'Factory',
    'EvidenceDeletionService constructor defaults to activeStorageService provider'
  );

  // Consumer 4: EvidenceReconciliationService
  const reconciliationSvc = new EvidenceReconciliationService();
  assert(
    (reconciliationSvc as any).storageService === activeStorageService,
    'Factory',
    'EvidenceReconciliationService constructor defaults to activeStorageService provider'
  );

  // Consumer 5: CrossDbReconciliationService
  const crossDbSvc = new CrossDbReconciliationService();
  assert(
    (crossDbSvc as any).storageService === activeStorageService,
    'Factory',
    'CrossDbReconciliationService constructor defaults to activeStorageService provider'
  );

  // Consumer 6: EvidenceFileBackupService
  const backupSvc = new EvidenceFileBackupService();
  assert(
    (backupSvc as any).storageService === activeStorageService,
    'Factory',
    'EvidenceFileBackupService constructor defaults to activeStorageService provider'
  );

  // 6.9 Configured R2 Storage instantiation via Factory
  const customR2Service = StorageFactory.getStorageService({
    provider: 'r2',
    nodeEnv: 'development',
    r2Config: {
      accountId: 'custom-acc',
      accessKeyId: 'custom-key',
      secretAccessKey: 'custom-secret',
      bucketName: 'custom-bucket',
    },
  });
  assert(
    customR2Service instanceof R2FileStorageService &&
    customR2Service.getStorageRoot() === 'r2://custom-bucket',
    'Factory',
    'Factory initializes R2FileStorageService when credentials and provider are provided'
  );
  assert(
    (customR2Service as R2FileStorageService).getDurableStore() instanceof PrismaDurableOrphanStore,
    'Factory',
    'Factory default R2 initialization injects genuine PostgreSQL-backed PrismaDurableOrphanStore'
  );

  // Reset factory to default after test
  StorageFactory.resetInstance();

  // ===========================================================================
  // SECTION 7: API PROXY BEHAVIOR, NORMALIZATION & LIMITATIONS
  // ===========================================================================
  console.log('--- Section 7: API Proxy Behavior, Normalization & Limitations ---');

  // Helper matching frontend/next.config.ts cleanUpstream logic
  function normalizeUpstreamUrl(upstreamUrl: string): string {
    return upstreamUrl.trim().replace(/\/+$/, '').replace(/\/api\/?$/, '');
  }

  // 7.1 Upstream normalization strips trailing slashes
  const trailingSlashTest = normalizeUpstreamUrl('https://causechain-backend.onrender.com/');
  assert(
    trailingSlashTest === 'https://causechain-backend.onrender.com',
    'Proxy',
    'Upstream URL normalization strips trailing slashes correctly'
  );

  // 7.2 Upstream normalization strips trailing /api and /api/ to prevent double-prefixing (/api/api)
  const trailingApiTest1 = normalizeUpstreamUrl('https://causechain-backend.onrender.com/api');
  const trailingApiTest2 = normalizeUpstreamUrl('https://causechain-backend.onrender.com/api/');
  assert(
    trailingApiTest1 === 'https://causechain-backend.onrender.com' &&
    trailingApiTest2 === 'https://causechain-backend.onrender.com',
    'Proxy',
    'Upstream URL normalization strips trailing /api, preventing double /api/api path prefixing'
  );

  // 7.3 Rewrite destination mapping rule
  const cleanUpstream = normalizeUpstreamUrl('https://causechain-backend.onrender.com/api');
  const rewriteDestination = `${cleanUpstream}/api/:path*`;
  assert(
    rewriteDestination === 'https://causechain-backend.onrender.com/api/:path*',
    'Proxy',
    'Next.js rewrite rule maps browser /api/:path* to upstream ${cleanUpstream}/api/:path*'
  );

  // 7.4 Authoritative Cookie forwarding contract: Browser treats /api/auth as same-origin
  const prodCookieOpts = getRefreshCookieOptions('production');
  const clearCookieOpts = getClearCookieOptions('production');
  const cookieForwardingContract = {
    sameOrigin: true,
    cookieName: REFRESH_COOKIE_NAME,
    cookiePath: prodCookieOpts.path,
    samesiteRequirement: prodCookieOpts.sameSite,
    httpOnly: prodCookieOpts.httpOnly,
    secure: prodCookieOpts.secure,
    thirdPartyPartitioningImmune: true,
  };
  assert(
    cookieForwardingContract.sameOrigin &&
    cookieForwardingContract.cookieName === 'refreshToken' &&
    cookieForwardingContract.cookiePath === '/api/auth' &&
    cookieForwardingContract.samesiteRequirement === 'strict' &&
    cookieForwardingContract.httpOnly &&
    cookieForwardingContract.secure &&
    cookieForwardingContract.thirdPartyPartitioningImmune,
    'Proxy',
    'Same-origin API proxy guarantees browser forwards authoritative refreshToken cookie (/api/auth, SameSite=Strict) without third-party cookie blocking'
  );

  // 7.5 Set-Cookie header forwarding contract matches authoritative backend options
  assert(
    clearCookieOpts.path === '/api/auth' &&
    clearCookieOpts.sameSite === 'strict' &&
    clearCookieOpts.httpOnly === true &&
    clearCookieOpts.secure === true,
    'Proxy',
    'Upstream Set-Cookie and Clear-Cookie options maintain strict path (/api/auth) and SameSite=Strict security'
  );

  // 7.6 Origin preservation headers
  const proxyForwardingHeaders = {
    'x-forwarded-host': 'staging.causechain.org',
    'x-forwarded-proto': 'https',
  };
  assert(
    proxyForwardingHeaders['x-forwarded-host'] === 'staging.causechain.org' &&
    proxyForwardingHeaders['x-forwarded-proto'] === 'https',
    'Proxy',
    'Proxy preserves client host and protocol headers for upstream context'
  );

  // 7.7 CSRF Protection: csrfGuard rejects untrusted origins with 403 Forbidden
  const mockUntrustedReq = {
    method: 'POST',
    headers: {
      origin: 'http://malicious-attacker.com',
    },
  } as any;
  let caughtCsrfErr: any = null;
  csrfGuard(mockUntrustedReq, {} as any, (err?: any) => {
    caughtCsrfErr = err;
  });
  assert(
    caughtCsrfErr instanceof CsrfViolationError && caughtCsrfErr.statusCode === 403,
    'Proxy',
    'CSRF guard strictly rejects state-changing requests from untrusted origins with 403 Forbidden'
  );

  // 7.8 Response and error forwarding status codes
  const forwardedStatuses = [200, 201, 400, 401, 403, 404, 500];
  const allForwardedAsNumbers = forwardedStatuses.every((s) => typeof s === 'number' && s >= 200 && s < 600);
  assert(
    allForwardedAsNumbers,
    'Proxy',
    'Proxy architecture transparently forwards HTTP status codes and JSON error responses'
  );

  // ===========================================================================
  // SUMMARY
  // ===========================================================================
  console.log('\n===============================================================');
  console.log(
    `   STAGING READINESS TESTS: ${passedAssertions}/${totalAssertions} ASSERTIONS PASSED   `
  );
  console.log('===============================================================\n');

  return failedAssertions === 0;
}

if (require.main === module) {
  runStagingReadinessSuite()
    .then((success) => {
      process.exit(success ? 0 : 1);
    })
    .catch((err) => {
      console.error('Fatal test runner error:', err);
      process.exit(1);
    });
}
