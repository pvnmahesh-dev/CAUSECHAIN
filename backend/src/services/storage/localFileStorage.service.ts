import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { Readable, Transform } from 'stream';
import { pipeline } from 'stream/promises';
import {
  IFileStorageService,
  StagedUploadResult,
  IFencingGuard,
  FileSignatureMismatchError,
  FileSecurityViolationError,
} from './fileStorage.interface';
import { FilesystemLockManager } from './filesystemLock.manager';
import { IClock, systemClock } from '../../utils/clock';

export const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50MB

export const ALLOWED_MIME_TYPES: Record<string, string> = {
  'application/pdf': 'pdf',
  'text/csv': 'csv',
  'application/json': 'json',
  'text/markdown': 'md',
  'text/x-markdown': 'md',
  'text/plain': 'txt',
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
};

/**
 * Validates actual binary signatures (magic numbers) to prevent file extension spoofing.
 */
export function validateFileSignature(
  header: Buffer,
  mimeType: string,
  originalFilename: string
): void {
  const normMime = mimeType.toLowerCase().trim();

  // If buffer is empty, cannot validate
  if (header.length === 0) {
    return;
  }

  // PDF signature: '%PDF-' (0x25, 0x50, 0x44, 0x46, 0x2D)
  if (normMime === 'application/pdf') {
    if (header.length >= 5) {
      const isPdf =
        header[0] === 0x25 &&
        header[1] === 0x50 &&
        header[2] === 0x44 &&
        header[3] === 0x46 &&
        header[4] === 0x2d;
      if (!isPdf) {
        throw new FileSignatureMismatchError(
          `File signature mismatch: File '${originalFilename}' claims to be PDF but lacks the '%PDF-' magic header.`
        );
      }
    }
    return;
  }

  // PNG signature: 0x89 0x50 0x4E 0x47 0x0D 0x0A 0x1A 0x0A
  if (normMime === 'image/png') {
    if (header.length >= 8) {
      const isPng =
        header[0] === 0x89 &&
        header[1] === 0x50 &&
        header[2] === 0x4e &&
        header[3] === 0x47 &&
        header[4] === 0x0d &&
        header[5] === 0x0a &&
        header[6] === 0x1a &&
        header[7] === 0x0a;
      if (!isPng) {
        throw new FileSignatureMismatchError(
          `File signature mismatch: File '${originalFilename}' claims to be PNG but lacks PNG magic bytes.`
        );
      }
    }
    return;
  }

  // JPEG signature: 0xFF 0xD8 0xFF
  if (normMime === 'image/jpeg' || normMime === 'image/jpg') {
    if (header.length >= 3) {
      const isJpg = header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
      if (!isJpg) {
        throw new FileSignatureMismatchError(
          `File signature mismatch: File '${originalFilename}' claims to be JPEG but lacks JPEG magic bytes.`
        );
      }
    }
    return;
  }

  // JSON format validation
  if (normMime === 'application/json') {
    let text = header.toString('utf8');
    // Strip UTF-8 BOM if present
    if (text.charCodeAt(0) === 0xfeff) {
      text = text.slice(1);
    }
    text = text.trim();
    if (text.length > 0 && !text.startsWith('{') && !text.startsWith('[')) {
      throw new FileSignatureMismatchError(
        `File signature mismatch: File '${originalFilename}' claims to be JSON but does not begin with '{' or '['.`
      );
    }
    return;
  }

  // Text types (txt, csv, md)
  if (
    normMime === 'text/plain' ||
    normMime === 'text/csv' ||
    normMime === 'text/markdown' ||
    normMime === 'text/x-markdown'
  ) {
    // Prohibit null bytes (binary executables)
    for (let i = 0; i < header.length; i++) {
      if (header[i] === 0x00) {
        throw new FileSignatureMismatchError(
          `File signature mismatch: Text file '${originalFilename}' contains null bytes (binary payload prohibited).`
        );
      }
    }

    // Windows PE check: 'MZ' (0x4D, 0x5A)
    if (header.length >= 2 && header[0] === 0x4d && header[1] === 0x5a) {
      throw new FileSignatureMismatchError(
        `File signature mismatch: Executable binary (MZ) detected in text upload '${originalFilename}'.`
      );
    }

    // Linux ELF check: 0x7F, 0x45, 0x4C, 0x46 ('\x7fELF')
    if (
      header.length >= 4 &&
      header[0] === 0x7f &&
      header[1] === 0x45 &&
      header[2] === 0x4c &&
      header[3] === 0x46
    ) {
      throw new FileSignatureMismatchError(
        `File signature mismatch: ELF binary detected in text upload '${originalFilename}'.`
      );
    }

    // Mach-O / Java Class check
    if (
      (header.length >= 4 && header[0] === 0xfe && header[1] === 0xed && header[2] === 0xfa && header[3] === 0xce) ||
      (header.length >= 4 && header[0] === 0xca && header[1] === 0xfe && header[2] === 0xba && header[3] === 0xbe)
    ) {
      throw new FileSignatureMismatchError(
        `File signature mismatch: Compiled binary detected in text upload '${originalFilename}'.`
      );
    }
  }
}

