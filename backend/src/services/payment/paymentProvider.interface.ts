import {
  CreateOrderInput,
  ProviderOrderResult,
  VerifySignatureInput,
} from './payment.types';

export interface IPaymentProvider {
  /**
   * Creates a payment order with the underlying gateway (e.g. Razorpay).
   */
  createOrder(input: CreateOrderInput): Promise<ProviderOrderResult>;

  /**
   * Cryptographically verifies the checkout payment signature returned by the client.
   * Uses RFC 2104 HMAC-SHA256 with constant-time equality check.
   */
  verifyPaymentSignature(input: VerifySignatureInput): boolean;

  /**
   * Cryptographically verifies incoming webhook payload signatures against provider secret.
   */
  verifyWebhookSignature(rawBody: string | Buffer, signature: string, secret?: string): boolean;
}
