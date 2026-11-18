import { Request, Response, NextFunction } from 'express';
import { AuthenticationRequiredError } from '../errors/auth.errors';
import {
  MalformedProjectIdError,
  ProjectNotFoundError,
  ProjectAccessDeniedError,
} from '../errors/rbac.errors';
import {
  DecisionNotFoundError,
  EvidenceNotFoundError,
  MalformedUuidError,
  MalformedObjectIdError,
  MissingParameterError,
} from '../errors/validation.errors';
import { isValidUuid, isValidObjectId } from './validateParams';
import {
  DecisionRepository,
  decisionRepository as defaultDecisionRepo,
} from '../repositories/decision.repository';
import {
  EvidenceDocumentRepository,
  evidenceDocumentRepository as defaultEvidenceRepo,
} from '../repositories/mongo/evidenceDocument.repository';
import '../types/entities';

export interface ResolveDecisionProjectOptions {
  paramName?: string;
  decisionRepository?: DecisionRepository;
  antiEnumeration?: boolean;
}

export interface ResolveEvidenceProjectOptions {
  paramName?: string;
  evidenceRepository?: EvidenceDocumentRepository;
  antiEnumeration?: boolean;
}

/**
 * Middleware: Resolves the parent project of an existing PostgreSQL Decision.
 *
 * Security & Architectural Invariants:
 * 1. Authentication First: Rejects unauthenticated callers immediately (401) before
 *    executing any database queries to prevent resource enumeration reconnaissance.
 * 2. Format Validation: Validates strict UUID syntax before database lookup, failing fast (400)
 *    and eliminating unhandled database syntax errors.
 * 3. Authoritative Lookup: Resolves the decision record using the decision repository.
 * 4. Missing Resource Handling: Returns standardized 404 (DecisionNotFoundError) if nonexistent.
 * 5. Database-Derived Project ID: Derives projectId strictly from the authoritative database record.
 * 6. Non-Mutating Resolution: Never modifies or deletes client request body or query data.
 *    Legitimate unrelated body and query parameters are preserved intact.
 * 7. Project-Scoped Route Consistency:
 *    - If route already contains req.params.projectId (e.g. /projects/:projectId/decisions/:id),
 *      compares the route projectId against the entity's database-derived projectId.
 *    - If mismatched, rejects with standardized 403 (ProjectAccessDeniedError) or 404 (ProjectNotFoundError).
 *    - Does NOT overwrite a mismatched route projectId.
 *    - If matching, continues using the verified project context.
 *    - For direct routes without req.params.projectId, populates req.params.projectId from database.
 * 8. Context Compatibility: Attaches req.resolvedDecision and passes control to existing M5 authorization.
 */
export function resolveDecisionProject(options: ResolveDecisionProjectOptions = {}) {
  const repo = options.decisionRepository || defaultDecisionRepo;

  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      // 1. Authentication must occur before resource lookup
      if (!req.user) {
        throw new AuthenticationRequiredError();
      }

      // 2. Extract decision ID from route parameters
      const actualParamName =
        options.paramName || (req.params.decisionId ? 'decisionId' : 'id');
      const rawDecisionId = req.params[actualParamName];

      if (!rawDecisionId || typeof rawDecisionId !== 'string') {
        throw new MissingParameterError(
          actualParamName,
          `Route parameter '${actualParamName}' is required.`
        );
      }

      // 3. Strict format validation before database lookup
      if (!isValidUuid(rawDecisionId)) {
        throw new MalformedUuidError(actualParamName);
      }

      // 4. Authoritative database lookup
      const decision = await repo.findById(rawDecisionId);
      if (!decision) {
        throw new DecisionNotFoundError();
      }

      // 5. Derive actual project ID strictly from database record
      const actualProjectId = decision.projectId;

      // 6. Enforce project-scoped route consistency:
      const routeProjectId = req.params.projectId;

      if (routeProjectId !== undefined && routeProjectId !== null && routeProjectId !== '') {
        // Route is explicitly scoped to a project (e.g. /projects/:projectId/decisions/:id)
        if (!isValidUuid(routeProjectId)) {
          throw new MalformedProjectIdError();
        }

        if (routeProjectId !== actualProjectId) {
          if (options.antiEnumeration) {
            throw new ProjectNotFoundError();
          }
          throw new ProjectAccessDeniedError(
            'Access denied: resource does not belong to the specified project.'
          );
        }
        // Matching route project ID confirmed: continue using verified project context
      } else {
        // Direct entity route (e.g. /decisions/:id): populate derived project ID
        req.params.projectId = actualProjectId;
      }

      // 7. Attach resolved entity to request context
      req.resolvedDecision = decision;

      // 8. Pass control to existing downstream authorization middleware
      next();
    } catch (err) {
      next(err);
    }
  };
}

