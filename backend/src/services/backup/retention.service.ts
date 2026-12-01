import fs from 'fs';
import path from 'path';
import {
  FullSystemBackupManifest,
  RetentionDeletionRecord,
  RetentionPolicy,
} from './types';

export class BackupRetentionService {
  private activeLocks = new Set<string>();

  /**
   * Acquires an in-memory lock on a backup directory to protect it from deletion
   * while an active backup or restore is operating on it.
   */
  public lockBackup(backupId: string): void {
    this.activeLocks.add(backupId);
  }

  public unlockBackup(backupId: string): void {
    this.activeLocks.delete(backupId);
  }

  public isLocked(backupId: string): boolean {
    return this.activeLocks.has(backupId);
  }

  /**
   * Recursively computes directory size in bytes.
   */
  private getDirectorySizeBytes(dirPath: string): number {
    let total = 0;
    try {
      const entries = fs.readdirSync(dirPath, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = path.join(dirPath, entry.name);
        if (entry.isDirectory()) {
          total += this.getDirectorySizeBytes(fullPath);
        } else if (entry.isFile()) {
          total += fs.statSync(fullPath).size;
        }
      }
    } catch {
      // ignore
    }
    return total;
  }

  /**
   * Enforces retention policy by count and age.
   * Invariant: Never deletes the latest valid backup.
   * Invariant: Never deletes an active or locked backup.
   * Invariant: Cannot escape configured backup root directory.
   */
  public applyRetention(policy: RetentionPolicy): RetentionDeletionRecord[] {
    const rootDir = path.resolve(policy.rootDir);
    if (!fs.existsSync(rootDir)) {
      return [];
    }

    const deletions: RetentionDeletionRecord[] = [];
    const entries = fs.readdirSync(rootDir, { withFileTypes: true });

    // Collect all valid completed backups
    const backups: Array<{
      backupId: string;
      dirPath: string;
      timestamp: Date;
      status: string;
      sizeBytes: number;
    }> = [];

    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const backupDirPath = path.join(rootDir, entry.name);

      // Verify path traversal safety: resolved path must stay within rootDir
      const resolved = path.resolve(backupDirPath);
      if (resolved !== rootDir && !resolved.startsWith(rootDir + path.sep)) {
        continue;
      }

      const manifestPath = path.join(backupDirPath, 'full_system_manifest.json');
      if (fs.existsSync(manifestPath)) {
        try {
          const manifest: FullSystemBackupManifest = JSON.parse(
            fs.readFileSync(manifestPath, 'utf8')
          );
          backups.push({
            backupId: manifest.backupId || entry.name,
            dirPath: backupDirPath,
            timestamp: new Date(manifest.timestamp || fs.statSync(manifestPath).mtime),
            status: manifest.status,
            sizeBytes: manifest.totalSizeBytes || this.getDirectorySizeBytes(backupDirPath),
          });
        } catch {
          // Unparseable manifest
        }
      }
    }

    // Sort valid backups newest to oldest
    backups.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());

    if (backups.length === 0) {
      return [];
    }

    // CRITICAL INVARIANT: The newest valid backup (index 0) is NEVER eligible for deletion
    const candidates = backups.slice(1);
    const now = Date.now();
    const maxAgeMs = policy.maxAgeDays * 24 * 60 * 60 * 1000;

    const toDelete = new Set<string>();

    // 1. Evaluate age threshold
    for (const item of candidates) {
      if (this.isLocked(item.backupId)) continue;
      const ageMs = now - item.timestamp.getTime();
      if (ageMs > maxAgeMs) {
        toDelete.add(item.backupId);
      }
    }

    // 2. Evaluate count threshold (retain maxCount backups)
    const validCount = backups.length;
    if (validCount > policy.maxCount) {
      const overflowCount = validCount - policy.maxCount;
      // Select oldest candidates from the tail
      const oldestCandidates = [...candidates].reverse();
      for (const item of oldestCandidates) {
        if (toDelete.size >= overflowCount) break;
        if (!this.isLocked(item.backupId)) {
          toDelete.add(item.backupId);
        }
      }
    }

    // Execute deletion strictly within rootDir
    for (const item of candidates) {
      if (toDelete.has(item.backupId)) {
        const resolvedPath = path.resolve(item.dirPath);
        if (!resolvedPath.startsWith(rootDir + path.sep)) {
          console.error(`[Retention Security Alert] Refusing deletion outside rootDir: ${resolvedPath}`);
          continue;
        }

        const size = this.getDirectorySizeBytes(resolvedPath);
        const ageDays = Math.round((now - item.timestamp.getTime()) / (24 * 60 * 60 * 1000));

        fs.rmSync(resolvedPath, { recursive: true, force: true });

        const record: RetentionDeletionRecord = {
          backupId: item.backupId,
          backupPath: resolvedPath,
          timestamp: new Date().toISOString(),
          ageDays,
          reason: ageDays > policy.maxAgeDays ? 'EXCEEDED_AGE' : 'EXCEEDED_COUNT',
          freedBytes: size,
        };

        deletions.push(record);
        console.log(`[Retention Audit] Deleted backup '${item.backupId}' (${ageDays} days old, freed ${size} bytes). Reason: ${record.reason}`);
      }
    }

    return deletions;
  }
}

export const backupRetentionService = new BackupRetentionService();
