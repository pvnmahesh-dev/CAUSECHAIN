import crypto from 'crypto';
import { Readable } from 'stream';
import {
  IFileStorageService,
  StagedUploadResult,
  IFencingGuard,
  ICloudStorageAdapter,
  CloudObjectMetadata,
  FileSecurityViolationError,
} from './fileStorage.interface';
import {
  MAX_FILE_SIZE_BYTES,
  ALLOWED_MIME_TYPES,
  validateFileSignature,
} from './localFileStorage.service';
import { IClock, systemClock } from '../../utils/clock';
import { logger } from '../../utils/logger';
import { IDurableOrphanStore } from './durableOrphanRecovery.service';

export type UploadStateMachineState =
  | 'RECEIVING'
  | 'VALIDATING'
  | 'HASHING'
  | 'LEASE_PENDING'
  | 'UPLOADING'
  | 'OBJECT_STORED'
  | 'DATABASE_COMMIT_PENDING'
  | 'COMMITTED'
  | 'FAILED'
  | 'PENDING_RECONCILIATION'
  | 'QUARANTINED'
  | 'DELETED';

export interface R2StorageConfig {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  endpoint?: string;
  publicDomain?: string;
  stagingPrefix?: string;
  evidencePrefix?: string;
  quarantinePrefix?: string;
}

export interface OrphanObjectRecord {
  key: string;
  checksumSha256: string;
  fileSizeBytes: number;
  detectedAt: Date;
  reason: string;
}

/**
 * Strict RFC 3986 encoder for AWS SigV4 URI components and path segments.
 *
 * JavaScript's standard encodeURIComponent leaves '!', ''', '(', ')', and '*' unencoded.
 * The AWS SigV4 specification strictly requires that all characters outside the
 * unreserved set (A-Z, a-z, 0-9, '-', '_', '.', '~') must be percent-encoded
 * with uppercase hexadecimal digits (%21, %27, %28, %29, %2A).
 */
