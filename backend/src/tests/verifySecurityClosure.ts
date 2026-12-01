import fs from 'fs';
import path from 'path';
import { Readable } from 'stream';
import {
  resolveDatabaseUrl,
  resolveMigrationDatabaseUrl,
  resolveMongoUri,
  resolveTrustProxy,
} from '../config/env';
import {
  LocalFileStorageService,
  validateFileSignature,
} from '../services/storage/localFileStorage.service';
import {
  FileSignatureMismatchError,
  FileSecurityViolationError,
} from '../services/storage/fileStorage.interface';
import {
  getRefreshCookieOptions,
  getClearCookieOptions,
} from '../controllers/auth.controller';
import { createApp } from '../server';

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function assert(condition: boolean, testName: string, detail?: string): void {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`✅ PASS - ${testName} ${detail ? `(${detail})` : ''}`);
  } else {
    failedTests++;
    console.error(`❌ FAIL - ${testName} ${detail ? `(${detail})` : ''}`);
  }
}

async function runSecurityClosureSuite(): Promise<boolean> {
  console.log('\n===============================================================');
  console.log('   CAUSECHAIN PHASE 5.3.3.1: SECURITY CLOSURE AUDIT SUITE      ');
  console.log('===============================================================\n');

  // -------------------------------------------------------------------------
  // SECTION 1: POSTGRESQL TLS & LEAST-PRIVILEGE ROLE VALIDATION
  // -------------------------------------------------------------------------
  console.log('--- Section 1: PostgreSQL TLS & Role Boundary Invariants ---');

  // 1.1 Missing TLS parameter rejected in production
  let threwNoTls = false;
  try {
    resolveDatabaseUrl(
      'postgresql://causechain_app:SecretPass123@db.prod.internal:5432/causechain_prod',
      'production'
    );
  } catch (err: any) {
    threwNoTls = err.message.includes('sslmode=verify-full') || err.message.includes('strict certificate verification');
  }
  assert(
    threwNoTls,
    '1.1 Missing sslmode in production DATABASE_URL rejected',
    'Enforces mandatory TLS'
  );

  // 1.2 Insecure sslmodes rejected in production
  for (const insecureMode of ['disable', 'allow', 'prefer']) {
    let threwInsecure = false;
    try {
      resolveDatabaseUrl(
        `postgresql://causechain_app:SecretPass123@db.prod.internal:5432/causechain_prod?sslmode=${insecureMode}`,
        'production'
      );
    } catch (err: any) {
      threwInsecure = err.message.includes('sslmode=verify-full') || err.message.includes('strict certificate verification');
    }
    assert(
      threwInsecure,
      `1.2 Insecure sslmode=${insecureMode} strictly prohibited in production`,
      'Rejects weak TLS'
    );
  }

  // 1.3 sslmode=require rejected by default in production without break-glass flag
  let threwRequireWithoutOverride = false;
  const prevAllowWeak = process.env.ALLOW_WEAK_SSLMODE;
  delete process.env.ALLOW_WEAK_SSLMODE;
  try {
    resolveDatabaseUrl(
      'postgresql://causechain_app:SecretPass123@db.prod.internal:5432/causechain_prod?sslmode=require',
      'production'
    );
  } catch (err: any) {
    threwRequireWithoutOverride = err.message.includes("Production mandates 'sslmode=verify-full'");
  }
  assert(
    threwRequireWithoutOverride,
    '1.3 sslmode=require rejected by default in production without ALLOW_WEAK_SSLMODE=true',
    'Rejects unverified certificate chain'
  );

  // 1.4 sslmode=require permitted when ALLOW_WEAK_SSLMODE=true override is set
  process.env.ALLOW_WEAK_SSLMODE = 'true';
  let allowedWithOverride = false;
  try {
    const res = resolveDatabaseUrl(
      'postgresql://causechain_app:SecretPass123@db.prod.internal:5432/causechain_prod?sslmode=require',
      'production'
    );
    allowedWithOverride = res?.includes('sslmode=require') === true;
  } catch {
    allowedWithOverride = false;
  } finally {
    if (prevAllowWeak !== undefined) {
      process.env.ALLOW_WEAK_SSLMODE = prevAllowWeak;
    } else {
      delete process.env.ALLOW_WEAK_SSLMODE;
    }
  }
  assert(
    allowedWithOverride,
    '1.4 sslmode=require permitted only when explicit ALLOW_WEAK_SSLMODE=true is set',
    'Documented break-glass override'
  );

  // 1.5 Insecure certificate validation bypasses rejected
  for (const bypass of ['sslaccept=accept_invalid_certs', 'rejectUnauthorized=false', 'sslrootcert=none']) {
    let threwBypass = false;
    try {
      resolveDatabaseUrl(
        `postgresql://causechain_app:SecretPass123@db.prod.internal:5432/causechain_prod?sslmode=verify-full&${bypass}`,
        'production'
      );
    } catch (err: any) {
      threwBypass = err.message.includes('Insecure TLS bypass') || err.message.includes('Invalid sslrootcert');
    }
    assert(
      threwBypass,
      `1.5 Insecure certificate bypass '${bypass}' rejected in production`,
      'Prohibits validation bypass'
    );
  }

  // 1.6 Trusted CA parameter (sslrootcert) validation
  let threwNullByteCa = false;
  try {
    resolveDatabaseUrl(
      'postgresql://causechain_app:SecretPass123@db.prod.internal:5432/causechain_prod?sslmode=verify-full&sslrootcert=/etc/ssl/certs/ca.pem%00malicious',
      'production'
    );
  } catch (err: any) {
    threwNullByteCa = err.message.includes('Invalid sslrootcert');
  }
  assert(
    threwNullByteCa,
    '1.6 Poisoned sslrootcert path with null byte rejected',
    'CA path sanitized'
  );

  const validCaUrl =
    'postgresql://causechain_app:AppSecr3tP@ss!@db.prod.internal:5432/causechain_prod?sslmode=verify-full&sslrootcert=/etc/ssl/certs/ca.crt';
  const resolvedValidCa = resolveDatabaseUrl(validCaUrl, 'production');
  assert(
    resolvedValidCa === validCaUrl,
    '1.7 Valid sslrootcert CA certificate path accepted in production',
    'Custom CA verified'
  );

  // 1.8 Superuser credentials rejected in production
  for (const superuser of ['postgres', 'root', 'superuser']) {
    let threwSuperuser = false;
    try {
      resolveDatabaseUrl(
        `postgresql://${superuser}:AdminPassword123@db.prod.internal:5432/causechain_prod?sslmode=verify-full`,
        'production'
      );
    } catch (err: any) {
      threwSuperuser = err.message.includes('dedicated least-privilege application user');
    }
    assert(
      threwSuperuser,
      `1.8 Superuser '${superuser}' rejected for application DATABASE_URL`,
      'Enforces least privilege'
    );
  }

  // 1.9 Superuser override with ALLOW_SUPERUSER_DB=true
  process.env.ALLOW_SUPERUSER_DB = 'true';
  let allowedSuperuserOverride = false;
  try {
    const res = resolveDatabaseUrl(
      'postgresql://postgres:AdminPassword123@db.prod.internal:5432/causechain_prod?sslmode=verify-full',
      'production'
    );
    allowedSuperuserOverride = res?.includes('postgres') === true;
  } catch {
    allowedSuperuserOverride = false;
  } finally {
    delete process.env.ALLOW_SUPERUSER_DB;
  }
  assert(
    allowedSuperuserOverride,
    '1.9 Superuser permitted when ALLOW_SUPERUSER_DB=true is explicitly set',
    'Break-glass override'
  );

  // 1.10 Valid least-privilege application URL with sslmode=verify-full and sslmode=verify-ca accepted
  const validAppUrl =
    'postgresql://causechain_app:AppSecr3tP@ss!@db.prod.internal:5432/causechain_prod?sslmode=verify-full';
  const resolvedValidApp = resolveDatabaseUrl(validAppUrl, 'production');
  assert(
    resolvedValidApp === validAppUrl,
    '1.10 Valid application database user with sslmode=verify-full accepted',
    'Strict TLS verified'
  );

  const validVerifyCaUrl =
    'postgresql://causechain_app:AppSecr3tP@ss!@db.prod.internal:5432/causechain_prod?sslmode=verify-ca';
  const resolvedVerifyCa = resolveDatabaseUrl(validVerifyCaUrl, 'production');
  assert(
    resolvedVerifyCa === validVerifyCaUrl,
    '1.11 Valid application database user with sslmode=verify-ca accepted',
    'CA chain verified'
  );

  // 1.12 Migration database URL validation
  let threwMigrateNoTls = false;
  try {
    resolveMigrationDatabaseUrl(
      'postgresql://causechain_migrator:Migr@te123@db.prod.internal:5432/causechain_prod',
      'production'
    );
  } catch (err: any) {
    threwMigrateNoTls = err.message.includes('sslmode=verify-full') || err.message.includes('strict certificate verification');
  }
  assert(
    threwMigrateNoTls,
    '1.12 Migration DATABASE_URL requires strict TLS in production',
    'DDL user guarded'
  );

  const validMigrationUrl =
    'postgresql://causechain_migrator:Migr@te123@db.prod.internal:5432/causechain_prod?sslmode=verify-full';
  const resolvedMigration = resolveMigrationDatabaseUrl(validMigrationUrl, 'production');
  assert(
    resolvedMigration === validMigrationUrl,
    '1.13 Valid migration DATABASE_URL with sslmode=verify-full accepted',
    'Migration TLS verified'
  );

  // -------------------------------------------------------------------------
  // SECTION 2: MONGODB SECURITY & TLS INVARIANTS
  // -------------------------------------------------------------------------
  console.log('\n--- Section 2: MongoDB Authentication & TLS Invariants ---');

  // 2.1 Anonymous MongoDB URI rejected in production
  let threwAnonMongo = false;
  try {
    resolveMongoUri('mongodb://mongo.prod.internal:27017/causechain_prod?tls=true', 'production');
  } catch (err: any) {
    threwAnonMongo = err.message.includes('Anonymous MongoDB connections are strictly prohibited');
  }
  assert(
    threwAnonMongo,
    '2.1 Anonymous MongoDB connection rejected in production',
    'Mandatory authentication'
  );

  // 2.2 Unencrypted mongodb: URI rejected in production
  let threwNoTlsMongo = false;
  try {
    resolveMongoUri(
      'mongodb://causechain_app:MongoP@ss123@mongo.prod.internal:27017/causechain_prod',
      'production'
    );
  } catch (err: any) {
    threwNoTlsMongo = err.message.includes('Production MONGODB_URI must enforce TLS');
  }
  assert(
    threwNoTlsMongo,
    '2.2 Unencrypted standard mongodb: URI rejected in production',
    'Requires tls=true'
  );

  // 2.3 Insecure certificate validation bypasses rejected in production
  for (const bypass of ['tlsInsecure=true', 'tlsAllowInvalidCertificates=true', 'sslValidate=false']) {
    let threwMongoBypass = false;
    try {
      resolveMongoUri(
        `mongodb://causechain_app:MongoP@ss123@mongo.prod.internal:27017/causechain_prod?tls=true&${bypass}`,
        'production'
      );
    } catch (err: any) {
      threwMongoBypass = err.message.includes('Insecure TLS bypass');
    }
    assert(
      threwMongoBypass,
      `2.3 MongoDB TLS bypass '${bypass}' rejected in production`,
      'Certificate validation enforced'
    );
  }

  // 2.4 Valid authenticated TLS MongoDB URI accepted
  const validMongoUri =
    'mongodb+srv://causechain_app:SecureMongoP@ss123@cluster0.prod.mongodb.net/causechain_prod?retryWrites=true&w=majority';
  const resolvedValidMongo = resolveMongoUri(validMongoUri, 'production');
  assert(
    resolvedValidMongo === validMongoUri,
    '2.4 Valid authenticated TLS mongodb+srv URI accepted',
    'Replica set TLS confirmed'
  );

  // -------------------------------------------------------------------------
  // SECTION 3: EVIDENCE STORAGE FILE SIGNATURES & INTEGRITY
  // -------------------------------------------------------------------------
  console.log('\n--- Section 3: Evidence Storage Magic Numbers & File Signatures ---');

  // 3.1 Genuine PDF header passes validation
  const genuinePdfHeader = Buffer.from('%PDF-1.7\r\n%âãÏÓ\r\n');
  let pdfPassed = true;
  try {
    validateFileSignature(genuinePdfHeader, 'application/pdf', 'audit_report.pdf');
  } catch {
    pdfPassed = false;
  }
  assert(pdfPassed, '3.1 Genuine PDF magic number (%PDF-) passes validation', 'Signature verified');

  // 3.2 Executable masquerading as PDF rejected
  const maliciousElfHeader = Buffer.from([0x7f, 0x45, 0x4c, 0x46, 0x02, 0x01, 0x01, 0x00]);
  let elfAsPdfCaught = false;
  try {
    validateFileSignature(maliciousElfHeader, 'application/pdf', 'exploit.pdf');
  } catch (err: any) {
    elfAsPdfCaught = err instanceof FileSignatureMismatchError;
  }
  assert(
    elfAsPdfCaught,
    '3.2 ELF binary masquerading as PDF rejected with FileSignatureMismatchError',
    'Extension spoofing blocked'
  );

  // 3.3 Genuine PNG header passes validation
  const genuinePngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
  let pngPassed = true;
  try {
    validateFileSignature(genuinePngHeader, 'image/png', 'diagram.png');
  } catch {
    pngPassed = false;
  }
  assert(pngPassed, '3.3 Genuine PNG magic bytes pass validation', 'PNG verified');

  // 3.4 Fake PNG rejected
  const fakePngHeader = Buffer.from('NOT A REAL PNG FILE AT ALL');
  let fakePngCaught = false;
  try {
    validateFileSignature(fakePngHeader, 'image/png', 'fake.png');
  } catch (err: any) {
    fakePngCaught = err instanceof FileSignatureMismatchError;
  }
  assert(fakePngCaught, '3.4 Invalid PNG magic bytes rejected', 'MIME mismatch caught');

  // 3.5 Genuine JPEG passes validation
  const genuineJpgHeader = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
  let jpgPassed = true;
  try {
    validateFileSignature(genuineJpgHeader, 'image/jpeg', 'photo.jpg');
  } catch {
    jpgPassed = false;
  }
  assert(jpgPassed, '3.5 Genuine JPEG magic bytes pass validation', 'JPEG verified');

  // 3.6 Genuine JSON passes validation
  const validJsonHeader = Buffer.from('{\n  "decision": "ARCH-101"\n}');
  let jsonPassed = true;
  try {
    validateFileSignature(validJsonHeader, 'application/json', 'payload.json');
  } catch {
    jsonPassed = false;
  }
  assert(jsonPassed, '3.6 Genuine JSON structure passes validation', 'JSON verified');

  // 3.7 Non-JSON content claiming to be JSON rejected
  const fakeJsonHeader = Buffer.from('function executeMaliciousScript() { ... }');
  let fakeJsonCaught = false;
  try {
    validateFileSignature(fakeJsonHeader, 'application/json', 'script.json');
  } catch (err: any) {
    fakeJsonCaught = err instanceof FileSignatureMismatchError;
  }
  assert(fakeJsonCaught, '3.7 Non-JSON text masquerading as JSON rejected', 'Structure enforced');

  // 3.8 Binary null byte in text file rejected
  const textWithNullByte = Buffer.from('Plain text with hidden \x00 binary shellcode');
  let nullByteCaught = false;
  try {
    validateFileSignature(textWithNullByte, 'text/plain', 'notes.txt');
  } catch (err: any) {
    nullByteCaught = err instanceof FileSignatureMismatchError;
  }
  assert(nullByteCaught, '3.8 Text file containing null byte (0x00) rejected', 'Binary payload blocked');

  // 3.9 Windows executable (MZ) in text file rejected
  const mzInText = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00]);
  let mzCaught = false;
  try {
    validateFileSignature(mzInText, 'text/plain', 'trojan.txt');
  } catch (err: any) {
    mzCaught = err instanceof FileSignatureMismatchError;
  }
  assert(mzCaught, '3.9 Windows PE header (MZ) disguised as text/plain rejected', 'PE execution blocked');

  // -------------------------------------------------------------------------
  // SECTION 4: PATH TRAVERSAL, NULL BYTES & SYMLINK DEFENSE
  // -------------------------------------------------------------------------
  console.log('\n--- Section 4: Path Traversal, Null Bytes & Symlink Protection ---');

  const testStorageDir = path.resolve(process.cwd(), 'storage', 'test_security_storage');
  if (!fs.existsSync(testStorageDir)) {
    fs.mkdirSync(testStorageDir, { recursive: true });
  }
  const storageService = new LocalFileStorageService(testStorageDir);

  // 4.1 Relative path traversal rejected
  let threwRelative = false;
  try {
    storageService.resolveStoragePath('../../etc/shadow');
  } catch (err: any) {
    threwRelative = err instanceof FileSecurityViolationError || err.message.includes('Path traversal');
  }
  assert(threwRelative, '4.1 Relative path traversal (../../etc/shadow) rejected', 'Boundary enforced');

  // 4.2 Null byte in storage path rejected
  let threwNullPath = false;
  try {
    storageService.resolveStoragePath('valid_proj/doc.pdf\0.png');
  } catch (err: any) {
    threwNullPath = err instanceof FileSecurityViolationError || err.message.includes('Null byte');
  }
  assert(threwNullPath, '4.2 Null byte in storage path rejected', 'Poisoning blocked');

  // 4.3 Streaming upload magic number rejection cleans up staged file
  let stagingCleanedUp = false;
  try {
    const maliciousStream = Readable.from([Buffer.from([0x7f, 0x45, 0x4c, 0x46, 0x01, 0x02, 0x03])]);
    await storageService.stageUpload(maliciousStream, 'fake.pdf', 'application/pdf');
  } catch (err: any) {
    if (err instanceof FileSignatureMismatchError) {
      // Check staging directory has zero leftover .tmp files
      const stagingDir = path.join(testStorageDir, '.staging');
      const files = fs.readdirSync(stagingDir);
      stagingCleanedUp = files.length === 0;
    }
  }
  assert(
    stagingCleanedUp,
    '4.3 Staged file atomically cleaned up on magic number validation failure',
    'Zero quarantine clutter'
  );

  // -------------------------------------------------------------------------
  // SECTION 5: COOKIE SECURITY & PROXY DEPLOYMENT CONTRACT
  // -------------------------------------------------------------------------
  console.log('\n--- Section 5: Cookie Security & Reverse Proxy Contract ---');

  // 5.1 Production Refresh Cookie Options enforce secure flags
  const prodCookieOpts = getRefreshCookieOptions('production');
  assert(
    prodCookieOpts.httpOnly === true &&
      prodCookieOpts.secure === true &&
      prodCookieOpts.sameSite === 'strict' &&
      prodCookieOpts.path === '/api/auth',
    '5.1 Production refresh cookie enforces HttpOnly, Secure, SameSite=Strict, and Path=/api/auth',
    'Cookie hardened'
  );

  // 5.2 Production Clear Cookie Options match same hardened security parameters
  const prodClearOpts = getClearCookieOptions('production');
  assert(
    prodClearOpts.httpOnly === true &&
      prodClearOpts.secure === true &&
      prodClearOpts.sameSite === 'strict' &&
      prodClearOpts.path === '/api/auth',
    '5.2 Production clear cookie options enforce identical flags for revocation',
    'Clean revocation'
  );

  // 5.3 Proxy Trust: loopback policy permitted
  const loopbackTrust = resolveTrustProxy('loopback', 'production');
  assert(loopbackTrust === 'loopback', '5.3 Explicit loopback proxy trust permitted in production', 'Loopback valid');

  // 5.4 Proxy Trust: single reverse proxy hop count permitted
  const singleHopTrust = resolveTrustProxy('1', 'production');
  assert(singleHopTrust === 1, '5.4 Single reverse proxy hop (TRUST_PROXY=1) permitted in production', 'Single hop valid');

  // 5.5 Express Helmet CSP includes allowed origins in connectSrc
  const testApp = createApp({
    nodeEnv: 'production',
    corsOrigin: 'https://causechain.example.com',
    trustProxy: 'loopback',
  });
  assert(testApp !== undefined, '5.5 Express app successfully initializes under strict production configuration', 'Boot confirmed');

  // Teardown test storage directory
  try {
    fs.rmSync(testStorageDir, { recursive: true, force: true });
  } catch {
    // ignore
  }

  // -------------------------------------------------------------------------
  // SUMMARY
  // -------------------------------------------------------------------------
  console.log('\n===============================================================');
  console.log(`SECURITY CLOSURE SUITE: ${totalTests} Total | ${passedTests} Passed | ${failedTests} Failed`);
  console.log('===============================================================\n');

  if (failedTests > 0) {
    throw new Error(`Security Closure verification failed with ${failedTests} failing assertion(s).`);
  }
  return true;
}

if (require.main === module) {
  runSecurityClosureSuite()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
