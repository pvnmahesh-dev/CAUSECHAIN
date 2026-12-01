import { UserRole } from '../lib/prisma';
import { ProjectContext } from './rbac';

/**
 * CAUSECHAIN Strongly Typed Authenticated User Context
 *
 * Attached to Express Request upon successful token and database verification.
 * Contains verified immutable identity and global platform role.
 *
 * Scope Isolation Invariant:
 * Project-specific roles and permissions are NEVER included in this context.
 * Project authorization is evaluated live on each request via database queries in Milestone 5.
 */
export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  globalRole: UserRole;
  authTime?: number;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
      project?: ProjectContext;
      rawBody?: Buffer;
    }
  }
}
