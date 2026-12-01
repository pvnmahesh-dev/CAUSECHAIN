import { Router } from 'express';
import { backupController } from '../controllers/backup.controller';
import { authenticate } from '../middleware/authenticate';
import { requireGlobalAdmin } from '../middleware/authorizeProject';
import { csrfGuard } from '../middleware/csrfGuard';
import { requireMongo } from '../middleware/requireMongo';

const router = Router();

// Administrative Backup Operations (Privileged Global Admin Only)
router.post(
  '/admin/backups',
  authenticate,
  requireGlobalAdmin(),
  csrfGuard,
  requireMongo({
    customMessage:
      'Full system coordinated backup requires MongoDB, which is deferred in Option C staging.',
  }),
  (req, res, next) => backupController.triggerBackup(req, res, next)
);

router.get(
  '/admin/backups',
  authenticate,
  requireGlobalAdmin(),
  (req, res, next) => backupController.listBackups(req, res, next)
);

router.get(
  '/admin/backups/:backupId',
  authenticate,
  requireGlobalAdmin(),
  (req, res, next) => backupController.getBackupManifest(req, res, next)
);

router.post(
  '/admin/backups/:backupId/verify',
  authenticate,
  requireGlobalAdmin(),
  csrfGuard,
  (req, res, next) => backupController.verifyBackup(req, res, next)
);

router.post(
  '/admin/backups/:backupId/restore',
  authenticate,
  requireGlobalAdmin(),
  csrfGuard,
  requireMongo({
    customMessage:
      'Full system coordinated restore requires MongoDB, which is deferred in Option C staging.',
  }),
  (req, res, next) => backupController.restoreBackup(req, res, next)
);

// Cross-Database Reconciliation Audit (Privileged Global Admin Only)
router.get(
  '/admin/reconciliation',
  authenticate,
  requireGlobalAdmin(),
  requireMongo({
    customMessage:
      'Cross-database reconciliation requires MongoDB, which is deferred in Option C staging.',
  }),
  (req, res, next) => backupController.runReconciliation(req, res, next)
);

// Cross-Database Reconciliation Repair (Privileged Global Admin Only, CSRF Protected)
router.post(
  '/admin/reconciliation/repair',
  authenticate,
  requireGlobalAdmin(),
  csrfGuard,
  requireMongo({
    customMessage:
      'Cross-database reconciliation repair requires MongoDB, which is deferred in Option C staging.',
  }),
  (req, res, next) => backupController.executeRepair(req, res, next)
);

// Cross-Database Reconciliation Audit Trail (Privileged Global Admin Only)
router.get(
  '/admin/reconciliation/audit-trail',
  authenticate,
  requireGlobalAdmin(),
  requireMongo({
    customMessage:
      'Reconciliation audit trail requires MongoDB, which is deferred in Option C staging.',
  }),
  (req, res, next) => backupController.getAuditTrail(req, res, next)
);

export default router;