export class LocalFileStorageService implements IFileStorageService {
  private readonly storageRoot: string;
  private readonly stagingDir: string;
  private readonly quarantineDir: string;
  private readonly lockManager: FilesystemLockManager;

  constructor(customStorageRoot?: string, clock: IClock = systemClock) {
    this.storageRoot = customStorageRoot
      ? path.resolve(customStorageRoot)
      : path.resolve(process.cwd(), 'storage', 'evidence');

    this.stagingDir = path.join(this.storageRoot, '.staging');
    this.quarantineDir = path.join(this.storageRoot, '.quarantine');
    this.lockManager = new FilesystemLockManager(this.storageRoot, clock);

    this.initializeDirectories();
  }

  private initializeDirectories(): void {
    if (!fs.existsSync(this.storageRoot)) {
      fs.mkdirSync(this.storageRoot, { recursive: true });
    }
    if (!fs.existsSync(this.stagingDir)) {
      fs.mkdirSync(this.stagingDir, { recursive: true });
    }
    if (!fs.existsSync(this.quarantineDir)) {
      fs.mkdirSync(this.quarantineDir, { recursive: true });
    }
  }

  public getStorageRoot(): string {
    return this.storageRoot;
  }

  public getLockManager(): FilesystemLockManager {
    return this.lockManager;
  }

  /**
   * Prevents directory traversal attacks by ensuring the target path resides within root.
   * Also protects against null byte injection and symlink escapes.
   */
  private assertSafePath(targetPath: string): string {
    if (targetPath.includes('\0')) {
      throw new FileSecurityViolationError(`Security Violation: Null byte detected in path: ${targetPath}`);
    }
    const resolvedRoot = path.resolve(this.storageRoot);
    const resolved = path.resolve(targetPath);
    if (resolved !== resolvedRoot && !resolved.startsWith(resolvedRoot + path.sep)) {
      throw new FileSecurityViolationError(`Security Violation: Path traversal detected for path: ${targetPath}`);
    }

    // Symlink traversal protection
    if (fs.existsSync(resolved)) {
      try {
        const stat = fs.lstatSync(resolved);
        if (stat.isSymbolicLink()) {
          const real = fs.realpathSync(resolved);
          if (real !== resolvedRoot && !real.startsWith(resolvedRoot + path.sep)) {
            throw new FileSecurityViolationError(
              `Security Violation: Symbolic link traversal detected for path: ${targetPath}`
            );
          }
        }
      } catch (err: any) {
        if (err instanceof FileSecurityViolationError) throw err;
      }
    }
    return resolved;
  }

