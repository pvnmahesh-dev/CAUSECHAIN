import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { pipeline } from 'stream/promises';
import { IFileStorageService } from '../storage/fileStorage.interface';
import { activeStorageService } from '../storage/storageFactory';
import { EvidenceDocumentModel } from '../../models/evidenceDocument.model';
import {
  EvidenceBackupManifest,
  EvidenceFileItem,
  RestoreJournal,
  RestoreJournalFileEntry,
  RestoreOptions,
  RestoreResult,
} from './types';

/**
 * Validates that targetPath resolves strictly within rootDir.
 * Protects against parent directory traversal, sibling prefix escapes, and symlink escapes.
 */
export function assertPathContained(targetPath: string, rootDir: string): string {
  if (targetPath.includes('\0')) {
    throw new Error(`Path containment violation: Null byte detected in path '${targetPath}'`);
  }

  const resolvedRoot = path.resolve(rootDir);
  const resolvedTarget = path.resolve(targetPath);

  // 0. Encoded path traversal check
  let decoded = targetPath;
  try {
    decoded = decodeURIComponent(targetPath);
  } catch {
    // Keep targetPath if malformed URI component
  }
  if (decoded !== targetPath) {
    if (decoded.includes('\0')) {
      throw new Error(`Path containment violation: Null byte detected in decoded path '${targetPath}'`);
    }
    const resolvedDecoded = path.resolve(rootDir, decoded);
    const relDecoded = path.relative(resolvedRoot, resolvedDecoded);
    if (relDecoded.startsWith('..') || path.isAbsolute(relDecoded)) {
      throw new Error(`Path containment violation: Encoded path traversal detected for '${targetPath}'`);
    }
  }

  // 1. Sibling-prefix escape check (e.g. /storage/evidence vs /storage/evidence_escape)
  if (
    resolvedTarget.startsWith(resolvedRoot) &&
    resolvedTarget !== resolvedRoot &&
    !resolvedTarget.startsWith(resolvedRoot + path.sep)
  ) {
    throw new Error(`Path containment violation: Sibling prefix escape detected for '${targetPath}'`);
  }

  // 2. Relative containment check
  const rel = path.relative(resolvedRoot, resolvedTarget);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error(`Path containment violation: Target path '${targetPath}' resolves outside root directory '${rootDir}'`);
  }

  // 3. Inspect existing ancestor components for symlinks escaping root
  let existingAncestor = resolvedTarget;
  while (
    !fs.existsSync(existingAncestor) &&
    existingAncestor !== resolvedRoot &&
    existingAncestor !== path.dirname(existingAncestor)
  ) {
    existingAncestor = path.dirname(existingAncestor);
  }

  if (fs.existsSync(existingAncestor)) {
    const canonicalAncestor = fs.realpathSync(existingAncestor);
    const canonicalRoot = fs.existsSync(resolvedRoot) ? fs.realpathSync(resolvedRoot) : resolvedRoot;
    const relCanonical = path.relative(canonicalRoot, canonicalAncestor);
    if (relCanonical.startsWith('..') || path.isAbsolute(relCanonical)) {
      throw new Error(`Symlink traversal violation: Path '${targetPath}' resolves through symlinks outside canonical root '${canonicalRoot}'`);
    }
    if (canonicalAncestor !== canonicalRoot && !canonicalAncestor.startsWith(canonicalRoot + path.sep)) {
      throw new Error(`Symlink traversal violation: Sibling symlink escape detected for '${targetPath}'`);
    }
  }

  // 4. Reject if target itself is a symlink
  if (fs.existsSync(resolvedTarget) && fs.lstatSync(resolvedTarget).isSymbolicLink()) {
    throw new Error(`Symlink destination rejected: Target path '${targetPath}' is a symbolic link.`);
  }

  return resolvedTarget;
}

export class EvidenceFileBackupService {
  constructor(
    private readonly storageService: IFileStorageService = activeStorageService
  ) { }

