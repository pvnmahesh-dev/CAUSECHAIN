import { Request, Response, NextFunction } from 'express';
import {
  MalformedUuidError,
  MalformedObjectIdError,
  MissingParameterError,
  InvalidParameterError,
} from '../errors/validation.errors';

export const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const OBJECT_ID_REGEX = /^[0-9a-f]{24}$/i;

/**
 * Strict validator for RFC 4122 UUID strings.
 * Does not coerce whitespace or alter formatting.
 */
export function isValidUuid(value: unknown): value is string {
  if (typeof value !== 'string') {
    return false;
  }
  return UUID_REGEX.test(value);
}

/**
 * Validates that a value is a strict RFC 4122 UUID string.
 * Throws MalformedUuidError if invalid; returns the unmodified string if valid.
 */
export function validateUuid(value: unknown, paramName = 'id'): string {
  if (value === undefined || value === null || value === '') {
    throw new MissingParameterError(paramName);
  }
  if (!isValidUuid(value)) {
    throw new MalformedUuidError(paramName);
  }
  return value;
}

/**
 * Strict validator for 24-character hexadecimal MongoDB ObjectIds.
 * Does not coerce whitespace or alter formatting.
 */
export function isValidObjectId(value: unknown): value is string {
  if (typeof value !== 'string') {
    return false;
  }
  return OBJECT_ID_REGEX.test(value);
}

/**
 * Validates that a value is a strict 24-character hex MongoDB ObjectId.
 * Throws MalformedObjectIdError if invalid; returns the unmodified string if valid.
 */
export function validateObjectId(value: unknown, paramName = 'id'): string {
  if (value === undefined || value === null || value === '') {
    throw new MissingParameterError(paramName);
  }
  if (!isValidObjectId(value)) {
    throw new MalformedObjectIdError(paramName);
  }
  return value;
}

export interface StringValidationOptions {
  minLength?: number;
  maxLength?: number;
  trim?: boolean;
}

/**
 * Validates a required string parameter.
 * Rejects undefined, null, non-strings, or empty strings.
 */
export function validateRequiredString(
  value: unknown,
  paramName: string,
  options: StringValidationOptions = {}
): string {
  if (value === undefined || value === null) {
    throw new MissingParameterError(paramName);
  }
  if (typeof value !== 'string') {
    throw new InvalidParameterError(paramName, `Parameter '${paramName}' must be a string.`);
  }

  const effective = options.trim !== false ? value.trim() : value;
  if (effective.length === 0) {
    throw new MissingParameterError(paramName, `Required parameter '${paramName}' cannot be empty.`);
  }

  if (options.minLength !== undefined && effective.length < options.minLength) {
    throw new InvalidParameterError(
      paramName,
      `Parameter '${paramName}' must be at least ${options.minLength} characters.`
    );
  }

  if (options.maxLength !== undefined && effective.length > options.maxLength) {
    throw new InvalidParameterError(
      paramName,
      `Parameter '${paramName}' cannot exceed ${options.maxLength} characters.`
    );
  }

  return effective;
}

/**
 * Validates an optional string parameter.
 * Returns undefined if absent or empty; validates length if present.
 */
export function validateOptionalString(
  value: unknown,
  paramName: string,
  options: StringValidationOptions = {}
): string | undefined {
  if (value === undefined || value === null || value === '') {
    return undefined;
  }
  if (typeof value !== 'string') {
    throw new InvalidParameterError(paramName, `Parameter '${paramName}' must be a string.`);
  }

  const effective = options.trim !== false ? value.trim() : value;
  if (effective.length === 0) {
    return undefined;
  }

  if (options.minLength !== undefined && effective.length < options.minLength) {
    throw new InvalidParameterError(
      paramName,
      `Parameter '${paramName}' must be at least ${options.minLength} characters.`
    );
  }

  if (options.maxLength !== undefined && effective.length > options.maxLength) {
    throw new InvalidParameterError(
      paramName,
      `Parameter '${paramName}' cannot exceed ${options.maxLength} characters.`
    );
  }

  return effective;
}

/**
 * Express middleware factory: validates that req.params[paramName] is a valid UUID.
 */
export function validateUuidParam(paramName = 'id') {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      const raw = req.params[paramName];
      if (raw === undefined || raw === null || raw === '') {
        throw new MissingParameterError(paramName);
      }
      if (!isValidUuid(raw)) {
        throw new MalformedUuidError(paramName);
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

/**
 * Express middleware factory: validates that req.params[paramName] is a valid MongoDB ObjectId.
 */
export function validateObjectIdParam(paramName = 'id') {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      const raw = req.params[paramName];
      if (raw === undefined || raw === null || raw === '') {
        throw new MissingParameterError(paramName);
      }
      if (!isValidObjectId(raw)) {
        throw new MalformedObjectIdError(paramName);
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

export interface RouteParamsSchema {
  uuids?: string[];
  objectIds?: string[];
}

/**
 * Composite Express middleware for validating multiple route parameters.
 */
export function validateParams(schema: RouteParamsSchema) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      if (schema.uuids) {
        for (const param of schema.uuids) {
          const raw = req.params[param];
          if (raw === undefined || raw === null || raw === '') {
            throw new MissingParameterError(param);
          }
          if (!isValidUuid(raw)) {
            throw new MalformedUuidError(param);
          }
        }
      }

      if (schema.objectIds) {
        for (const param of schema.objectIds) {
          const raw = req.params[param];
          if (raw === undefined || raw === null || raw === '') {
            throw new MissingParameterError(param);
          }
          if (!isValidObjectId(raw)) {
            throw new MalformedObjectIdError(param);
          }
        }
      }

      next();
    } catch (err) {
      next(err);
    }
  };
}
