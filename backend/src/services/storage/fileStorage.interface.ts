import { Readable } from 'stream';

export interface IFencingGuard {
  checksum: string;
  ownerId: string;
  fencingToken: number;
  assertValid: () => Promise<void>;
  isValid: () => Promise<boolean>;
}

export interface StagedUploadResult {
  stagedPath: string;
  checksumSha256: string;
  fileSizeBytes: number;
  extension: string;
  mimeType: string;
}

export interface IFileStorageService {
  /**
   * Stages an uploaded file stream into a temporary staging location.
   * Computes SHA-256 on the fly, enforces size limit (50MB), and validates MIME/extension.
   */
  stageUpload(
    stream: NodeJS.ReadableStream,
    originalFilename: string,
    mimeType: string
  ): Promise<StagedUploadResult>;

  /**
   * Promotes a staged file to active storage at `storage/evidence/{projectId}/{hash}.{ext}`.
   * Handles deduplication: if the destination file already exists, the staged file is cleaned up.
   * Returns the canonical relative storage path (e.g. `storage/evidence/{projectId}/{hash}.{ext}`).
   */
  promoteFile(
    stagedPath: string,
    projectId: string,
    checksumSha256: string,
    extension: string,
    guard?: IFencingGuard
  ): Promise<string>;

  /**
   * Retrieves a readable stream for a stored file.
   * Prevents path traversal and validates file existence.
   */
  getFileStream(storagePath: string): Promise<Readable>;

  /**
   * Atomically renames an active file to `.quarantine/{checksum}_{timestamp}_{nonce}.quarantine`.
   * Enforces pre- and post-execution fencing guards to prevent stale workers from executing
   * destructive filesystem changes.
   * Returns the quarantine path.
   */
  quarantineFile(
    storagePath: string,
    checksumSha256: string,
    guard?: IFencingGuard
  ): Promise<string>;

  /**
   * Restores a quarantined file back to active storage if a reference appears.
   */
  restoreQuarantinedFile(
    quarantinePath: string,
    projectId: string,
    checksumSha256: string,
    extension: string,
    guard?: IFencingGuard
  ): Promise<string>;

  /**
   * Permanently purges a file from quarantine after verification of zero references.
   * Enforces pre-execution fencing guard and cross-process filesystem lock.
   */
  purgeQuarantinedFile(
    quarantinePath: string,
    guard?: IFencingGuard,
    checksumSha256?: string
  ): Promise<void>;

  /**
   * Locates an existing quarantined file by its SHA-256 checksum.
   */
  findQuarantinedFile(checksumSha256: string): Promise<string | null>;

  /**
   * Deletes a staged file (used in pre-commit rollback).
   */
  deleteStagedFile(stagedPath: string): Promise<void>;

  /**
   * Verifies the SHA-256 checksum of an existing file.
   */
  verifyIntegrity(storagePath: string, expectedChecksum: string): Promise<boolean>;

  /**
   * Checks whether a file exists at the given relative storage path.
   */
  fileExists(storagePath: string): Promise<boolean>;

  /**
   * Returns the root storage directory.
   */
  getStorageRoot(): string;
}

export class FileSignatureMismatchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FileSignatureMismatchError';
  }
}

export class FileSecurityViolationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FileSecurityViolationError';
  }
}

/**
 * Cloud Storage Abstraction Interface (prepared for S3/GCS/Azure Blob migration)
 */
export interface CloudStorageConfig {
  bucket: string;
  region: string;
  prefix?: string;
  endpoint?: string;
  serverSideEncryption?: 'AES256' | 'aws:kms';
}

export interface CloudObjectMetadata {
  key: string;
  checksumSha256: string;
  contentLength: number;
  contentType: string;
  lastModified?: Date;
}

export interface ICloudStorageAdapter {
  uploadObject(key: string, stream: NodeJS.ReadableStream, metadata: Record<string, string>): Promise<string>;
  getObjectStream(key: string): Promise<Readable>;
  deleteObject(key: string): Promise<void>;
  headObject(key: string): Promise<CloudObjectMetadata | null>;
  generatePresignedDownloadUrl(key: string, expiresInSeconds: number): Promise<string>;
}
