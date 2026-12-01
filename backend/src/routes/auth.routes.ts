import { Router } from 'express';
import { authController } from '../controllers/auth.controller';
import { authenticate, optionalAuthenticate } from '../middleware/authenticate';
import { csrfGuard } from '../middleware/csrfGuard';
import {
  loginRateLimiter,
  registerRateLimiter,
  refreshRateLimiter,
  oauthRateLimiter,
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

// =========================================================================
// GOOGLE OAUTH 2.0 & IDENTITY FEDERATION (PHASE 5.3.6)
// =========================================================================

// 7. Initiate Google OAuth Login
router.get('/google', oauthRateLimiter.middleware(), (req, res, next) =>
  authController.initiateGoogleLogin(req, res, next)
);

// 8. Google OAuth Authorization Code Callback
router.get('/google/callback', optionalAuthenticate, oauthRateLimiter.middleware(), (req, res, next) =>
  authController.handleGoogleCallback(req, res, next)
);

// 9. Initiate Google Account Linking for Authenticated User
router.post('/google/link', authenticate, csrfGuard, oauthRateLimiter.middleware(), (req, res, next) =>
  authController.initiateGoogleLink(req, res, next)
);

// 10. List Linked External Identities
router.get('/identities', authenticate, (req, res, next) =>
  authController.getIdentities(req, res, next)
);

// 11. Unlink External Identity with Safety Safeguard
router.delete('/identities/:identityId', authenticate, csrfGuard, (req, res, next) =>
  authController.unlinkIdentity(req, res, next)
);

export default router;
