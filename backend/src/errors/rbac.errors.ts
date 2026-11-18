import { AppError } from '../middleware/errorHandler';
import { ProjectCapability } from '../types/rbac';

/**
 * CAUSECHAIN Centralized RBAC and Governance Errors
 *
 * Implements standard HTTP status codes:
 * 400: Malformed identifier or missing project context.
 * 403: Authenticated user lacks required capability or is not a member.
 * 404: Resource or project not found (or anti-enumeration).
 * 409: Conflict on governance invariant violation (final supervisor protection).
 */

export class MalformedProjectIdError extends Error implements AppError {
  public readonly statusCode = 400;
  public readonly code = 'MALFORMED_PROJECT_ID';

  constructor(message = 'Malformed project identifier format. Must be a valid UUID or slug.') {
    super(message);
    this.name = 'MalformedProjectIdError';
  }
}

export class MissingProjectContextError extends Error implements AppError {
  public readonly statusCode = 400;
  public readonly code = 'MISSING_PROJECT_CONTEXT';

  constructor(message = 'Missing project context. Must supply projectId in path, query, or body.') {
    super(message);
    this.name = 'MissingProjectContextError';
  }
}

export class ProjectNotFoundError extends Error implements AppError {
  public readonly statusCode = 404;
  public readonly code = 'PROJECT_NOT_FOUND';

  constructor(message = 'The requested project was not found.') {
    super(message);
    this.name = 'ProjectNotFoundError';
  }
}

export class ProjectAccessDeniedError extends Error implements AppError {
  public readonly statusCode = 403;
  public readonly code = 'FORBIDDEN_NOT_MEMBER';

  constructor(message = 'Access denied: you are not a member of this project.') {
    super(message);
    this.name = 'ProjectAccessDeniedError';
  }
}

export class InsufficientCapabilityError extends Error implements AppError {
  public readonly statusCode = 403;
  public readonly code = 'INSUFFICIENT_CAPABILITY';
  public readonly requiredCapability: ProjectCapability;
  public readonly userRole?: string;

  constructor(
    capability: ProjectCapability,
    userRole?: string,
    message?: string
  ) {
    super(message || `Access forbidden: missing required capability '${capability}'.`);
    this.name = 'InsufficientCapabilityError';
    this.requiredCapability = capability;
    this.userRole = userRole;
  }
}

export class CannotRemoveLastSupervisorError extends Error implements AppError {
  public readonly statusCode = 409;
  public readonly code = 'CANNOT_REMOVE_LAST_SUPERVISOR';

  constructor(
    message = 'A project must have at least one active Supervisor. Appoint a new Supervisor before removing this user.'
  ) {
    super(message);
    this.name = 'CannotRemoveLastSupervisorError';
  }
}

export class CannotDemoteLastSupervisorError extends Error implements AppError {
  public readonly statusCode = 409;
  public readonly code = 'CANNOT_DEMOTE_LAST_SUPERVISOR';

  constructor(
    message = 'A project must have at least one active Supervisor. Appoint a new Supervisor before demoting this user.'
  ) {
    super(message);
    this.name = 'CannotDemoteLastSupervisorError';
  }
}

export class CannotRemoveProjectOwnerError extends Error implements AppError {
  public readonly statusCode = 403;
  public readonly code = 'CANNOT_REMOVE_PROJECT_OWNER';

  constructor(
    message = 'Cannot remove the project owner. Ownership must be transferred first.'
  ) {
    super(message);
    this.name = 'CannotRemoveProjectOwnerError';
  }
}

export class MemberNotFoundError extends Error implements AppError {
  public readonly statusCode = 404;
  public readonly code = 'MEMBER_NOT_FOUND';

  constructor(message = 'The specified project member was not found.') {
    super(message);
    this.name = 'MemberNotFoundError';
  }
}
