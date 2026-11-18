import { Router, Request, Response, NextFunction } from 'express';
import { authenticate } from '../middleware/authenticate';
import {
  requireProjectAccess,
  requireCapability,
  requireOwner,
} from '../middleware/authorizeProject';
import { projectRepository } from '../repositories/project.repository';

/**
 * CAUSECHAIN Milestone 5 RBAC Demonstration & Verification Routes
 *
 * Demonstrates:
 * 1. Public route (no auth).
 * 2. Authenticated route (user identity only).
 * 3. Project-access-only route (membership verification & cross-project denial).
 * 4. Capability-protected routes (DECISION_CREATE, AI_DELIBERATION_TRIGGER, etc.).
 * 5. Project ownership verification route (PROJECT_TRANSFER / requireOwner).
 * 6. Concurrency-safe governance routes (safe member removal and role updates).
 */
const router = Router();

// 1. Public Route
router.get('/public', (_req: Request, res: Response) => {
  res.status(200).json({
    status: 'success',
    access: 'public',
    message: 'Public resource accessible without authentication.',
  });
});

// 2. Authenticated Route (User identity, no project scope)
router.get('/authenticated', authenticate, (req: Request, res: Response) => {
  res.status(200).json({
    status: 'success',
    access: 'authenticated',
    user: req.user,
  });
});

// 3. Project-Access-Only Route
router.get(
  '/projects/:projectId/access',
  authenticate,
  requireProjectAccess(),
  (req: Request, res: Response) => {
    res.status(200).json({
      status: 'success',
      access: 'granted',
      projectId: req.project!.id,
      memberRole: req.project!.memberRole,
      isOwner: req.project!.isOwner,
      capabilities: req.project!.capabilities,
    });
  }
);

// 4. Capability-Protected Routes
// 4a. Decision Creation (Requires DECISION_CREATE: Owner, Supervisor, Dispatcher)
router.post(
  '/projects/:projectId/decisions',
  authenticate,
  requireCapability('DECISION_CREATE'),
  (req: Request, res: Response) => {
    res.status(200).json({
      status: 'success',
      message: 'Decision draft created successfully.',
      projectId: req.project!.id,
      role: req.project!.memberRole,
    });
  }
);

// 4b. AI Deliberation Trigger (Requires AI_DELIBERATION_TRIGGER: Owner, Supervisor, Dispatcher)
router.post(
  '/projects/:projectId/ai-deliberate',
  authenticate,
  requireCapability('AI_DELIBERATION_TRIGGER'),
  (req: Request, res: Response) => {
    res.status(200).json({
      status: 'success',
      message: 'AI Council deliberation triggered successfully.',
      projectId: req.project!.id,
    });
  }
);

// 4c. Project Settings Management (Requires PROJECT_MANAGE_SETTINGS: Owner, Supervisor)
router.post(
  '/projects/:projectId/settings',
  authenticate,
  requireCapability('PROJECT_MANAGE_SETTINGS'),
  (req: Request, res: Response) => {
    res.status(200).json({
      status: 'success',
      message: 'Project settings updated successfully.',
      projectId: req.project!.id,
    });
  }
);

// 4d. Evidence Upload (Requires EVIDENCE_UPLOAD: Owner, Supervisor, Dispatcher, Responder)
router.post(
  '/projects/:projectId/evidence',
  authenticate,
  requireCapability('EVIDENCE_UPLOAD'),
  (req: Request, res: Response) => {
    res.status(200).json({
      status: 'success',
      message: 'Evidence uploaded successfully.',
      projectId: req.project!.id,
    });
  }
);

// 4e. Audit Log Read (Requires AUDIT_LOG_READ: All roles)
router.get(
  '/projects/:projectId/audit-logs',
  authenticate,
  requireCapability('AUDIT_LOG_READ'),
  (req: Request, res: Response) => {
    res.status(200).json({
      status: 'success',
      message: 'Audit logs retrieved successfully.',
      projectId: req.project!.id,
    });
  }
);

// 5. Ownership Verification & Transfer Route
router.post(
  '/projects/:projectId/transfer-ownership',
  authenticate,
  requireOwner(),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { newOwnerId } = req.body;
      if (!newOwnerId) {
        return res.status(400).json({
          status: 'error',
          statusCode: 400,
          message: 'Missing newOwnerId parameter.',
          code: 'MISSING_PARAMETER',
        });
      }

      const updatedProject = await projectRepository.transferOwnershipSafe(
        req.project!.id,
        req.user!.id,
        newOwnerId,
        req.user!.globalRole === 'ADMIN'
      );

      res.status(200).json({
        status: 'success',
        message: 'Project ownership transferred successfully.',
        project: {
          id: updatedProject.id,
          ownerId: updatedProject.ownerId,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

// 6. Concurrency-Safe Member Governance Routes
// 6a. Safe Member Removal (Final Supervisor Protection Invariant)
router.delete(
  '/projects/:projectId/members/:userId',
  authenticate,
  requireCapability('PROJECT_MANAGE_MEMBERS'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const rawUserId = req.params.userId;
      const userId = Array.isArray(rawUserId) ? rawUserId[0] : rawUserId;
      const removedMember = await projectRepository.removeMemberSafe(
        req.project!.id,
        userId
      );

      res.status(200).json({
        status: 'success',
        message: 'Member removed successfully.',
        removedMember,
      });
    } catch (err) {
      next(err);
    }
  }
);

// 6b. Safe Role Demotion/Promotion (Final Supervisor Protection Invariant)
router.put(
  '/projects/:projectId/members/:userId/role',
  authenticate,
  requireCapability('PROJECT_MANAGE_MEMBERS'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const rawUserId = req.params.userId;
      const userId = Array.isArray(rawUserId) ? rawUserId[0] : rawUserId;
      const { newRole } = req.body;

      if (!newRole || typeof newRole !== 'string') {
        return res.status(400).json({
          status: 'error',
          statusCode: 400,
          message: 'Missing or invalid newRole parameter.',
          code: 'INVALID_ROLE',
        });
      }

      const updatedMember = await projectRepository.updateMemberRoleSafe(
        req.project!.id,
        userId,
        newRole
      );

      res.status(200).json({
        status: 'success',
        message: 'Member role updated successfully.',
        updatedMember,
      });
    } catch (err) {
      next(err);
    }
  }
);

// 7. Anti-Enumeration Route Demonstration
router.get(
  '/projects/:projectId/anti-enumeration',
  authenticate,
  requireProjectAccess({ antiEnumeration: true }),
  (req: Request, res: Response) => {
    res.status(200).json({
      status: 'success',
      access: 'granted',
      projectId: req.project!.id,
    });
  }
);

export default router;