export function encodeRfc3986(str: string): string {
  return encodeURIComponent(str).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

/**
 * Encodes a URI path per RFC 3986 segment-by-segment, preserving '/' delimiters.
 * Safely handles empty segments (e.g., '//' or leading/trailing slashes).
 */
export function encodeRfc3986Path(pathStr: string): string {
  if (!pathStr) return '';
  return pathStr
    .split('/')
    .map((segment) => encodeRfc3986(segment))
    .join('/');
}

/**
 * Lightweight zero-dependency AWS SigV4 S3-compatible client for Cloudflare R2.
 * Uses standard Node.js crypto and fetch. Fully implements ICloudStorageAdapter.
 *
 * IMPORTANT VERIFICATION NOTICE:
 * Real live authentication against Cloudflare R2 servers has NOT been performed in this phase
 * due to strict local-only safety rules prohibiting external cloud connections.
 * SigV4 signatures, canonical URIs, presigned URLs, and payload checksums are validated
 * via unit tests with mock and specification test vectors.
 */
export class R2HttpClient implements ICloudStorageAdapter {
  private readonly accountId: string;
  private readonly accessKeyId: string;
  private readonly secretAccessKey: string;
  private readonly bucketName: string;
  private readonly endpoint: string;
  private readonly region = 'auto';
  private readonly service = 's3';

  constructor(config: R2StorageConfig) {
    this.accountId = config.accountId;
    this.accessKeyId = config.accessKeyId;
    this.secretAccessKey = config.secretAccessKey;
    this.bucketName = config.bucketName;
    this.endpoint =
      config.endpoint || `https://${config.accountId}.r2.cloudflarestorage.com`;
  }

  public getAccountId(): string {
    return this.accountId;
  }

  private getUrl(key: string): string {
    const cleanKey = key.startsWith('/') ? key.substring(1) : key;
    const encodedBucket = encodeRfc3986(this.bucketName);
    const encodedKey = encodeRfc3986Path(cleanKey);
    return `${this.endpoint}/${encodedBucket}/${encodedKey}`;
  }

  private hmac(key: Buffer | string, data: string): Buffer {
    return crypto.createHmac('sha256', key).update(data, 'utf8').digest();
  }

  private getSignatureKey(dateStamp: string): Buffer {
    const kDate = this.hmac(`AWS4${this.secretAccessKey}`, dateStamp);
    const kRegion = this.hmac(kDate, this.region);
    const kService = this.hmac(kRegion, this.service);
    return this.hmac(kService, 'aws4_request');
  }

  private signHeaders(
    method: string,
    key: string,
    headers: Record<string, string>,
    payloadHash: string,
    now: Date
  ): Record<string, string> {
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
    const dateStamp = amzDate.substring(0, 8);
    const cleanKey = key.startsWith('/') ? key.substring(1) : key;
    // Canonical URI must strictly encode each path segment per RFC 3986 while preserving segment slashes
    const encodedBucket = encodeRfc3986(this.bucketName);
    const encodedKey = encodeRfc3986Path(cleanKey);
    const canonicalUri = `/${encodedBucket}/${encodedKey}`;

    const host = new URL(this.endpoint).host;
    const signedHeadersList: Record<string, string> = {
      ...headers,
      host,
      'x-amz-date': amzDate,
      'x-amz-content-sha256': payloadHash,
    };

    const sortedHeaderKeys = Object.keys(signedHeadersList)
      .map((k) => k.toLowerCase())
      .sort();
    const signedHeaders = sortedHeaderKeys.join(';');

    const canonicalHeaders = sortedHeaderKeys
      .map((k) => `${k}:${signedHeadersList[k].trim()}\n`)
      .join('');

    const canonicalRequest = [
      method.toUpperCase(),
      canonicalUri,
      '', // query string
      canonicalHeaders,
      signedHeaders,
      payloadHash,
    ].join('\n');

    const canonicalRequestHash = crypto
      .createHash('sha256')
      .update(canonicalRequest, 'utf8')
      .digest('hex');

    const credentialScope = `${dateStamp}/${this.region}/${this.service}/aws4_request`;
    const stringToSign = [
      'AWS4-HMAC-SHA256',
      amzDate,
      credentialScope,
      canonicalRequestHash,
    ].join('\n');

    const signingKey = this.getSignatureKey(dateStamp);
    const signature = crypto
      .createHmac('sha256', signingKey)
      .update(stringToSign, 'utf8')
      .digest('hex');

    const authorization = `AWS4-HMAC-SHA256 Credential=${this.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

    return {
      ...signedHeadersList,
      Authorization: authorization,
    };
  }

  async uploadObject(
    key: string,
    stream: NodeJS.ReadableStream,
    metadata: Record<string, string> = {}
  ): Promise<string> {
    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
      chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
    }
    const bodyBuffer = Buffer.concat(chunks);
    const payloadHash = crypto.createHash('sha256').update(bodyBuffer).digest('hex');
    const base64Sha256 = crypto.createHash('sha256').update(bodyBuffer).digest('base64');

    const now = new Date();
    const customHeaders: Record<string, string> = {
      'content-length': String(bodyBuffer.length),
      'content-type': metadata['content-type'] || 'application/octet-stream',
      'x-amz-checksum-sha256': base64Sha256,
    };

    if (metadata['x-amz-tagging']) {
      customHeaders['x-amz-tagging'] = metadata['x-amz-tagging'];
    }

    const headers = this.signHeaders('PUT', key, customHeaders, payloadHash, now);
    const url = this.getUrl(key);

    const response = await fetch(url, {
      method: 'PUT',
      headers,
      body: bodyBuffer,
    });

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`R2 Upload failed HTTP ${response.status}: ${errText}`);
    }

    return key;
  }

  async getObjectStream(key: string): Promise<Readable> {
    const now = new Date();
    const headers = this.signHeaders(
      'GET',
      key,
      {},
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855', // empty payload
      now
    );
    const url = this.getUrl(key);

    const response = await fetch(url, {
      method: 'GET',
      headers,
    });

    if (!response.ok) {
      if (response.status === 404) {
        throw new Error(`R2 Object Not Found: ${key}`);
      }
      const errText = await response.text();
      throw new Error(`R2 Get failed HTTP ${response.status}: ${errText}`);
    }

    if (!response.body) {
      throw new Error(`R2 Response body is empty for key: ${key}`);
    }

    // Convert Web ReadableStream to Node.js Readable
    const nodeStream = Readable.fromWeb(response.body as any);
    return nodeStream;
  }

  async headObject(key: string): Promise<CloudObjectMetadata | null> {
    const now = new Date();
    const headers = this.signHeaders(
      'HEAD',
      key,
      {},
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      now
    );
    const url = this.getUrl(key);

    const response = await fetch(url, {
      method: 'HEAD',
      headers,
    });

    if (response.status === 404) {
      return null;
    }

    if (!response.ok) {
      throw new Error(`R2 HeadObject failed HTTP ${response.status}`);
    }

    const contentLength = Number(response.headers.get('content-length') || 0);
    const contentType = response.headers.get('content-type') || 'application/octet-stream';
    const lastModifiedHeader = response.headers.get('last-modified');
    const checksumSha256 = response.headers.get('x-amz-checksum-sha256') || '';

    return {
      key,
      checksumSha256,
      contentLength,
      contentType,
      lastModified: lastModifiedHeader ? new Date(lastModifiedHeader) : undefined,
    };
  }

  async deleteObject(key: string): Promise<void> {
    const now = new Date();
    const headers = this.signHeaders(
      'DELETE',
      key,
      {},
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      now
    );
    const url = this.getUrl(key);

    const response = await fetch(url, {
      method: 'DELETE',
      headers,
    });

    if (!response.ok && response.status !== 404) {
      const errText = await response.text();
      throw new Error(`R2 Delete failed HTTP ${response.status}: ${errText}`);
    }
  }

  async generatePresignedDownloadUrl(key: string, expiresInSeconds = 900): Promise<string> {
    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
    const dateStamp = amzDate.substring(0, 8);
    const cleanKey = key.startsWith('/') ? key.substring(1) : key;
    const host = new URL(this.endpoint).host;

    const credentialScope = `${dateStamp}/${this.region}/${this.service}/aws4_request`;

    const queryParams: Record<string, string> = {
      'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
      'X-Amz-Credential': `${this.accessKeyId}/${credentialScope}`,
      'X-Amz-Date': amzDate,
      'X-Amz-Expires': String(expiresInSeconds),
      'X-Amz-SignedHeaders': 'host',
    };

    const sortedQueryString = Object.keys(queryParams)
      .sort()
      .map((k) => `${encodeRfc3986(k)}=${encodeRfc3986(queryParams[k])}`)
      .join('&');

    const encodedBucket = encodeRfc3986(this.bucketName);
    const encodedKey = encodeRfc3986Path(cleanKey);
    const canonicalUri = `/${encodedBucket}/${encodedKey}`;

    const canonicalHeaders = `host:${host}\n`;
    const canonicalRequest = [
      'GET',
      canonicalUri,
      sortedQueryString,
      canonicalHeaders,
      'host',
      'UNSIGNED-PAYLOAD',
    ].join('\n');

    const canonicalRequestHash = crypto
      .createHash('sha256')
      .update(canonicalRequest, 'utf8')
      .digest('hex');

    const stringToSign = [
      'AWS4-HMAC-SHA256',
      amzDate,
      credentialScope,
      canonicalRequestHash,
    ].join('\n');

    const signingKey = this.getSignatureKey(dateStamp);
    const signature = crypto
      .createHmac('sha256', signingKey)
      .update(stringToSign, 'utf8')
      .digest('hex');

    return `${this.getUrl(key)}?${sortedQueryString}&X-Amz-Signature=${signature}`;
  }

  /**
   * Helper to construct the AWS SigV4 Canonical Request string per RFC 3986.
   * Useful for unit testing canonical request formation against test vectors.
   */
  public buildCanonicalRequest(
    method: string,
    key: string,
    headers: Record<string, string>,
    payloadHash: string,
    queryString = ''
  ): { canonicalRequest: string; canonicalUri: string; signedHeaders: string } {
    const cleanKey = key.startsWith('/') ? key.substring(1) : key;
    const encodedBucket = encodeRfc3986(this.bucketName);
    const encodedKey = encodeRfc3986Path(cleanKey);
    const canonicalUri = `/${encodedBucket}/${encodedKey}`;
    const host = new URL(this.endpoint).host;

    const fullHeaders: Record<string, string> = {
      ...headers,
      host,
    };
    const sortedKeys = Object.keys(fullHeaders).map((k) => k.toLowerCase()).sort();
    const signedHeaders = sortedKeys.join(';');
    const canonicalHeaders = sortedKeys.map((k) => `${k}:${fullHeaders[k].trim()}\n`).join('');

    const canonicalRequest = [
      method.toUpperCase(),
      canonicalUri,
      queryString,
      canonicalHeaders,
      signedHeaders,
      payloadHash,
    ].join('\n');

    return { canonicalRequest, canonicalUri, signedHeaders };
  }
}

/**
 * Cloudflare R2 Evidence Storage Adapter.
 * Fully implements IFileStorageService while preserving exact parity with LocalFileStorageService.
 */
export class R2FileStorageService implements IFileStorageService {
  private readonly adapter: ICloudStorageAdapter;
  private readonly bucketName: string;
  private readonly stagingPrefix: string;
  private readonly evidencePrefix: string;
  private readonly quarantinePrefix: string;
  private readonly clock: IClock;

  /**
   * IN-MEMORY ORPHAN OBJECT RECONCILIATION JOURNAL
   * Storage Mechanism:
   *   In-memory process-local Map<string, OrphanObjectRecord>.
   * Durability & Survival Characteristics:
   *   - Active Process Survival: YES
   *     Records survive throughout the entire lifecycle of the active Node.js process.
   *   - Process Restart Survival: NO
   *     Map is cleared when the Node.js process exits, crashes, or is restarted.
   *   - Host / Container Replacement Survival: NO
   *     Ephemeral Render containers do not persist memory across redeployments.
   *   - Durable Cross-Restart Recovery: PENDING
   *     Requires persistent PostgreSQL/MongoDB table or message queue.
   *     Deferred to future phase pending architectural review without schema modifications.
   */
  private readonly orphanJournal: Map<string, OrphanObjectRecord> = new Map();
  private readonly durableStore?: IDurableOrphanStore;

  // In-memory stage buffer storage for fast promotion
  private readonly stageBufferMap: Map<string, { buffer: Buffer; checksum: string; mimeType: string }> =
    new Map();

  constructor(
    config: R2StorageConfig,
    customAdapter?: ICloudStorageAdapter,
    clock: IClock = systemClock,
    durableStore?: IDurableOrphanStore
  ) {
    this.bucketName = config.bucketName;
    this.stagingPrefix = config.stagingPrefix || 'staging';
    this.evidencePrefix = config.evidencePrefix || 'evidence';
    this.quarantinePrefix = config.quarantinePrefix || 'quarantine';
    this.clock = clock;
    this.adapter = customAdapter || new R2HttpClient(config);
    this.durableStore = durableStore;
  }

  public getAdapter(): ICloudStorageAdapter {
    return this.adapter;
  }

  public getDurableStore(): IDurableOrphanStore | undefined {
    return this.durableStore;
  }

  public getOrphanJournal(): OrphanObjectRecord[] {
    return Array.from(this.orphanJournal.values());
  }

  public recordOrphanObject(key: string, checksumSha256: string, fileSizeBytes: number, reason: string): void {
    this.orphanJournal.set(key, {
      key,
      checksumSha256,
      fileSizeBytes,
      detectedAt: this.clock.now(),
      reason,
    });
    if (this.durableStore) {
      this.durableStore
        .recordOrphan({
          bucket: this.bucketName,
          objectKey: key,
          expectedSha256: checksumSha256,
          objectSizeBytes: fileSizeBytes,
          reason,
        })
        .catch((err) => {
          logger.error(`[R2_DURABLE_ORPHAN_ERROR] Failed to persist orphan '${key}': ${err.message}`);
        });
    }
    logger.warn(`[R2_ORPHAN_LOGGED] Orphan evidence recorded for key '${key}': ${reason}`);
  }

  /**
   * Stages an uploaded file stream into temporary staging storage.
   * Computes SHA-256 on the fly, enforces 50MB size limit, and verifies magic bytes.
   */
  async stageUpload(
    stream: NodeJS.ReadableStream,
    originalFilename: string,
    mimeType: string
  ): Promise<StagedUploadResult> {
    const normMime = mimeType.toLowerCase().trim();
    const extension = ALLOWED_MIME_TYPES[normMime];

    if (!extension) {
      throw new FileSecurityViolationError(
        `Disallowed MIME type: '${mimeType}'. Supported types: ${Object.keys(ALLOWED_MIME_TYPES).join(', ')}`
      );
    }

    const hash = crypto.createHash('sha256');
    const chunks: Buffer[] = [];
    let bytesReceived = 0;
    let headerInspected = false;
    let initialHeaderBuffer = Buffer.alloc(0);

    for await (const chunk of stream) {
      const buf = typeof chunk === 'string' ? Buffer.from(chunk) : chunk;
      bytesReceived += buf.length;

      if (bytesReceived > MAX_FILE_SIZE_BYTES) {
        throw new FileSecurityViolationError(
          `File size exceeds absolute maximum limit of ${MAX_FILE_SIZE_BYTES / (1024 * 1024)}MB (received ${bytesReceived} bytes).`
        );
      }

      hash.update(buf);
      chunks.push(buf);

      // Validate magic bytes in the initial stream chunk
      if (!headerInspected) {
        initialHeaderBuffer = Buffer.concat([initialHeaderBuffer, buf]);
        if (initialHeaderBuffer.length >= 8 || bytesReceived >= 8) {
          validateFileSignature(initialHeaderBuffer, normMime, originalFilename);
          headerInspected = true;
        }
      }
    }

    if (!headerInspected) {
      validateFileSignature(initialHeaderBuffer, normMime, originalFilename);
    }

    const fullBuffer = Buffer.concat(chunks);
    const checksumSha256 = hash.digest('hex');
    const nonce = crypto.randomBytes(12).toString('hex');
    const stagedKey = `${this.stagingPrefix}/${nonce}.${extension}`;

    // Upload to R2 staging prefix
    const readable = Readable.from(fullBuffer);
    await this.adapter.uploadObject(stagedKey, readable, {
      'content-type': normMime,
      'x-amz-tagging': 'lifecycle=staging',
    });

    // Retain buffer in memory for instant promotion without extra roundtrip
    this.stageBufferMap.set(stagedKey, {
      buffer: fullBuffer,
      checksum: checksumSha256,
      mimeType: normMime,
    });

    return {
      stagedPath: stagedKey,
      checksumSha256,
      fileSizeBytes: bytesReceived,
      extension,
      mimeType: normMime,
    };
  }

  /**
   * Promotes a staged file to active storage at `storage/evidence/{projectId}/{hash}.{ext}`.
   * Handles deduplication: if the destination file already exists, cleans up staged file.
   */
  async promoteFile(
    stagedPath: string,
    projectId: string,
    checksumSha256: string,
    extension: string,
    guard?: IFencingGuard
  ): Promise<string> {
    if (guard) {
      await guard.assertValid();
    }

    const cleanExt = extension.startsWith('.') ? extension.substring(1) : extension;
    const objectKey = `${this.evidencePrefix}/${projectId}/${checksumSha256}.${cleanExt}`;
    const canonicalStoragePath = `storage/${objectKey}`;

    // Step 1: Idempotency / Deduplication check via HeadObject
    const existing = await this.adapter.headObject(objectKey);
    if (existing) {
      logger.info(`[R2_DEDUPLICATION] Object '${objectKey}' already exists. Reusing reference.`);
      await this.deleteStagedFile(stagedPath);
      return canonicalStoragePath;
    }

    // Step 2: Upload active object to R2
    const cached = this.stageBufferMap.get(stagedPath);
    let uploadStream: Readable;

    if (cached) {
      uploadStream = Readable.from(cached.buffer);
    } else {
      uploadStream = await this.adapter.getObjectStream(stagedPath);
    }

    await this.adapter.uploadObject(objectKey, uploadStream, {
      'content-type': cached?.mimeType || 'application/octet-stream',
      'x-amz-checksum-sha256': cached
        ? crypto.createHash('sha256').update(cached.buffer).digest('base64')
        : '',
      'x-amz-tagging': `status=active&project=${projectId}`,
    });

    // Re-verify guard validity post-upload to ensure lease was not overtaken
    if (guard) {
      await guard.assertValid();
    }

    // Step 3: Cleanup staging object
    await this.deleteStagedFile(stagedPath);

    return canonicalStoragePath;
  }

  async getFileStream(storagePath: string): Promise<Readable> {
    const objectKey = this.resolveObjectKey(storagePath);
    return this.adapter.getObjectStream(objectKey);
  }

  async quarantineFile(
    storagePath: string,
    checksumSha256: string,
    guard?: IFencingGuard
  ): Promise<string> {
    if (guard) {
      await guard.assertValid();
    }

    const objectKey = this.resolveObjectKey(storagePath);
    const timestamp = this.clock.now().getTime();
    const nonce = crypto.randomBytes(6).toString('hex');
    const quarantineKey = `${this.quarantinePrefix}/${checksumSha256}_${timestamp}_${nonce}.quarantine`;

    // Copy stream to quarantine key
    const activeStream = await this.adapter.getObjectStream(objectKey);
    await this.adapter.uploadObject(quarantineKey, activeStream, {
      'content-type': 'application/octet-stream',
      'x-amz-tagging': `status=quarantined&originalKey=${encodeURIComponent(objectKey)}`,
    });

    // Delete active object
    await this.adapter.deleteObject(objectKey);

    if (guard) {
      await guard.assertValid();
    }

    return `storage/${quarantineKey}`;
  }

  async restoreQuarantinedFile(
    quarantinePath: string,
    projectId: string,
    checksumSha256: string,
    extension: string,
    guard?: IFencingGuard
  ): Promise<string> {
    if (guard) {
      await guard.assertValid();
    }

    const quarantineKey = this.resolveObjectKey(quarantinePath);
    const cleanExt = extension.startsWith('.') ? extension.substring(1) : extension;
    const objectKey = `${this.evidencePrefix}/${projectId}/${checksumSha256}.${cleanExt}`;

    const stream = await this.adapter.getObjectStream(quarantineKey);
    await this.adapter.uploadObject(objectKey, stream, {
      'content-type': 'application/octet-stream',
      'x-amz-tagging': `status=active&project=${projectId}`,
    });

    await this.adapter.deleteObject(quarantineKey);

    if (guard) {
      await guard.assertValid();
    }

    return `storage/${objectKey}`;
  }

  async purgeQuarantinedFile(
    quarantinePath: string,
    guard?: IFencingGuard,
    _checksumSha256?: string
  ): Promise<void> {
    if (guard) {
      await guard.assertValid();
    }

    const quarantineKey = this.resolveObjectKey(quarantinePath);
    await this.adapter.deleteObject(quarantineKey);

    if (guard) {
      await guard.assertValid();
    }
  }

  async findQuarantinedFile(checksumSha256: string): Promise<string | null> {
    // In R2, object metadata lookup by key prefix
    const targetKey = `${this.quarantinePrefix}/${checksumSha256}`;
    const head = await this.adapter.headObject(targetKey);
    return head ? `storage/${targetKey}` : null;
  }

  async deleteStagedFile(stagedPath: string): Promise<void> {
    this.stageBufferMap.delete(stagedPath);
    const cleanKey = stagedPath.startsWith('storage/')
      ? stagedPath.substring('storage/'.length)
      : stagedPath;
    try {
      await this.adapter.deleteObject(cleanKey);
    } catch (err: any) {
      logger.warn(`[R2_CLEANUP_WARN] Failed to delete staged file '${cleanKey}': ${err.message}`);
    }
  }

  async verifyIntegrity(storagePath: string, expectedChecksum: string): Promise<boolean> {
    const objectKey = this.resolveObjectKey(storagePath);
    const stream = await this.adapter.getObjectStream(objectKey);

    const hash = crypto.createHash('sha256');
    for await (const chunk of stream) {
      hash.update(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
    }
    const computed = hash.digest('hex');
    return computed.toLowerCase() === expectedChecksum.toLowerCase();
  }

  async fileExists(storagePath: string): Promise<boolean> {
    const objectKey = this.resolveObjectKey(storagePath);
    const meta = await this.adapter.headObject(objectKey);
    return meta !== null;
  }

  getStorageRoot(): string {
    return `r2://${this.bucketName}`;
  }

  async generatePresignedDownloadUrl(storagePath: string, expiresInSeconds = 900): Promise<string> {
    const objectKey = this.resolveObjectKey(storagePath);
    return this.adapter.generatePresignedDownloadUrl(objectKey, expiresInSeconds);
  }

  private resolveObjectKey(storagePath: string): string {
    let clean = storagePath.trim();
    if (clean.startsWith('storage/')) {
      clean = clean.substring('storage/'.length);
    }
    // Prevent path traversal
    if (clean.includes('..')) {
      throw new FileSecurityViolationError(`Path traversal attempt detected in: '${storagePath}'`);
    }
    return clean;
  }
}
