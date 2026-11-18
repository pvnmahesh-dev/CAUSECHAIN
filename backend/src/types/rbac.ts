/**
 * CAUSECHAIN Capability-Based RBAC Definitions
 *
 * Implements the orthogonal, capability-based permission model specified in
 * docs/RBAC_PERMISSION_MATRIX.md.
 *
 * Security Invariants:
 * 1. Zero Token-Claim Staleness: Project roles and capabilities are NEVER included in JWT tokens.
 * 2. Explicit Non-Hierarchical Model: Linear rank inheritance is strictly avoided.
 * 3. Scope Isolation: Authenticated global identity (req.user) is decoupled from project context (req.project).
 */

export type ProjectRole = 'Supervisor' | 'Dispatcher' | 'Responder' | 'Reporter';

export type ProjectCapability =
  | 'PROJECT_TRANSFER'
  | 'PROJECT_ARCHIVE'
  | 'PROJECT_MANAGE_SETTINGS'
  | 'PROJECT_MANAGE_MEMBERS'
  | 'DECISION_CREATE'
  | 'DECISION_EDIT_DRAFT'
  | 'DECISION_ASSIGN_REVIEWER'
  | 'DECISION_SUBMIT_REVIEW'
  | 'DECISION_APPROVE'
  | 'EVIDENCE_UPLOAD'
  | 'EVIDENCE_LINK'
  | 'AI_DELIBERATION_TRIGGER'
  | 'AUDIT_LOG_READ'
  | 'PROJECT_READ';

/**
 * Explicit capability mappings per project operational role.
 * Derived directly from docs/RBAC_PERMISSION_MATRIX.md Section 3.2.
 */
export const ROLE_CAPABILITIES: Readonly<Record<ProjectRole, readonly ProjectCapability[]>> = {
  Supervisor: [
    'PROJECT_MANAGE_SETTINGS',
    'PROJECT_MANAGE_MEMBERS',
    'DECISION_CREATE',
    'DECISION_EDIT_DRAFT',
    'DECISION_ASSIGN_REVIEWER',
    'DECISION_SUBMIT_REVIEW',
    'DECISION_APPROVE',
    'EVIDENCE_UPLOAD',
    'EVIDENCE_LINK',
    'AI_DELIBERATION_TRIGGER',
    'AUDIT_LOG_READ',
    'PROJECT_READ',
  ],
  Dispatcher: [
    'DECISION_CREATE',
    'DECISION_EDIT_DRAFT',
    'DECISION_ASSIGN_REVIEWER',
    'DECISION_SUBMIT_REVIEW',
    'DECISION_APPROVE',
    'EVIDENCE_UPLOAD',
    'EVIDENCE_LINK',
    'AI_DELIBERATION_TRIGGER',
    'AUDIT_LOG_READ',
    'PROJECT_READ',
  ],
  Responder: [
    'DECISION_SUBMIT_REVIEW',
    'EVIDENCE_UPLOAD',
    'EVIDENCE_LINK',
    'AUDIT_LOG_READ',
    'PROJECT_READ',
  ],
  Reporter: [
    'AUDIT_LOG_READ',
    'PROJECT_READ',
  ],
};

/**
 * Project Owner capabilities.
 * Owners possess full lifecycle governance over their owned projects.
 */
export const OWNER_CAPABILITIES: readonly ProjectCapability[] = [
  'PROJECT_TRANSFER',
  'PROJECT_ARCHIVE',
  'PROJECT_MANAGE_SETTINGS',
  'PROJECT_MANAGE_MEMBERS',
  'DECISION_CREATE',
  'DECISION_EDIT_DRAFT',
  'DECISION_ASSIGN_REVIEWER',
  'DECISION_SUBMIT_REVIEW',
  'DECISION_APPROVE',
  'EVIDENCE_UPLOAD',
  'EVIDENCE_LINK',
  'AI_DELIBERATION_TRIGGER',
  'AUDIT_LOG_READ',
  'PROJECT_READ',
];

/**
 * Strongly typed project authorization context attached to Express Request.
 */
export interface ProjectContext {
  id: string;
  slug: string;
  name: string;
  ownerId: string;
  isOwner: boolean;
  memberRole?: ProjectRole;
  capabilities: readonly ProjectCapability[];
}

declare global {
  namespace Express {
    interface Request {
      project?: ProjectContext;
    }
  }
}

/**
 * Normalizes case-insensitive role titles from PostgreSQL to typed ProjectRole.
 * Returns null if the title does not map to an approved project role.
 */
export function normalizeProjectRole(roleTitle: string | null | undefined): ProjectRole | null {
  if (!roleTitle) return null;
  const normalized = roleTitle.trim().toLowerCase();
  switch (normalized) {
    case 'supervisor':
      return 'Supervisor';
    case 'dispatcher':
      return 'Dispatcher';
    case 'responder':
      return 'Responder';
    case 'reporter':
      return 'Reporter';
    default:
      return null;
  }
}

/**
 * Checks whether a given role or owner status grants a capability.
 */
export function hasCapability(
  role: ProjectRole | null | undefined,
  isOwner: boolean,
  capability: ProjectCapability
): boolean {
  if (isOwner) {
    return OWNER_CAPABILITIES.includes(capability);
  }
  if (!role) {
    return false;
  }
  const capabilities = ROLE_CAPABILITIES[role];
  return capabilities ? capabilities.includes(capability) : false;
}