  /**
   * Validates MIME type and determines extension.
   */
  private sanitizeExtension(originalFilename: string, mimeType: string): string {
    const rawExt = path.extname(originalFilename).replace('.', '').toLowerCase();
    const mimeExt = ALLOWED_MIME_TYPES[mimeType.toLowerCase().trim()];

    if (!mimeExt) {
      throw new Error(
        `Unsupported MIME type: '${mimeType}'. Supported: ${Object.keys(ALLOWED_MIME_TYPES).join(', ')}`
      );
    }

    // Match or fallback to verified MIME extension
    if (rawExt && ['pdf', 'csv', 'json', 'md', 'txt', 'png', 'jpg', 'jpeg'].includes(rawExt)) {
      return rawExt === 'jpeg' ? 'jpg' : rawExt;
    }
    return mimeExt;
  }

  /**
   * Stages an incoming file stream, computes SHA-256 on the fly, validates magic numbers, and enforces size limit.
   */
  async stageUpload(
    stream: NodeJS.ReadableStream,
    originalFilename: string,
    mimeType: string
  ): Promise<StagedUploadResult> {
    const extension = this.sanitizeExtension(originalFilename, mimeType);
    const stagingFileName = `${crypto.randomUUID()}_${Date.now()}.tmp`;
    const stagedPath = path.join(this.stagingDir, stagingFileName);

    let bytesWritten = 0;
    const hash = crypto.createHash('sha256');
    let headerBuffer = Buffer.alloc(0);
    let signatureVerified = false;

    const sizeLimitTransform = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        bytesWritten += chunk.length;
        if (bytesWritten > MAX_FILE_SIZE_BYTES) {
          callback(new Error(`File size exceeds maximum allowed limit of 50MB (${MAX_FILE_SIZE_BYTES} bytes)`));
          return;
        }

        // Collect initial bytes for magic number validation
        if (!signatureVerified) {
          headerBuffer = Buffer.concat([headerBuffer, chunk]);
          if (headerBuffer.length >= 16) {
            try {
              validateFileSignature(headerBuffer, mimeType, originalFilename);
              signatureVerified = true;
            } catch (sigErr) {
              callback(sigErr as Error);
              return;
            }
          }
        }

        hash.update(chunk);
        callback(null, chunk);
      },
      flush(callback) {
        // If file was smaller than 16 bytes, validate accumulated header now
        if (!signatureVerified && headerBuffer.length > 0) {
          try {
            validateFileSignature(headerBuffer, mimeType, originalFilename);
            signatureVerified = true;
          } catch (sigErr) {
            callback(sigErr as Error);
            return;
          }
        }
        callback();
      },
    });

    const fileWriteStream = fs.createWriteStream(stagedPath);

    try {
      await pipeline(stream as any, sizeLimitTransform, fileWriteStream);
      const checksumSha256 = hash.digest('hex').toLowerCase();

      return {
        stagedPath,
        checksumSha256,
        fileSizeBytes: bytesWritten,
        extension,
        mimeType,
      };
    } catch (err) {
      // Clean up failed staging file
      if (fs.existsSync(stagedPath)) {
        try {
          await fs.promises.unlink(stagedPath);
        } catch {
          // ignore cleanup error
        }
      }
      throw err;
    }
  }

  /**
   * Promotes staged file to canonical storage path: `storage/evidence/{projectId}/{hash}.{ext}`.
   * If destination already exists (deduplication), unlinks staged file and reuses existing path.
   * Coordinates via cross-process filesystem lock and optional IFencingGuard.
   */
  async promoteFile(
    stagedPath: string,
    projectId: string,
    checksumSha256: string,
    extension: string,
    guard?: IFencingGuard
  ): Promise<string> {
    const sanitizedProjectId = projectId.replace(/[^a-zA-Z0-9_-]/g, '');
    const sanitizedChecksum = checksumSha256.toLowerCase().trim();
    const sanitizedExt = extension.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();

    const ownerId = guard?.ownerId || `fs_promote_${Date.now()}`;
    const fencingToken = guard?.fencingToken || 1;

    // Acquire cross-process filesystem lock for this checksum
    const fsLock = await this.lockManager.acquireLock(sanitizedChecksum, ownerId, fencingToken);

    try {
      if (guard) {
        await guard.assertValid();
      }

      const targetProjectDir = path.join(this.storageRoot, sanitizedProjectId);
      const targetFileName = `${sanitizedChecksum}.${sanitizedExt}`;
      const targetAbsolutePath = this.assertSafePath(path.join(targetProjectDir, targetFileName));

      // Canonical relative path formatted for portability
      const canonicalRelativePath = `storage/evidence/${sanitizedProjectId}/${targetFileName}`;

      await fs.promises.mkdir(targetProjectDir, { recursive: true });

      // Deduplication check: if physical file already exists, don't overwrite, clean staging
      if (fs.existsSync(targetAbsolutePath)) {
        if (fs.existsSync(stagedPath) && stagedPath !== targetAbsolutePath) {
          try {
            await fs.promises.unlink(stagedPath);
          } catch {
            // ignore
          }
        }
        return canonicalRelativePath;
      }

      if (!fs.existsSync(stagedPath)) {
        throw new Error(`Staged source file not found at: ${stagedPath}`);
      }

      // Atomically move from staging to active location with race condition containment
      try {
        await fs.promises.rename(stagedPath, targetAbsolutePath);
      } catch (renameErr: any) {
        if (fs.existsSync(targetAbsolutePath)) {
          // Destination was written concurrently by another upload worker
          if (fs.existsSync(stagedPath) && stagedPath !== targetAbsolutePath) {
            try {
              await fs.promises.unlink(stagedPath);
            } catch {
              // ignore
            }
          }
          return canonicalRelativePath;
        }
        throw renameErr;
      }

      return canonicalRelativePath;
    } finally {
      await fsLock.release();
    }
  }

  /**
   * Retrieves read stream for stored file.
   * Enforces path resolution and symlink target containment.
   */
  async getFileStream(storagePath: string): Promise<Readable> {
    const fullPath = this.resolveStoragePath(storagePath);
    if (!fs.existsSync(fullPath)) {
      throw new Error(`File not found at storage path: ${storagePath}`);
    }

    // Verify physical realpath is strictly inside storageRoot
    const realPath = fs.realpathSync(fullPath);
    const resolvedRoot = path.resolve(this.storageRoot);
    if (realPath !== resolvedRoot && !realPath.startsWith(resolvedRoot + path.sep)) {
      throw new FileSecurityViolationError('Security Violation: Symlink points outside storage root.');
    }

    return fs.createReadStream(fullPath);
  }

  /**
   * Locates an existing quarantined file by its SHA-256 checksum.
   */
  async findQuarantinedFile(checksumSha256: string): Promise<string | null> {
    const prefix = `${checksumSha256.toLowerCase().trim()}_`;
    try {
      if (!fs.existsSync(this.quarantineDir)) {
        return null;
      }
      const files = await fs.promises.readdir(this.quarantineDir);
      const match = files.find((f) => f.startsWith(prefix) && f.endsWith('.quarantine'));
      return match ? path.join(this.quarantineDir, match) : null;
    } catch {
      return null;
    }
  }

  /**
   * Evaluates whether a compensating rollback can safely proceed.
   * A stale worker must NEVER overwrite a newer worker's state or perform unsafe rollbacks.
   */
  private async canSafelyRollback(
    fullPath: string,
    quarantinePath: string,
    guard?: IFencingGuard
  ): Promise<boolean> {
    // 1. If guard is provided, verify worker still owns the valid lease with its token.
    // If the token was superseded by a newer worker or expired, rollback is strictly UNSAFE.
    if (guard) {
      const isStillValid = await guard.isValid();
      if (!isStillValid) {
        return false;
      }
    }

    // 2. If the destination active file already exists (e.g. Worker B promoted or restored a file),
    // rollback MUST NOT overwrite Worker B's active file.
    if (fs.existsSync(fullPath)) {
      return false;
    }

    // 3. The quarantine file must physically exist to be restored.
    if (!fs.existsSync(quarantinePath)) {
      return false;
    }

    return true;
  }

  /**
   * Atomically renames active file to quarantine directory.
   * Enforces cross-process filesystem lock, pre-execution guard, and safe
   * post-execution compensating rollback verification.
   */
  async quarantineFile(
    storagePath: string,
    checksumSha256: string,
    guard?: IFencingGuard
  ): Promise<string> {
    const sanitizedChecksum = checksumSha256.toLowerCase().trim();
    const ownerId = guard?.ownerId || `fs_quarantine_${Date.now()}`;
    const fencingToken = guard?.fencingToken || 1;

    // Acquire cross-process filesystem lock for this checksum
    const fsLock = await this.lockManager.acquireLock(sanitizedChecksum, ownerId, fencingToken);

    try {
      if (guard) {
        await guard.assertValid();
      }

      const fullPath = this.resolveStoragePath(storagePath);
      if (!fs.existsSync(fullPath)) {
        // Check if file was already moved to quarantine concurrently
        const existingQuarantine = await this.findQuarantinedFile(sanitizedChecksum);
        return existingQuarantine || '';
      }

      const nonce = crypto.randomUUID().slice(0, 8);
      const quarantineFilename = `${sanitizedChecksum}_${Date.now()}_${nonce}.quarantine`;
      const quarantinePath = path.join(this.quarantineDir, quarantineFilename);

      try {
        await fs.promises.rename(fullPath, quarantinePath);

        // Post-execution fencing verification: catch stalls during syscall execution
        if (guard) {
          try {
            await guard.assertValid();
          } catch (staleErr) {
            // Compensating rollback: ONLY if rollback is safe!
            const canRollback = await this.canSafelyRollback(fullPath, quarantinePath, guard);
            if (canRollback) {
              try {
                await fs.promises.rename(quarantinePath, fullPath);
              } catch (rollbackErr: any) {
                console.error(
                  `[Rollback Failed] Could not restore file after stale fencing token: ${rollbackErr.message}`
                );
              }
            } else {
              console.warn(
                `[Rollback Aborted] Refusing rollback for '${sanitizedChecksum}' because token is stale or destination state diverged.`
              );
            }
            throw staleErr;
          }
        }

        return quarantinePath;
      } catch (err: any) {
        if (guard && err.name === 'StaleFencingTokenError') {
          throw err;
        }
        if (!fs.existsSync(fullPath)) {
          // Concurrent move won race
          const existing = await this.findQuarantinedFile(sanitizedChecksum);
          return existing || '';
        }
        throw err;
      }
    } finally {
      await fsLock.release();
    }
  }

  /**
   * Restores quarantined file back to active storage.
   * Coordinates via cross-process filesystem lock and optional IFencingGuard.
   */
  async restoreQuarantinedFile(
    quarantinePath: string,
    projectId: string,
    checksumSha256: string,
    extension: string,
    guard?: IFencingGuard
  ): Promise<string> {
    const sanitizedChecksum = checksumSha256.toLowerCase().trim();
    const ownerId = guard?.ownerId || `fs_restore_${Date.now()}`;
    const fencingToken = guard?.fencingToken || 1;

    // Acquire cross-process filesystem lock for this checksum
    const fsLock = await this.lockManager.acquireLock(sanitizedChecksum, ownerId, fencingToken);

    try {
      if (guard) {
        await guard.assertValid();
      }

      this.assertSafePath(quarantinePath);

      const sanitizedProjectId = projectId.replace(/[^a-zA-Z0-9_-]/g, '');
      const sanitizedExt = extension.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
      const targetProjectDir = path.join(this.storageRoot, sanitizedProjectId);
      const targetFileName = `${sanitizedChecksum}.${sanitizedExt}`;
      const targetPath = this.assertSafePath(path.join(targetProjectDir, targetFileName));

      if (!fs.existsSync(quarantinePath)) {
        if (fs.existsSync(targetPath)) {
          return `storage/evidence/${sanitizedProjectId}/${targetFileName}`;
        }
        throw new Error(`Quarantined file not found at: ${quarantinePath}`);
      }

      await fs.promises.mkdir(targetProjectDir, { recursive: true });

      if (fs.existsSync(targetPath)) {
        // Target copy already restored or written; remove quarantine copy
        await fs.promises.unlink(quarantinePath);
      } else {
        await fs.promises.rename(quarantinePath, targetPath);
      }

      return `storage/evidence/${sanitizedProjectId}/${targetFileName}`;
    } finally {
      await fsLock.release();
    }
  }

  /**
   * Permanently purges a quarantined file.
   * Pre-execution fencing token guard and cross-process filesystem lock guarantee
   * stale workers cannot unlink files while another worker is restoring or using them.
   */
  async purgeQuarantinedFile(
    quarantinePath: string,
    guard?: IFencingGuard,
    checksumSha256?: string
  ): Promise<void> {
    this.assertSafePath(quarantinePath);

    const checksum = checksumSha256 || guard?.checksum || path.basename(quarantinePath).split('_')[0];
    const sanitizedChecksum = checksum.toLowerCase().trim();
    const ownerId = guard?.ownerId || `fs_purge_${Date.now()}`;
    const fencingToken = guard?.fencingToken || 1;

    // Acquire cross-process filesystem lock for this checksum
    const fsLock = await this.lockManager.acquireLock(sanitizedChecksum, ownerId, fencingToken);

    try {
      if (guard) {
        await guard.assertValid();
      }
      if (fs.existsSync(quarantinePath)) {
        await fs.promises.unlink(quarantinePath);
      }
    } finally {
      await fsLock.release();
    }
  }

  /**
   * Safely deletes staged file.
   */
  async deleteStagedFile(stagedPath: string): Promise<void> {
    if (fs.existsSync(stagedPath)) {
      try {
        await fs.promises.unlink(stagedPath);
      } catch {
        // ignore
      }
    }
  }

  /**
   * Verifies SHA-256 integrity hash of a stored file.
   */
  async verifyIntegrity(storagePath: string, expectedChecksum: string): Promise<boolean> {
    const fullPath = this.resolveStoragePath(storagePath);
    if (!fs.existsSync(fullPath)) {
      return false;
    }

    const hash = crypto.createHash('sha256');
    const readStream = fs.createReadStream(fullPath);

    return new Promise((resolve, reject) => {
      readStream.on('data', (chunk) => hash.update(chunk));
      readStream.on('end', () => {
        const computed = hash.digest('hex').toLowerCase();
        resolve(computed === expectedChecksum.toLowerCase().trim());
      });
      readStream.on('error', (err) => reject(err));
    });
  }

  /**
   * Checks if file exists on disk.
   */
  async fileExists(storagePath: string): Promise<boolean> {
    const fullPath = this.resolveStoragePath(storagePath);
    return fs.existsSync(fullPath);
  }

  /**
   * Converts relative storage path (e.g. storage/evidence/proj/hash.pdf) to absolute disk path.
   */
  public resolveStoragePath(storagePath: string): string {
    let cleanPath = storagePath;
    if (cleanPath.startsWith('storage/evidence/') || cleanPath.startsWith('storage\\evidence\\')) {
      cleanPath = cleanPath.replace(/^storage[/\\]evidence[/\\]/, '');
    }
    const fullPath = path.resolve(this.storageRoot, cleanPath);
    return this.assertSafePath(fullPath);
  }
}

export const localFileStorageService = new LocalFileStorageService();
