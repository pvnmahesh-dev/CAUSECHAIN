import { Router, Request, Response } from 'express';
import { authenticate, optionalAuthenticate } from '../middleware/authenticate';

/**
 * CAUSECHAIN Milestone 4 Authentication Demonstration Routes
 *
 * Demonstrates:
 * 1. Public route: Accessible to anyone without credentials.
 * 2. Optional-auth route: Personalizes response if valid credentials are provided;
 *    proceeds anonymously if no credentials are supplied;
 *    rejects with 401 if invalid/expired credentials are supplied.
 * 3. Protected route: Strictly requires valid, active user credentials via Bearer token.
 */
const router = Router();

// 1. Completely Public Demonstration Route
router.get('/public', (_req: Request, res: Response) => {
  res.status(200).json({
    status: 'success',
    access: 'public',
    message: 'Public resource accessible without authentication.',
  });
});

// 2. Optional-Authentication Demonstration Route
router.get('/optional', optionalAuthenticate, (req: Request, res: Response) => {
  if (req.user) {
    res.status(200).json({
      status: 'success',
      access: 'optional',
      authenticated: true,
      message: `Personalized view for ${req.user.name}.`,
      user: {
        id: req.user.id,
        email: req.user.email,
        name: req.user.name,
        globalRole: req.user.globalRole,
      },
    });
  } else {
    res.status(200).json({
      status: 'success',
      access: 'optional',
      authenticated: false,
      message: 'Anonymous view for unauthenticated visitor.',
    });
  }
});

// 3. Strictly Protected Demonstration Route
router.get('/protected', authenticate, (req: Request, res: Response) => {
  res.status(200).json({
    status: 'success',
    access: 'protected',
    authenticated: true,
    message: 'Access granted to protected resource.',
    user: {
      id: req.user!.id,
      email: req.user!.email,
      name: req.user!.name,
      globalRole: req.user!.globalRole,
    },
  });
});

export default router;