  /**
   * Computes SHA-256 digest of a file streamingly.
   */
  public async computeFileSha256(filePath: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const hash = crypto.createHash('sha256');
      const stream = fs.createReadStream(filePath);
      stream.on('data', (chunk) => hash.update(chunk));
      stream.on('end', () => resolve(hash.digest('hex').toLowerCase()));
      stream.on('error', (err) => reject(err));
    });
  }

  /**
   * Synchronously persists durable journal state to disk with fsync for crash-durability.
   */
  private persistJournal(journalPath: string, journal: RestoreJournal): void {
    const dir = path.dirname(journalPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    journal.updatedAt = new Date().toISOString();
    const payload = JSON.stringify(journal, null, 2);
    const fd = fs.openSync(journalPath, 'w');
    try {
      fs.writeSync(fd, payload, 0, 'utf8');
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
  }

  /**
   * Deterministically recovers an interrupted restore operation from on-disk journal.
   */
  public recoverInterruptedRestore(
    targetStorageRoot: string,
    backupId: string
  ): { status: string; details: string; recoveredFiles: number } {
    const journalDir = path.join(targetStorageRoot, '.restore_journals');
    const journalPath = path.join(journalDir, `${backupId}.journal.json`);

    if (!fs.existsSync(journalPath)) {
      return {
        status: 'SKIPPED',
        details: `No active restore journal found for backup '${backupId}'.`,
        recoveredFiles: 0,
      };
    }

    const journal: RestoreJournal = JSON.parse(fs.readFileSync(journalPath, 'utf8'));
    let recoveredCount = 0;

    try {
      if (journal.state === 'COMMITTED') {
        const stagingRoot = path.join(targetStorageRoot, '.staging_restore', backupId);
        const rollbackRoot = path.join(targetStorageRoot, '.rollback_restore', backupId);
        if (fs.existsSync(stagingRoot)) fs.rmSync(stagingRoot, { recursive: true, force: true });
        if (fs.existsSync(rollbackRoot)) fs.rmSync(rollbackRoot, { recursive: true, force: true });
        fs.unlinkSync(journalPath);
        return {
          status: 'FINALIZED',
          details: `Interrupted post-commit cleanup finalized for backup '${backupId}'.`,
          recoveredFiles: 0,
        };
      }

      journal.state = 'ROLLBACK_REQUIRED';
      this.persistJournal(journalPath, journal);

      for (const file of journal.files) {
        if (file.promoted) {
          if (file.isNew) {
            if (fs.existsSync(file.activeTargetFile)) {
              fs.unlinkSync(file.activeTargetFile);
              recoveredCount++;
            }
          } else if (file.rollbackPath && fs.existsSync(file.rollbackPath)) {
            fs.copyFileSync(file.rollbackPath, file.activeTargetFile);
            recoveredCount++;
          }
        } else {
          // Unpromoted or interrupted mid-promotion: purge partial new file or restore existing
          if (file.isNew) {
            if (fs.existsSync(file.activeTargetFile)) {
              fs.unlinkSync(file.activeTargetFile);
              recoveredCount++;
            }
          } else if (file.rollbackPath && fs.existsSync(file.rollbackPath) && fs.existsSync(file.activeTargetFile)) {
            fs.copyFileSync(file.rollbackPath, file.activeTargetFile);
            recoveredCount++;
          }
        }
      }

      const stagingRoot = path.join(targetStorageRoot, '.staging_restore', backupId);
      const rollbackRoot = path.join(targetStorageRoot, '.rollback_restore', backupId);
      if (fs.existsSync(stagingRoot)) fs.rmSync(stagingRoot, { recursive: true, force: true });
      if (fs.existsSync(rollbackRoot)) fs.rmSync(rollbackRoot, { recursive: true, force: true });

      journal.state = 'ROLLED_BACK';
      this.persistJournal(journalPath, journal);
      fs.unlinkSync(journalPath);

      return {
        status: 'ROLLED_BACK',
        details: `Crash recovery successfully rolled back ${recoveredCount} promoted or partially modified file(s) for backup '${backupId}'.`,
        recoveredFiles: recoveredCount,
      };
    } catch (err: any) {
      journal.state = 'ROLLBACK_REQUIRED';
      journal.error = `Crash recovery failed: ${err.message}`;
      this.persistJournal(journalPath, journal);
      throw new Error(`Unrecoverable restore operation for backup '${backupId}': ${err.message}. Administrator intervention required.`);
    }
  }

  /**
   * Scans for and recovers any interrupted restore journals found in targetStorageRoot.
   */
  public recoverAllInterruptedRestores(
    targetStorageRoot: string
  ): Array<{ backupId: string; status: string; details: string }> {
    const journalDir = path.join(targetStorageRoot, '.restore_journals');
    if (!fs.existsSync(journalDir)) return [];

    const files = fs.readdirSync(journalDir);
    const results: Array<{ backupId: string; status: string; details: string }> = [];

    for (const f of files) {
      if (f.endsWith('.journal.json')) {
        const backupId = f.replace('.journal.json', '');
        try {
          const res = this.recoverInterruptedRestore(targetStorageRoot, backupId);
          results.push({ backupId, status: res.status, details: res.details });
        } catch (err: any) {
          results.push({ backupId, status: 'UNRECOVERABLE', details: err.message });
        }
      }
    }

    return results;
  }

  /**
   * Backs up all registered and physical evidence files using streaming I/O.
   * Calculates SHA-256 on the fly without loading files into memory.
   */
  public async createBackup(
    backupDir: string,
    backupId: string
  ): Promise<EvidenceBackupManifest> {
    const startTime = Date.now();

    const stagingDir = path.join(backupDir, '.staging_evidence');
    const finalEvidenceDir = path.join(backupDir, 'evidence_payload');

    if (!fs.existsSync(stagingDir)) {
      fs.mkdirSync(stagingDir, { recursive: true });
    }

    // Query active and archived evidence documents from MongoDB
    let docs: any[] = [];
    try {
      docs = await EvidenceDocumentModel.find({
        ingestion_status: { $in: ['active', 'staged', 'archived'] },
      }).lean();
    } catch {
      docs = [];
    }

    const backedUpItems: EvidenceFileItem[] = [];
    let totalSizeBytes = 0;
    const aggregateHasher = crypto.createHash('sha256');

    try {
      for (const doc of docs) {
        const storagePath = doc.storage_path;
        if (!storagePath) continue;

        const exists = await this.storageService.fileExists(storagePath);
        if (!exists) {
          continue;
        }

        const projectId = doc.project_id || 'unassigned';
        const cleanProjectId = projectId.replace(/[^a-zA-Z0-9_-]/g, '');
        const fileName = doc.file_name || path.basename(storagePath);
        const cleanFileName = path.basename(storagePath);

        const projectStagingDir = path.join(stagingDir, cleanProjectId);
        if (!fs.existsSync(projectStagingDir)) {
          fs.mkdirSync(projectStagingDir, { recursive: true });
        }

        const destFilePath = path.join(projectStagingDir, cleanFileName);
        const readStream = await this.storageService.getFileStream(storagePath);
        const writeStream = fs.createWriteStream(destFilePath);

        await pipeline(readStream, writeStream);

        const computedSha256 = await this.computeFileSha256(destFilePath);
        const fileBytes = fs.statSync(destFilePath).size;
        aggregateHasher.update(computedSha256);
        totalSizeBytes += fileBytes;

        const relativeBackupPath = path.posix.join(
          'evidence_payload',
          cleanProjectId,
          cleanFileName
        );

        backedUpItems.push({
          evidenceId: doc._id.toString(),
          projectId: cleanProjectId,
          originalStorageKey: storagePath,
          relativeBackupPath,
          checksumSha256: computedSha256,
          fileSizeBytes: fileBytes,
          mimeType: doc.mime_type || 'application/octet-stream',
          fileName,
        });
      }

      // If no docs in MongoDB, scan filesystem root for physical evidence files
      if (backedUpItems.length === 0) {
        const storageRoot = this.storageService.getStorageRoot();
        if (fs.existsSync(storageRoot)) {
          const projectFolders = fs.readdirSync(storageRoot);
          for (const pFolder of projectFolders) {
            if (pFolder.startsWith('.')) continue; // skip .staging, .quarantine
            const projectDir = path.join(storageRoot, pFolder);
            if (fs.statSync(projectDir).isDirectory()) {
              const files = fs.readdirSync(projectDir);
              for (const file of files) {
                const srcPath = path.join(projectDir, file);
                if (fs.statSync(srcPath).isFile()) {
                  const targetDir = path.join(stagingDir, pFolder);
                  if (!fs.existsSync(targetDir)) {
                    fs.mkdirSync(targetDir, { recursive: true });
                  }
                  const destPath = path.join(targetDir, file);
                  const readStream = fs.createReadStream(srcPath);
                  const writeStream = fs.createWriteStream(destPath);

                  await pipeline(readStream, writeStream);

                  const computedSha256 = await this.computeFileSha256(destPath);
                  const fileBytes = fs.statSync(destPath).size;
                  aggregateHasher.update(computedSha256);
                  totalSizeBytes += fileBytes;

                  backedUpItems.push({
                    evidenceId: file.split('.')[0] || 'fs_specimen',
                    projectId: pFolder,
                    originalStorageKey: `storage/evidence/${pFolder}/${file}`,
                    relativeBackupPath: path.posix.join('evidence_payload', pFolder, file),
                    checksumSha256: computedSha256,
                    fileSizeBytes: fileBytes,
                    mimeType: 'application/octet-stream',
                    fileName: file,
                  });
                }
              }
            }
          }
        }
      }

      // Atomically move from staging to final payload directory
      if (fs.existsSync(finalEvidenceDir)) {
        fs.rmSync(finalEvidenceDir, { recursive: true, force: true });
      }
      fs.renameSync(stagingDir, finalEvidenceDir);

      const durationMs = Date.now() - startTime;
      const aggregateChecksum = aggregateHasher.digest('hex').toLowerCase();

      const manifest: EvidenceBackupManifest = {
        backupId,
        component: 'evidence_files',
        timestamp: new Date().toISOString(),
        totalFiles: backedUpItems.length,
        totalSizeBytes,
        checksumSha256: aggregateChecksum,
        fileName: 'evidence_payload',
        executionDurationMs: durationMs,
        files: backedUpItems,
        status: 'COMPLETED',
      };

      const manifestPath = path.join(backupDir, 'evidence_manifest.json');
      fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');

      return manifest;
    } catch (err: any) {
      if (fs.existsSync(stagingDir)) {
        try {
          fs.rmSync(stagingDir, { recursive: true, force: true });
        } catch { }
      }

      const durationMs = Date.now() - startTime;
      const failedManifest: EvidenceBackupManifest = {
        backupId,
        component: 'evidence_files',
        timestamp: new Date().toISOString(),
        totalFiles: 0,
        totalSizeBytes: 0,
        checksumSha256: '',
        fileName: 'evidence_payload',
        executionDurationMs: durationMs,
        files: [],
        status: 'FAILED',
        error: err.message,
      };

      const manifestPath = path.join(backupDir, 'evidence_manifest.json');
      fs.writeFileSync(manifestPath, JSON.stringify(failedManifest, null, 2), 'utf8');
      throw err;
    }
  }

  /**
   * Restores physical evidence files from backup with pre-restoration SHA-256 verification.
   * Employs strict path containment, overwrite protection, two-phase staging, and a durable
   * on-disk journal for deterministic crash recovery.
   */
  public async restoreBackup(
    backupDir: string,
    options: RestoreOptions = {}
  ): Promise<RestoreResult> {
    const startTime = Date.now();
    const manifestPath = path.join(backupDir, 'evidence_manifest.json');

    if (!fs.existsSync(manifestPath)) {
      throw new Error(`Evidence backup manifest not found at: ${manifestPath}`);
    }

    const manifest: EvidenceBackupManifest = JSON.parse(
      fs.readFileSync(manifestPath, 'utf8')
    );

    if (manifest.status !== 'COMPLETED') {
      throw new Error(`Cannot restore evidence backup with status '${manifest.status}'.`);
    }

    const targetStorageRoot =
      options.targetStorageRoot || this.storageService.getStorageRoot();

    // 1. Verify all backed up files in the archive BEFORE touching target storage
    for (const item of manifest.files) {
      const backupFileOnDisk = path.join(backupDir, item.relativeBackupPath);
      if (!fs.existsSync(backupFileOnDisk)) {
        throw new Error(
          `Corrupted evidence backup: File missing from archive payload: ${item.relativeBackupPath}`
        );
      }

      const currentSha256 = await this.computeFileSha256(backupFileOnDisk);
      if (currentSha256 !== item.checksumSha256) {
        throw new Error(
          `Corrupted evidence file detected! Checksum mismatch for ${item.relativeBackupPath}. Expected: ${item.checksumSha256}, Actual: ${currentSha256}`
        );
      }
    }

    // 2. Stage verified files into a temporary staging location inside target storage
    const restoreStagingRoot = path.join(targetStorageRoot, '.staging_restore', manifest.backupId);
    const rollbackRoot = path.join(targetStorageRoot, '.rollback_restore', manifest.backupId);
    const journalDir = path.join(targetStorageRoot, '.restore_journals');
    const journalPath = path.join(journalDir, `${manifest.backupId}.journal.json`);

    if (!fs.existsSync(restoreStagingRoot)) {
      fs.mkdirSync(restoreStagingRoot, { recursive: true });
    }

    for (const item of manifest.files) {
      const backupFileOnDisk = path.join(backupDir, item.relativeBackupPath);
      const cleanProjectId = item.projectId.replace(/[^a-zA-Z0-9_-]/g, '');
      const cleanFileName = path.basename(item.originalStorageKey);

      const stagingTargetDir = path.join(restoreStagingRoot, cleanProjectId);
      if (!fs.existsSync(stagingTargetDir)) {
        fs.mkdirSync(stagingTargetDir, { recursive: true });
      }

      const stagingTargetFile = path.join(stagingTargetDir, cleanFileName);
      fs.copyFileSync(backupFileOnDisk, stagingTargetFile);

      // Re-verify checksum at staging target
      const stagedSha256 = await this.computeFileSha256(stagingTargetFile);
      if (stagedSha256 !== item.checksumSha256) {
        throw new Error(`Staging copy verification failed for ${stagingTargetFile}`);
      }
    }

    // 3. Prepare durable journal entries with strict path containment and overwrite protection
    const journalEntries: RestoreJournalFileEntry[] = [];

    for (const item of manifest.files) {
      const cleanProjectId = item.projectId.replace(/[^a-zA-Z0-9_-]/g, '');
      const cleanFileName = path.basename(item.originalStorageKey);

      const stagedFile = path.join(restoreStagingRoot, cleanProjectId, cleanFileName);
      const activeProjectDir = path.join(targetStorageRoot, cleanProjectId);
      const rawTargetFile = path.join(activeProjectDir, cleanFileName);

      // Strict path containment: rejects traversal, sibling-prefix escapes, and symlinks
      const activeTargetFile = assertPathContained(rawTargetFile, targetStorageRoot);

      // Destructive overwrite protection
      const exists = fs.existsSync(activeTargetFile);
      let rollbackPath: string | undefined;

      if (exists) {
        const existingSha = await this.computeFileSha256(activeTargetFile);
        if (existingSha !== item.checksumSha256 && !options.allowDestructiveOverwrite) {
          throw new Error(
            `Destructive overwrite violation: Destination file '${cleanFileName}' in project '${cleanProjectId}' already exists with divergent checksum. Explicit allowDestructiveOverwrite required.`
          );
        }

        // Back up existing file to rollback directory before overwriting
        if (!fs.existsSync(rollbackRoot)) {
          fs.mkdirSync(rollbackRoot, { recursive: true });
        }
        rollbackPath = path.join(rollbackRoot, `${cleanProjectId}_${cleanFileName}.bak`);
        fs.copyFileSync(activeTargetFile, rollbackPath);
      }

      journalEntries.push({
        stagedPath: stagedFile,
        activeTargetFile,
        checksumSha256: item.checksumSha256,
        isNew: !exists,
        rollbackPath,
        promoted: false,
      });
    }

    const journal: RestoreJournal = {
      backupId: manifest.backupId,
      state: 'PREPARED',
      targetStorageRoot,
      files: journalEntries,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Durable journal write: PREPARED
    this.persistJournal(journalPath, journal);

    // Transition to PROMOTING state
    journal.state = 'PROMOTING';
    this.persistJournal(journalPath, journal);

    let restoredCount = 0;

    try {
      for (const entry of journal.files) {
        const activeDir = path.dirname(entry.activeTargetFile);
        if (!fs.existsSync(activeDir)) {
          fs.mkdirSync(activeDir, { recursive: true });
        }

        fs.copyFileSync(entry.stagedPath, entry.activeTargetFile);
        entry.promoted = true;
        this.persistJournal(journalPath, journal);
        restoredCount++;
      }

      // Transition to COMMITTED state
      journal.state = 'COMMITTED';
      this.persistJournal(journalPath, journal);

      // Clean up staging, rollback, and journal on full success
      fs.rmSync(restoreStagingRoot, { recursive: true, force: true });
      if (fs.existsSync(rollbackRoot)) {
        fs.rmSync(rollbackRoot, { recursive: true, force: true });
      }
      if (fs.existsSync(journalPath)) {
        fs.unlinkSync(journalPath);
      }

      const durationMs = Date.now() - startTime;
      return {
        backupId: manifest.backupId,
        component: 'evidence_files',
        durationMs,
        verified: true,
        restoredEntities: restoredCount,
        status: 'SUCCESS',
        details: `Evidence files restored: ${restoredCount} files verified and promoted with durable journal.`,
      };
    } catch (err: any) {
      // Execute deterministic rollback via crash recovery
      this.recoverInterruptedRestore(targetStorageRoot, manifest.backupId);
      throw err;
    }
  }
}

export const evidenceFileBackupService = new EvidenceFileBackupService();
