import { AppError } from '../middleware/errorHandler';

export class PaymentError extends Error implements AppError {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(message: string, statusCode = 400, code = 'PAYMENT_ERROR') {
    super(message);
    this.name = 'PaymentError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export class PaymentVerificationError extends PaymentError {
  constructor(message = 'Payment signature verification failed. Forged or corrupted signature.') {
    super(message, 400, 'PAYMENT_SIGNATURE_INVALID');
    this.name = 'PaymentVerificationError';
  }
}

export class PaymentOrderNotFoundError extends PaymentError {
  constructor(message = 'Payment order not found.') {
    super(message, 404, 'PAYMENT_ORDER_NOT_FOUND');
    this.name = 'PaymentOrderNotFoundError';
  }
}

export class PaymentOrderAlreadyProcessedError extends PaymentError {
  constructor(message = 'This payment order has already been processed or completed.') {
    super(message, 409, 'PAYMENT_ORDER_ALREADY_PROCESSED');
    this.name = 'PaymentOrderAlreadyProcessedError';
  }
}

export class InvalidPlanError extends PaymentError {
  constructor(message = 'Invalid or unsupported subscription plan.') {
    super(message, 400, 'INVALID_SUBSCRIPTION_PLAN');
    this.name = 'InvalidPlanError';
  }
}

export class WebhookSignatureVerificationError extends PaymentError {
  constructor(message = 'Webhook cryptographic signature verification failed.') {
    super(message, 400, 'WEBHOOK_SIGNATURE_INVALID');
    this.name = 'WebhookSignatureVerificationError';
  }
}

export class WebhookPayloadValidationError extends PaymentError {
  constructor(message = 'Webhook payload validation failed.') {
    super(message, 400, 'WEBHOOK_PAYLOAD_INVALID');
    this.name = 'WebhookPayloadValidationError';
  }
}

export class UnauthorizedBillingAccessError extends PaymentError {
  constructor(message = 'Access forbidden: You do not have permission to access or modify this billing record.') {
    super(message, 403, 'UNAUTHORIZED_BILLING_ACCESS');
    this.name = 'UnauthorizedBillingAccessError';
  }
}