/**
 * Middleware: Resolves the parent project of an existing MongoDB EvidenceDocument.
 *
 * Security & Architectural Invariants:
 * 1. Authentication First: Rejects unauthenticated callers immediately (401) before
 *    executing any database queries to prevent resource enumeration reconnaissance.
 * 2. Format Validation: Validates strict 24-char hex ObjectId syntax before database lookup,
 *    failing fast (400) and preventing Mongoose CastErrors.
 * 3. Authoritative Lookup: Resolves the evidence document using the evidence document repository.
 * 4. Missing Resource Handling: Returns standardized 404 (EvidenceNotFoundError) if nonexistent.
 * 5. Database-Derived Project ID: Derives projectId strictly from the authoritative database record (doc.project_id).
 * 6. Non-Mutating Resolution: Never modifies or deletes client request body or query data.
 *    Legitimate unrelated body and query parameters are preserved intact.
 * 7. Project-Scoped Route Consistency:
 *    - If route already contains req.params.projectId (e.g. /projects/:projectId/evidence/:id),
 *      compares the route projectId against the entity's database-derived projectId.
 *    - If mismatched, rejects with standardized 403 (ProjectAccessDeniedError) or 404 (ProjectNotFoundError).
 *    - Does NOT overwrite a mismatched route projectId.
 *    - If matching, continues using the verified project context.
 *    - For direct routes without req.params.projectId, populates req.params.projectId from database.
 * 8. Context Compatibility: Attaches req.resolvedEvidence and passes control to existing M5 authorization.
 */
export function resolveEvidenceProject(options: ResolveEvidenceProjectOptions = {}) {
  const repo = options.evidenceRepository || defaultEvidenceRepo;

  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      // 1. Authentication must occur before resource lookup
      if (!req.user) {
        throw new AuthenticationRequiredError();
      }

      // 2. Extract evidence ID from route parameters
      const actualParamName =
        options.paramName ||
        (req.params.evidenceId
          ? 'evidenceId'
          : req.params.mongoEvidenceId
          ? 'mongoEvidenceId'
          : 'id');
      const rawEvidenceId = req.params[actualParamName];

      if (!rawEvidenceId || typeof rawEvidenceId !== 'string') {
        throw new MissingParameterError(
          actualParamName,
          `Route parameter '${actualParamName}' is required.`
        );
      }

      // 3. Strict format validation before database lookup
      if (!isValidObjectId(rawEvidenceId)) {
        throw new MalformedObjectIdError(actualParamName);
      }

      // 4. Authoritative database lookup
      const evidenceDoc = await repo.findById(rawEvidenceId);
      if (!evidenceDoc) {
        throw new EvidenceNotFoundError();
      }

      // 5. Derive actual project ID strictly from database record
      const actualProjectId = evidenceDoc.project_id;

      // 6. Enforce project-scoped route consistency:
      const routeProjectId = req.params.projectId;

      if (routeProjectId !== undefined && routeProjectId !== null && routeProjectId !== '') {
        // Route is explicitly scoped to a project (e.g. /projects/:projectId/evidence/:id)
        if (!isValidUuid(routeProjectId)) {
          throw new MalformedProjectIdError();
        }

        if (routeProjectId !== actualProjectId) {
          if (options.antiEnumeration) {
            throw new ProjectNotFoundError();
          }
          throw new ProjectAccessDeniedError(
            'Access denied: resource does not belong to the specified project.'
          );
        }
        // Matching route project ID confirmed: continue using verified project context
      } else {
        // Direct entity route (e.g. /evidence/:id): populate derived project ID
        req.params.projectId = actualProjectId;
      }

      // 7. Attach resolved entity to request context
      req.resolvedEvidence = evidenceDoc;

      // 8. Pass control to existing downstream authorization middleware
      next();
    } catch (err) {
      next(err);
    }
  };
}
