import { Request, Response, NextFunction } from 'express';
import path from 'path';
import fs from 'fs';
import { backupOrchestratorService } from '../services/backup/backupOrchestrator.service';
import { crossDbReconciliationService } from '../services/backup/crossDbReconciliation.service';

const SAFE_BACKUP_ID_REGEX = /^[a-zA-Z0-9_-]+$/;

export class BackupController {
  /**
   * POST /api/admin/backups
   * Triggers a full coordinated system backup across PostgreSQL, MongoDB, and Evidence storage.
   */
  public async triggerBackup(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const manifest = await backupOrchestratorService.executeFullBackup();
      res.status(201).json({
        success: true,
        data: manifest,
        message: `Full system backup '${manifest.backupId}' completed successfully.`,
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/admin/backups
   * Lists all available full system backup manifests.
   */
  public listBackups(_req: Request, res: Response, next: NextFunction): void {
    try {
      const backups = backupOrchestratorService.listBackups();
      res.status(200).json({
        success: true,
        data: backups,
        meta: { total: backups.length },
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/admin/backups/:backupId
   * Retrieves full manifest for a specific backup ID with strict path sanitization.
   */
  public getBackupManifest(req: Request, res: Response, next: NextFunction): void {
    try {
      const rawId = req.params.backupId;
      const backupId = Array.isArray(rawId) ? rawId[0] : rawId;
      if (!backupId || !SAFE_BACKUP_ID_REGEX.test(backupId)) {
        res.status(400).json({ success: false, error: 'Invalid backup identifier format.' });
        return;
      }

      const rootDir = backupOrchestratorService.getRootDir();
      const backupDir = path.resolve(rootDir, backupId);

      // Path traversal security invariant
      if (!backupDir.startsWith(rootDir + path.sep)) {
        res.status(400).json({ success: false, error: 'Security violation: Path traversal detected.' });
        return;
      }

      const manifestPath = path.join(backupDir, 'full_system_manifest.json');
      if (!fs.existsSync(manifestPath)) {
        res.status(404).json({ success: false, error: `Backup '${backupId}' not found.` });
        return;
      }

      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      res.status(200).json({ success: true, data: manifest });
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/admin/backups/:backupId/verify
   * Verifies SHA-256 checksums and component manifests for an existing backup.
   */
  public async verifyBackup(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const rawId = req.params.backupId;
      const backupId = Array.isArray(rawId) ? rawId[0] : rawId;
      if (!backupId || !SAFE_BACKUP_ID_REGEX.test(backupId)) {
        res.status(400).json({ success: false, error: 'Invalid backup identifier format.' });
        return;
      }

      const rootDir = backupOrchestratorService.getRootDir();
      const backupDir = path.resolve(rootDir, backupId);

      if (!backupDir.startsWith(rootDir + path.sep)) {
        res.status(400).json({ success: false, error: 'Security violation: Path traversal detected.' });
        return;
      }

      const verification = await backupOrchestratorService.verifyBackupIntegrity(backupDir);
      res.status(200).json({
        success: verification.valid,
        data: { backupId, ...verification },
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/admin/backups/:backupId/restore
   * Restores a full backup into isolated target environments with pre-verification.
   */
  public async restoreBackup(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const rawId = req.params.backupId;
      const backupId = Array.isArray(rawId) ? rawId[0] : rawId;
      if (!backupId || !SAFE_BACKUP_ID_REGEX.test(backupId)) {
        res.status(400).json({ success: false, error: 'Invalid backup identifier format.' });
        return;
      }

      const rootDir = backupOrchestratorService.getRootDir();
      const backupDir = path.resolve(rootDir, backupId);

      if (!backupDir.startsWith(rootDir + path.sep)) {
        res.status(400).json({ success: false, error: 'Security violation: Path traversal detected.' });
        return;
      }

      const { targetDatabase, allowDestructiveOverwrite } = req.body || {};

      const restoreResult = await backupOrchestratorService.restoreFullBackup(backupDir, {
        targetDatabase,
        allowDestructiveOverwrite: Boolean(allowDestructiveOverwrite),
      });

      res.status(200).json({
        success: restoreResult.status === 'SUCCESS',
        data: restoreResult,
        message: `Restoration of backup '${backupId}' completed successfully into isolated target.`,
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/admin/reconciliation
   * Runs cross-database, metadata, and physical storage reconciliation audit in read-only mode.
   * State-changing repairs are rejected on GET requests.
   */
  public async runReconciliation(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (req.query.authorizeRepair === 'true') {
        res.status(400).json({
          success: false,
          error: 'State-changing repair operations are rejected on GET requests. Submit a POST request to /api/admin/reconciliation/repair with CSRF guard.',
        });
        return;
      }

      const projectId = req.query.projectId as string | undefined;
      const report = await crossDbReconciliationService.runAudit({
        projectId,
        authorizeRepair: false,
      });

      res.status(200).json({
        success: true,
        data: report,
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /api/admin/reconciliation/repair
   * Executes authorized cross-database repairs with full actor identity audit trailing and CSRF protection.
   */
  public async executeRepair(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const { projectId, authorizeRepair } = req.body || {};
      if (authorizeRepair !== true) {
        res.status(400).json({
          success: false,
          error: 'Explicit authorizeRepair: true is required in request body to execute reconciliation repairs.',
        });
        return;
      }

      const user = (req as any).user;
      const actorIdentity = user?.email || user?.id || 'authenticated_global_admin';

      const report = await crossDbReconciliationService.runAudit({
        projectId,
        authorizeRepair: true,
        actorIdentity,
      });

      res.status(200).json({
        success: true,
        data: report,
        message: `Reconciliation repairs completed. Repaired entities: ${report.repairedCount || 0}.`,
      });
    } catch (err) {
      next(err);
    }
  }

  /**
   * GET /api/admin/reconciliation/audit-trail
   * Retrieves durable reconciliation audit trail across backend restarts.
   */
  public async getAuditTrail(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const projectId = req.query.projectId as string | undefined;
      const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : undefined;
      const auditTrail = await crossDbReconciliationService.getDurableAuditTrail({
        projectId,
        limit,
      });

      res.status(200).json({
        success: true,
        data: auditTrail,
        meta: { total: auditTrail.length },
      });
    } catch (err) {
      next(err);
    }
  }
}

export const backupController = new BackupController();
