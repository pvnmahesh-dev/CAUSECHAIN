import { Router } from 'express';
import { authController } from '../controllers/auth.controller';
import { authenticate } from '../middleware/authenticate';
import { csrfGuard } from '../middleware/csrfGuard';
import {
  loginRateLimiter,
  registerRateLimiter,
  refreshRateLimiter,
} from '../middleware/rateLimiter';

const router = Router();

// 1. User Registration
router.post('/register', registerRateLimiter.middleware(), (req, res, next) =>
  authController.register(req, res, next)
);

// 2. User Authentication (Login)
router.post('/login', loginRateLimiter.middleware(), (req, res, next) =>
  authController.login(req, res, next)
);

// 3. Single-Flight Token Rotation (Refresh)
router.post('/refresh', refreshRateLimiter.middleware(), csrfGuard, (req, res, next) =>
  authController.refresh(req, res, next)
);

// 4. Single Session Termination (Logout)
router.post('/logout', csrfGuard, (req, res, next) =>
  authController.logout(req, res, next)
);

// 5. Global Session Termination across All Devices (Logout All)
router.post('/logout-all', authenticate, csrfGuard, (req, res, next) =>
  authController.logoutAll(req, res, next)
);

// 6. Current Authenticated Profile and Workspace Memberships
router.get('/me', authenticate, (req, res, next) =>
  authController.me(req, res, next)
);

export default router;
