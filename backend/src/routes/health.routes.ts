import { Router } from 'express';
import { getHealth, getLiveness, getReadiness } from '../controllers/health.controller';

const router = Router();

// Standard health endpoints
router.get('/health', getHealth);
router.get('/health/live', getLiveness);
router.get('/health/ready', getReadiness);

export default router;
