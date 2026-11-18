import { AppError } from '../middleware/errorHandler';

/**
 * CAUSECHAIN Centralized Parameter Validation & Resource Resolution Errors
 *
 * Implements standard HTTP status codes:
 * 400: Malformed identifier (UUID, ObjectId) or missing/invalid parameter.
 * 404: Resource not found (decision, evidence).
 */

export class MalformedUuidError extends Error implements AppError {
  public readonly statusCode = 400;
  public readonly code = 'MALFORMED_UUID';
  public readonly paramName: string;

  constructor(paramName = 'id', message?: string) {
    super(message || `Malformed parameter '${paramName}'. Must be a valid UUID.`);
    this.name = 'MalformedUuidError';
    this.paramName = paramName;
  }
}

export class MalformedObjectIdError extends Error implements AppError {
  public readonly statusCode = 400;
  public readonly code = 'MALFORMED_OBJECT_ID';
  public readonly paramName: string;

  constructor(paramName = 'id', message?: string) {
    super(message || `Malformed parameter '${paramName}'. Must be a valid 24-character hexadecimal ObjectId.`);
    this.name = 'MalformedObjectIdError';
    this.paramName = paramName;
  }
}

export class MissingParameterError extends Error implements AppError {
  public readonly statusCode = 400;
  public readonly code = 'MISSING_PARAMETER';
  public readonly paramName: string;

  constructor(paramName: string, message?: string) {
    super(message || `Required parameter '${paramName}' is missing.`);
    this.name = 'MissingParameterError';
    this.paramName = paramName;
  }
}

export class InvalidParameterError extends Error implements AppError {
  public readonly statusCode = 400;
  public readonly code = 'INVALID_PARAMETER';
  public readonly paramName: string;

  constructor(paramName: string, message?: string) {
    super(message || `Invalid value for parameter '${paramName}'.`);
    this.name = 'InvalidParameterError';
    this.paramName = paramName;
  }
}

export class DecisionNotFoundError extends Error implements AppError {
  public readonly statusCode = 404;
  public readonly code = 'DECISION_NOT_FOUND';

  constructor(message = 'The requested architectural decision was not found.') {
    super(message);
    this.name = 'DecisionNotFoundError';
  }
}

export class EvidenceNotFoundError extends Error implements AppError {
  public readonly statusCode = 404;
  public readonly code = 'EVIDENCE_NOT_FOUND';

  constructor(message = 'The requested evidence document was not found.') {
    super(message);
    this.name = 'EvidenceNotFoundError';
  }
}

export class DecisionNotDraftError extends Error implements AppError {
  public readonly statusCode = 409;
  public readonly code = 'DECISION_NOT_DRAFT';

  constructor(message = 'Cannot modify a decision that is not in DRAFT status.') {
    super(message);
    this.name = 'DecisionNotDraftError';
  }
}

export class CannotDeleteApprovedDecisionError extends Error implements AppError {
  public readonly statusCode = 409;
  public readonly code = 'CANNOT_DELETE_APPROVED_DECISION';

  constructor(message = 'Cannot delete an approved decision to preserve immutable audit history.') {
    super(message);
    this.name = 'CannotDeleteApprovedDecisionError';
  }
}

export class ForbiddenNotAuthorError extends Error implements AppError {
  public readonly statusCode = 403;
  public readonly code = 'FORBIDDEN_NOT_AUTHOR';

  constructor(
    message = 'Access forbidden: only the decision author or a project supervisor can modify this draft.'
  ) {
    super(message);
    this.name = 'ForbiddenNotAuthorError';
  }
}

export class ForbiddenNotSupervisorError extends Error implements AppError {
  public readonly statusCode = 403;
  public readonly code = 'FORBIDDEN_NOT_SUPERVISOR';

  constructor(
    message = 'Access forbidden: deleting a decision requires Supervisor or Project Owner privileges.'
  ) {
    super(message);
    this.name = 'ForbiddenNotSupervisorError';
  }
}

export class DecisionCodeExistsError extends Error implements AppError {
  public readonly statusCode = 409;
  public readonly code = 'DECISION_CODE_EXISTS';

  constructor(code?: string, message?: string) {
    super(message || (code ? `Decision with code '${code}' already exists.` : 'Decision code already exists.'));
    this.name = 'DecisionCodeExistsError';
  }
}

export class RevisionVersionConflictError extends Error implements AppError {
  public readonly statusCode = 409;
  public readonly code = 'REVISION_VERSION_CONFLICT';

  constructor(message = 'A revision with this version already exists for this decision.') {
    super(message);
    this.name = 'RevisionVersionConflictError';
  }
}

export class RevisionNotFoundError extends Error implements AppError {
  public readonly statusCode = 404;
  public readonly code = 'REVISION_NOT_FOUND';

  constructor(message = 'The requested decision revision was not found.') {
    super(message);
    this.name = 'RevisionNotFoundError';
  }
}

export class SelfRelationshipError extends Error implements AppError {
  public readonly statusCode = 400;
  public readonly code = 'SELF_RELATIONSHIP_NOT_ALLOWED';

  constructor(message = 'A decision cannot have a causal relationship with itself.') {
    super(message);
    this.name = 'SelfRelationshipError';
  }
}

export class CrossProjectRelationshipError extends Error implements AppError {
  public readonly statusCode = 400;
  public readonly code = 'CROSS_PROJECT_RELATIONSHIP';

  constructor(message = 'Both decisions in a relationship must belong to the same project.') {
    super(message);
    this.name = 'CrossProjectRelationshipError';
  }
}

export class RelationshipExistsError extends Error implements AppError {
  public readonly statusCode = 409;
  public readonly code = 'RELATIONSHIP_ALREADY_EXISTS';

  constructor(message = 'A relationship with the specified source, target, and type already exists.') {
    super(message);
    this.name = 'RelationshipExistsError';
  }
}

export class RelationshipNotFoundError extends Error implements AppError {
  public readonly statusCode = 404;
  public readonly code = 'RELATIONSHIP_NOT_FOUND';

  constructor(message = 'The requested decision relationship was not found.') {
    super(message);
    this.name = 'RelationshipNotFoundError';
  }
}

export class CyclicDependencyError extends Error implements AppError {
  public readonly statusCode = 409;
  public readonly code = 'CYCLIC_DEPENDENCY_DETECTED';

  constructor(message = 'Cannot create relationship: a cyclic dependency would be introduced.') {
    super(message);
    this.name = 'CyclicDependencyError';
  }
}

export class ScenarioNotFoundError extends Error implements AppError {
  public readonly statusCode = 404;
  public readonly code = 'SCENARIO_NOT_FOUND';

  constructor(message = 'The requested scenario was not found.') {
    super(message);
    this.name = 'ScenarioNotFoundError';
  }
}

