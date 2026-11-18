import { Router } from 'express';
import multer from 'multer';
import { evidenceController } from '../controllers/evidence.controller';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB limit
});

const router = Router();

// Core Evidence Ingestion & Metadata
router.post('/evidence/upload', upload.single('file'), (req, res, next) =>
  evidenceController.upload(req, res, next)
);
router.get('/evidence/:id', (req, res, next) =>
  evidenceController.getById(req, res, next)
);
router.get('/evidence/:id/download', (req, res, next) =>
  evidenceController.download(req, res, next)
);
router.get('/evidence/:id/status', (req, res, next) =>
  evidenceController.getStatus(req, res, next)
);

// Project Workspace Evidence Vault
router.get('/projects/:projectId/evidence', (req, res, next) =>
  evidenceController.listByProject(req, res, next)
);

// Decision Evidence Associations
router.post('/decisions/:decisionId/evidence', (req, res, next) =>
  evidenceController.linkToDecision(req, res, next)
);
router.delete('/decisions/:decisionId/evidence/:mongoEvidenceId', (req, res, next) =>
  evidenceController.deleteReference(req, res, next)
);

export default router;
