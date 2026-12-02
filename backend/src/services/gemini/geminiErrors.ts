export class GeminiError extends Error {
  public readonly code: string;
  public readonly retryable: boolean;

  constructor(message: string, code = 'GEMINI_ERROR', retryable = false) {
    super(message);
    this.name = 'GeminiError';
    this.code = code;
    this.retryable = retryable;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class GeminiApiError extends GeminiError {
  public readonly statusCode?: number;
  public readonly details?: unknown;

  constructor(message: string, statusCode?: number, details?: unknown) {
    const isRetryable = statusCode === 429 || (statusCode !== undefined && statusCode >= 500 && statusCode < 600);
    super(message, 'GEMINI_API_ERROR', isRetryable);
    this.name = 'GeminiApiError';
    this.statusCode = statusCode;
    this.details = details;
  }
}

export class GeminiRateLimitError extends GeminiError {
  public readonly retryAfterMs: number;

  constructor(message = 'Gemini API rate limit exceeded', retryAfterMs = 2000) {
    super(message, 'GEMINI_RATE_LIMIT_ERROR', true);
    this.name = 'GeminiRateLimitError';
    this.retryAfterMs = retryAfterMs;
  }
}

export class GeminiTimeoutError extends GeminiError {
  public readonly timeoutMs: number;

  constructor(timeoutMs: number, message?: string) {
    super(message || `Gemini API request timed out after ${timeoutMs}ms`, 'GEMINI_TIMEOUT_ERROR', true);
    this.name = 'GeminiTimeoutError';
    this.timeoutMs = timeoutMs;
  }
}

export class GeminiAuthenticationError extends GeminiError {
  constructor(message = 'Invalid or missing GEMINI_API_KEY') {
    super(message, 'GEMINI_AUTHENTICATION_ERROR', false);
    this.name = 'GeminiAuthenticationError';
  }
}

export class GeminiContentFilterError extends GeminiError {
  public readonly safetyRatings?: unknown;

  constructor(message = 'Content blocked by Gemini safety policy', safetyRatings?: unknown) {
    super(message, 'GEMINI_CONTENT_FILTER_ERROR', false);
    this.name = 'GeminiContentFilterError';
    this.safetyRatings = safetyRatings;
  }
}

export class MockModeForbiddenError extends GeminiError {
  public readonly statusCode = 403;

  constructor(
    message = 'Mock AI Council deliberation mode is forbidden in production environments.'
  ) {
    super(message, 'MOCK_MODE_FORBIDDEN_IN_PRODUCTION', false);
    this.name = 'MockModeForbiddenError';
  }
}
