import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import mongoose from 'mongoose';
import prisma from '../../config/database';
import { EvidenceDocumentModel } from '../../models/evidenceDocument.model';
import { ReconciliationAuditLogModel } from '../../models/reconciliationAuditLog.model';
import { IFileStorageService } from '../storage/fileStorage.interface';
import { activeStorageService } from '../storage/storageFactory';
import {
  ReconciliationAuditEntry,
  ReconciliationItem,
  ReconciliationReport,
} from './types';

export interface ReconciliationAuditOptions {
  projectId?: string;
  authorizeRepair?: boolean;
  backupRootDir?: string;
  actorIdentity?: string;
}

export class CrossDbReconciliationService {
  constructor(
    private readonly storageService: IFileStorageService = activeStorageService
  ) {}

  /**
   * Computes SHA-256 digest of a file streamingly.
   */
  private async computeFileSha256(filePath: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const hash = crypto.createHash('sha256');
      const stream = fs.createReadStream(filePath);
      stream.on('data', (d) => hash.update(d));
      stream.on('end', () => resolve(hash.digest('hex').toLowerCase()));
      stream.on('error', (e) => reject(e));
    });
  }

  /**
   * Executes a cross-database and storage reconciliation audit.
   * Read-only by default; repairs execute only when authorizeRepair is true.
   */
  public async runAudit(options: ReconciliationAuditOptions = {}): Promise<ReconciliationReport> {
    const items: ReconciliationItem[] = [];
    const auditTrail: ReconciliationAuditEntry[] = [];
    const isAuditOnly = !options.authorizeRepair;
    let repairedCount = 0;

    const storageRoot = this.storageService.getStorageRoot();

    // 1. Audit PostgreSQL DecisionEvidenceRefs
    const pgRefs = await prisma.decisionEvidenceRef.findMany({
      include: {
        decision: {
          select: { id: true, projectId: true },
        },
      },
    });

    const pgRefMapByMongoId = new Map<string, typeof pgRefs[0]>();
    const pgRefMapByChecksum = new Map<string, typeof pgRefs[0]>();

    for (const ref of pgRefs) {
      if (options.projectId && ref.decision.projectId !== options.projectId) {
        continue;
      }
      pgRefMapByMongoId.set(ref.mongoEvidenceId, ref);
      pgRefMapByChecksum.set(ref.checksumSha256.toLowerCase(), ref);
    }

    // 2. Audit MongoDB Evidence Documents
    const mongoQuery: any = {};
    if (options.projectId) {
      mongoQuery.project_id = options.projectId;
    }

    let mongoDocs: any[] = [];
    try {
      mongoDocs = await EvidenceDocumentModel.find(mongoQuery).lean();
    } catch {
      mongoDocs = [];
    }

    const mongoDocMapById = new Map<string, any>();
    const mongoDocMapByChecksum = new Map<string, any>();

    for (const doc of mongoDocs) {
      const docId = doc._id.toString();
      mongoDocMapById.set(docId, doc);
      mongoDocMapByChecksum.set(doc.checksum_sha256.toLowerCase(), doc);
    }

    // Check: PostgreSQL refs with missing MongoDB documents
    for (const [mongoId, pgRef] of pgRefMapByMongoId.entries()) {
      if (!mongoDocMapById.has(mongoId)) {
        items.push({
          id: `rec_missing_mongo_${pgRef.id}`,
          severity: 'CRITICAL',
          category: 'MISSING_MONGO_DOC',
          description: `PostgreSQL DecisionEvidenceRef references MongoDB document '${mongoId}' which does not exist in MongoDB.`,
          affectedEntity: {
            decisionId: pgRef.decisionId,
            projectId: pgRef.decision.projectId,
            evidenceId: mongoId,
            checksum: pgRef.checksumSha256,
          },
          recommendedAction: 'Verify decision evidence links or re-index MongoDB evidence document.',
        });
      }
    }

    // Check: MongoDB documents with missing physical files or checksum mismatches
    for (const doc of mongoDocs) {
      const storagePath = doc.storage_path;
      const expectedChecksum = doc.checksum_sha256.toLowerCase();
      const docId = doc._id.toString();

      if (!storagePath) {
        items.push({
          id: `rec_no_path_${docId}`,
          severity: 'CRITICAL',
          category: 'MISSING_PHYSICAL_FILE',
          description: `MongoDB EvidenceDocument '${docId}' lacks a storage_path attribute.`,
          affectedEntity: {
            evidenceId: docId,
            projectId: doc.project_id,
            checksum: expectedChecksum,
          },
          recommendedAction: 'Assign valid storage_path or re-upload specimen.',
        });
        continue;
      }

      const fileExists = await this.storageService.fileExists(storagePath);
      if (!fileExists) {
        // Physical file is missing from disk!
        items.push({
          id: `rec_missing_file_${docId}`,
          severity: 'CRITICAL',
          category: 'MISSING_PHYSICAL_FILE',
          description: `Physical evidence file missing on disk at '${storagePath}' for evidence '${docId}'.`,
          affectedEntity: {
            evidenceId: docId,
            projectId: doc.project_id,
            storagePath,
            checksum: expectedChecksum,
          },
          recommendedAction: 'Restore physical evidence file from the latest verified backup.',
        });
      } else {
        // Verify SHA-256 on physical file
        const resolvedPath = path.resolve(storageRoot, storagePath.replace(/^storage[/\\]evidence[/\\]/, ''));
        try {
          const actualSha256 = await this.computeFileSha256(resolvedPath);
          if (actualSha256 !== expectedChecksum) {
            items.push({
              id: `rec_checksum_mismatch_${docId}`,
              severity: 'CRITICAL',
              category: 'CHECKSUM_MISMATCH',
              description: `Integrity failure: Physical file checksum on disk (${actualSha256}) mismatches recorded evidence hash (${expectedChecksum}).`,
              affectedEntity: {
                evidenceId: docId,
                projectId: doc.project_id,
                storagePath,
                checksum: expectedChecksum,
              },
              recommendedAction: 'Quarantine corrupted file and restore authentic copy from backup.',
            });
          }
        } catch (readErr: any) {
          items.push({
            id: `rec_read_err_${docId}`,
            severity: 'CRITICAL',
            category: 'MISSING_PHYSICAL_FILE',
            description: `Could not read physical evidence file at '${storagePath}': ${readErr.message}`,
            affectedEntity: {
              evidenceId: docId,
              projectId: doc.project_id,
              storagePath,
            },
            recommendedAction: 'Verify filesystem permissions and disk health.',
          });
        }
      }

      // Check: MongoDB documents with no PostgreSQL reference (and not staged)
      if (doc.ingestion_status === 'active' && !pgRefMapByMongoId.has(docId)) {
        items.push({
          id: `rec_unlinked_mongo_${docId}`,
          severity: 'WARNING',
          category: 'ORPHANED_MONGO_DOC',
          description: `Active MongoDB EvidenceDocument '${docId}' has no linked PostgreSQL decisions.`,
          affectedEntity: {
            evidenceId: docId,
            projectId: doc.project_id,
            checksum: expectedChecksum,
            storagePath,
          },
          recommendedAction: 'Link document to an ADR or transition ingestion_status to archived.',
        });
      }
    }

    // 3. Audit Filesystem for Orphaned Files (Files on disk without MongoDB or PG records)
    if (fs.existsSync(storageRoot)) {
      const projectDirs = fs.readdirSync(storageRoot, { withFileTypes: true });
      for (const pDir of projectDirs) {
        if (!pDir.isDirectory() || pDir.name.startsWith('.')) continue;

        const pId = pDir.name;
        if (options.projectId && pId !== options.projectId) continue;

        const pPath = path.join(storageRoot, pId);
        const files = fs.readdirSync(pPath, { withFileTypes: true });

        for (const file of files) {
          if (!file.isFile()) continue;
          const cleanHash = file.name.split('.')[0].toLowerCase();

          // Check if file hash exists in MongoDB or PostgreSQL
          const inMongo = mongoDocMapByChecksum.has(cleanHash);
          const inPg = pgRefMapByChecksum.has(cleanHash);

          if (!inMongo && !inPg) {
            items.push({
              id: `rec_orphan_file_${pId}_${cleanHash}`,
              severity: 'WARNING',
              category: 'ORPHANED_PHYSICAL_FILE',
              description: `Physical file '${file.name}' in project '${pId}' has no matching database records.`,
              affectedEntity: {
                projectId: pId,
                storagePath: `storage/evidence/${pId}/${file.name}`,
                checksum: cleanHash,
              },
              recommendedAction: 'Register file as evidence specimen or move to quarantine.',
            });
          }
        }
      }
    }

    // 4. Audit Incomplete or Stalled Backup & Recovery Artifacts
    const backupRoot = options.backupRootDir || path.resolve(process.cwd(), 'backups');
    if (fs.existsSync(backupRoot)) {
      const backupDirs = fs.readdirSync(backupRoot, { withFileTypes: true });
      for (const bDir of backupDirs) {
        if (!bDir.isDirectory()) continue;
        const bPath = path.join(backupRoot, bDir.name);

        const fullManifestPath = path.join(bPath, 'full_system_manifest.json');
        if (!fs.existsSync(fullManifestPath)) {
          items.push({
            id: `rec_abandoned_backup_${bDir.name}`,
            severity: 'WARNING',
            category: 'INCOMPLETE_BACKUP',
            description: `Backup directory '${bDir.name}' is missing full_system_manifest.json (incomplete/abandoned).`,
            affectedEntity: {
              backupId: bDir.name,
              storagePath: bPath,
            },
            recommendedAction: 'Purge abandoned backup directory or complete export.',
          });
        } else {
          try {
            const manifest = JSON.parse(fs.readFileSync(fullManifestPath, 'utf8'));
            if (manifest.status === 'FAILED' || manifest.status === 'IN_PROGRESS') {
              items.push({
                id: `rec_failed_backup_${bDir.name}`,
                severity: 'INFO',
                category: 'INCOMPLETE_BACKUP',
                description: `Backup '${bDir.name}' is flagged with status '${manifest.status}'. Error: ${manifest.error || 'None'}`,
                affectedEntity: {
                  backupId: bDir.name,
                  storagePath: bPath,
                },
                recommendedAction: 'Review error details and purge if unrecoverable.',
              });
            }
          } catch {
            items.push({
              id: `rec_corrupted_manifest_${bDir.name}`,
              severity: 'WARNING',
              category: 'INCOMPLETE_BACKUP',
              description: `Backup manifest for '${bDir.name}' is corrupted / unparseable JSON.`,
              affectedEntity: {
                backupId: bDir.name,
                storagePath: bPath,
              },
              recommendedAction: 'Delete corrupted manifest directory.',
            });
          }
        }
      }
    }

    // Check for stalled staging directories
    const stagingDir = path.join(storageRoot, '.staging');
    if (fs.existsSync(stagingDir)) {
      const stagedFiles = fs.readdirSync(stagingDir);
      const staleThresholdMs = 24 * 60 * 60 * 1000; // 24 hours
      const now = Date.now();

      for (const sFile of stagedFiles) {
        const sPath = path.join(stagingDir, sFile);
        try {
          const mtime = fs.statSync(sPath).mtimeMs;
          if (now - mtime > staleThresholdMs) {
            items.push({
              id: `rec_stale_staging_${sFile}`,
              severity: 'WARNING',
              category: 'STALLED_RECOVERY',
              description: `Staged upload file '${sFile}' is older than 24 hours without being promoted or rolled back.`,
              affectedEntity: {
                storagePath: sPath,
              },
              recommendedAction: 'Clean up abandoned staging file.',
            });

            if (options.authorizeRepair) {
              let repairResult: 'SUCCESS' | 'FAILED' = 'SUCCESS';
              let failMsg: string | undefined;

              try {
                fs.unlinkSync(sPath);
                repairedCount++;
              } catch (unlinkErr: any) {
                repairResult = 'FAILED';
                failMsg = unlinkErr.message;
              }

              const auditEntry: ReconciliationAuditEntry = {
                actorIdentity: options.actorIdentity || 'system_administrator',
                timestamp: new Date().toISOString(),
                operation: 'PURGE_STALE_STAGING_FILE',
                target: sPath,
                reason: 'Staged upload file older than 24 hours without promotion or rollback',
                result: repairResult,
                failureDetails: failMsg,
              };

              auditTrail.push(auditEntry);
              await this.persistAuditEntry(auditEntry, options.projectId);
            }
          }
        } catch {}
      }
    }

    const criticalCount = items.filter((i) => i.severity === 'CRITICAL').length;
    const warningCount = items.filter((i) => i.severity === 'WARNING').length;
    const infoCount = items.filter((i) => i.severity === 'INFO').length;

    // In audit-only mode, retrieve recent durable audit trail if available
    const resolvedAuditTrail = isAuditOnly
      ? await this.getDurableAuditTrail({ projectId: options.projectId, limit: 50 })
      : auditTrail;

    const report: ReconciliationReport = {
      generatedAt: new Date().toISOString(),
      isAuditOnly,
      totalIssues: items.length,
      criticalCount,
      warningCount,
      infoCount,
      items,
      repairedCount: isAuditOnly ? undefined : repairedCount,
      auditTrail: resolvedAuditTrail.length > 0 ? resolvedAuditTrail : undefined,
      summary: `Cross-database audit completed. ${items.length} issue(s) detected: ${criticalCount} critical, ${warningCount} warnings, ${infoCount} info. Mode: ${isAuditOnly ? 'READ_ONLY_AUDIT' : 'AUTHORIZED_REPAIR'}.`,
    };

    return report;
  }

  /**
   * Persists an audit entry to both durable synchronous filesystem storage (.audit/reconciliation_audit.jsonl)
   * and MongoDB collection 'reconciliation_audit_logs'.
   * Ensures every entry has a stable auditId for deduplication and tracks sync status.
   */
  public async persistAuditEntry(
    entry: ReconciliationAuditEntry,
    projectId?: string
  ): Promise<{
    auditId: string;
    syncStatus: 'DUAL_PERSISTED' | 'FILE_ONLY' | 'MONGO_ONLY';
    fsPersisted: boolean;
    mongoPersisted: boolean;
  }> {
    if (!entry.auditId) {
      entry.auditId = `rec_audit_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    }

    let fsPersisted = false;
    let mongoPersisted = false;
    let fsError: string | undefined;
    let mongoError: string | undefined;

    // 1. Durable synchronous filesystem persistence (append-only JSONL with fsync)
    try {
      const storageRoot = this.storageService.getStorageRoot();
      const auditDir = path.join(storageRoot, '.audit');
      if (!fs.existsSync(auditDir)) {
        fs.mkdirSync(auditDir, { recursive: true });
      }
      const auditFile = path.join(auditDir, 'reconciliation_audit.jsonl');
      const line = JSON.stringify({ ...entry, projectId }) + '\n';
      const fd = fs.openSync(auditFile, 'a');
      try {
        fs.writeSync(fd, line);
        fs.fsyncSync(fd);
        fsPersisted = true;
      } finally {
        fs.closeSync(fd);
      }
    } catch (err: any) {
      fsError = err.message;
    }

    // 2. Durable MongoDB persistence (Mongoose model, immutable append-only with unique audit_id)
    try {
      if (mongoose.connection.readyState === 1) {
        await ReconciliationAuditLogModel.create({
          audit_id: entry.auditId,
          actor_identity: entry.actorIdentity,
          operation: entry.operation,
          target: entry.target,
          reason: entry.reason,
          result: entry.result,
          failure_details: entry.failureDetails,
          project_id: projectId,
          sync_status: fsPersisted ? 'DUAL_PERSISTED' : 'MONGO_ONLY',
        });
        mongoPersisted = true;
      }
    } catch (err: any) {
      if (err.code === 11000) {
        // Idempotent duplicate event prevention: already persisted with this audit_id
        mongoPersisted = true;
      } else {
        mongoError = err.message;
      }
    }

    const syncStatus: 'DUAL_PERSISTED' | 'FILE_ONLY' | 'MONGO_ONLY' =
      fsPersisted && mongoPersisted
        ? 'DUAL_PERSISTED'
        : fsPersisted
        ? 'FILE_ONLY'
        : 'MONGO_ONLY';

    entry.syncStatus = syncStatus;

    if (!fsPersisted && !mongoPersisted) {
      throw new Error(
        `Critical Audit Failure: Unable to persist reconciliation audit record to filesystem journal (${fsError}) or MongoDB (${mongoError}).`
      );
    }

    return {
      auditId: entry.auditId,
      syncStatus,
      fsPersisted,
      mongoPersisted,
    };
  }

  /**
   * Recovers and synchronizes pending file-only audit entries to MongoDB once MongoDB connectivity is restored.
   * Deduplicates using unique audit_id.
   */
  public async syncPendingAuditEntries(): Promise<{ syncedCount: number; alreadySyncedCount: number }> {
    if (mongoose.connection.readyState !== 1) {
      return { syncedCount: 0, alreadySyncedCount: 0 };
    }

    let syncedCount = 0;
    let alreadySyncedCount = 0;

    try {
      const storageRoot = this.storageService.getStorageRoot();
      const auditFile = path.join(storageRoot, '.audit', 'reconciliation_audit.jsonl');
      if (!fs.existsSync(auditFile)) {
        return { syncedCount: 0, alreadySyncedCount: 0 };
      }

      const lines = fs.readFileSync(auditFile, 'utf8').split('\n').filter(Boolean);
      for (const line of lines) {
        try {
          const entry = JSON.parse(line);
          const auditId = entry.auditId || `legacy_${entry.timestamp}_${path.basename(entry.target)}`;
          const existing = await ReconciliationAuditLogModel.findOne({ audit_id: auditId });
          if (existing) {
            alreadySyncedCount++;
            continue;
          }

          await ReconciliationAuditLogModel.create({
            audit_id: auditId,
            actor_identity: entry.actorIdentity,
            operation: entry.operation,
            target: entry.target,
            reason: entry.reason,
            result: entry.result,
            failure_details: entry.failureDetails,
            project_id: entry.projectId,
            sync_status: 'DUAL_PERSISTED',
          });
          syncedCount++;
        } catch {
          // Skip malformed entries
        }
      }
    } catch {}

    return { syncedCount, alreadySyncedCount };
  }

  /**
   * Retrieves durable reconciliation audit trail across process restarts from MongoDB and JSONL backup.
   * Merges and deduplicates records by auditId.
   */
  public async getDurableAuditTrail(
    options: { projectId?: string; limit?: number } = {}
  ): Promise<ReconciliationAuditEntry[]> {
    const entryMap = new Map<string, ReconciliationAuditEntry>();
    const limit = options.limit || 100;

    // 1. Try querying MongoDB if connected
    try {
      if (mongoose.connection.readyState === 1) {
        const query: any = {};
        if (options.projectId) {
          query.project_id = options.projectId;
        }
        const docs = await ReconciliationAuditLogModel.find(query)
          .sort({ created_at: -1 })
          .limit(limit)
          .lean();

        for (const d of docs) {
          const key = d.audit_id || `${d.created_at?.toISOString()}_${d.target}`;
          entryMap.set(key, {
            auditId: d.audit_id,
            actorIdentity: d.actor_identity,
            timestamp: d.created_at ? new Date(d.created_at).toISOString() : new Date().toISOString(),
            operation: d.operation,
            target: d.target,
            reason: d.reason,
            result: d.result as 'SUCCESS' | 'FAILED',
            failureDetails: d.failure_details,
            syncStatus: d.sync_status as any,
          });
        }
      }
    } catch {
      // Fall through to filesystem log
    }

    // 2. Query durable filesystem JSONL log
    try {
      const storageRoot = this.storageService.getStorageRoot();
      const auditFile = path.join(storageRoot, '.audit', 'reconciliation_audit.jsonl');
      if (fs.existsSync(auditFile)) {
        const lines = fs.readFileSync(auditFile, 'utf8').split('\n').filter(Boolean);
        for (let i = lines.length - 1; i >= 0; i--) {
          try {
            const parsed = JSON.parse(lines[i]);
            if (!options.projectId || parsed.projectId === options.projectId) {
              const key = parsed.auditId || `${parsed.timestamp}_${parsed.target}`;
              if (!entryMap.has(key)) {
                entryMap.set(key, {
                  auditId: parsed.auditId,
                  actorIdentity: parsed.actorIdentity,
                  timestamp: parsed.timestamp,
                  operation: parsed.operation,
                  target: parsed.target,
                  reason: parsed.reason,
                  result: parsed.result,
                  failureDetails: parsed.failureDetails,
                  syncStatus: parsed.syncStatus || 'FILE_ONLY',
                });
              }
            }
          } catch {}
        }
      }
    } catch {}

    const sorted = Array.from(entryMap.values()).sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );

    return sorted.slice(0, limit);
  }
}

export const crossDbReconciliationService = new CrossDbReconciliationService();
