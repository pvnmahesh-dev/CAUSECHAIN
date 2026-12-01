import crypto from 'crypto';
import { IPaymentProvider } from './paymentProvider.interface';
import {
  CreateOrderInput,
  ProviderOrderResult,
  VerifySignatureInput,
} from './payment.types';
import { logger } from '../../utils/logger';

export class RazorpayPaymentProvider implements IPaymentProvider {
  private keyId: string;
  private keySecret: string;
  private webhookSecret: string;

  constructor(options?: { keyId?: string; keySecret?: string; webhookSecret?: string }) {
    const isProduction = process.env.NODE_ENV === 'production';
    this.keyId =
      options?.keyId ||
      process.env.RAZORPAY_KEY_ID ||
      (isProduction ? '' : 'rzp_test_causechain_dummy_key');
    this.keySecret =
      options?.keySecret ||
      process.env.RAZORPAY_KEY_SECRET ||
      (isProduction ? '' : 'causechain_dummy_secret_2026');
    this.webhookSecret =
      options?.webhookSecret ||
      process.env.RAZORPAY_WEBHOOK_SECRET ||
      (isProduction ? '' : 'causechain_dummy_webhook_secret_2026');
  }

  /**
   * Creates an order with Razorpay in TEST/PROD mode.
   * If live/sandbox credentials are valid, dispatches upstream HTTP request.
   * In non-production without live keys, generates a cryptographically compliant test order locally.
   */
  async createOrder(input: CreateOrderInput): Promise<ProviderOrderResult> {
    const isProduction = process.env.NODE_ENV === 'production';
    const isStaging = process.env.APP_ENV === 'staging';
    const hasUpstreamCreds =
      (this.keyId.startsWith('rzp_test_') || this.keyId.startsWith('rzp_live_')) &&
      this.keyId !== 'rzp_test_causechain_dummy_key' &&
      this.keySecret.length > 0 &&
      !this.keySecret.includes('dummy');

    if (isProduction && !isStaging && !hasUpstreamCreds) {
      throw new Error(
        'FATAL: Razorpay production credentials (RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET) are required in production.'
      );
    }

    if (hasUpstreamCreds) {
      try {
        const authHeader = 'Basic ' + Buffer.from(`${this.keyId}:${this.keySecret}`).toString('base64');
        const response = await fetch('https://api.razorpay.com/v1/orders', {
          method: 'POST',
          headers: {
            Authorization: authHeader,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            amount: input.amount,
            currency: input.currency,
            receipt: input.receipt,
            notes: input.notes,
          }),
        });

        if (!response.ok) {
          const errData = await response.json();
          logger.error('Razorpay order creation upstream failure', { errData });
          throw new Error(`Razorpay API error: ${response.statusText}`);
        }

        const data: any = await response.json();
        return {
          orderId: data.id,
          amount: data.amount,
          currency: data.currency,
          receipt: data.receipt,
          status: data.status,
        };
      } catch (err: any) {
        if (isProduction && !isStaging) {
          throw err;
        }
        logger.warn('Razorpay live upstream unreachable; falling back to local test order', {
          error: err.message,
        });
      }
    }

    if (isProduction && !isStaging) {
      throw new Error('FATAL: Local test payment order generation is prohibited in production.');
    }

    // Local Test Mode Generator (fully compliant order structure)
    const orderId = `order_${crypto.randomBytes(10).toString('hex')}`;
    return {
      orderId,
      amount: input.amount,
      currency: input.currency,
      receipt: input.receipt,
      status: 'created',
    };
  }

  /**
   * Cryptographically verifies payment signature using HMAC-SHA256:
   * signature = HMAC-SHA256(order_id + "|" + payment_id, key_secret)
   */
  verifyPaymentSignature(input: VerifySignatureInput): boolean {
    if (!this.keySecret || !input.orderId || !input.paymentId || !input.signature) {
      return false;
    }

    const payload = `${input.orderId}|${input.paymentId}`;
    const expectedSignature = crypto
      .createHmac('sha256', this.keySecret)
      .update(payload)
      .digest('hex');

    const signatureBuffer = Buffer.from(input.signature.trim(), 'utf8');
    const expectedBuffer = Buffer.from(expectedSignature, 'utf8');

    if (signatureBuffer.length !== expectedBuffer.length) {
      return false;
    }

    return crypto.timingSafeEqual(signatureBuffer, expectedBuffer);
  }

  /**
   * Cryptographically verifies incoming webhook payload using HMAC-SHA256 on raw body:
   * signature = HMAC-SHA256(rawBody, webhook_secret)
   */
  verifyWebhookSignature(rawBody: string | Buffer, signature: string, secret?: string): boolean {
    const effectiveSecret = secret || this.webhookSecret;
    if (!effectiveSecret || !rawBody || !signature) {
      return false;
    }

    const bodyBuffer = typeof rawBody === 'string' ? Buffer.from(rawBody, 'utf8') : rawBody;

    const expectedSignature = crypto
      .createHmac('sha256', effectiveSecret)
      .update(bodyBuffer)
      .digest('hex');

    const signatureBuffer = Buffer.from(signature.trim(), 'utf8');
    const expectedBuffer = Buffer.from(expectedSignature, 'utf8');

    if (signatureBuffer.length !== expectedBuffer.length) {
      return false;
    }

    return crypto.timingSafeEqual(signatureBuffer, expectedBuffer);
  }

  /**
   * Utility helper to generate valid signatures (used for test harnesses)
   */
  generateTestSignature(orderId: string, paymentId: string, secret?: string): string {
    return crypto
      .createHmac('sha256', secret || this.keySecret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');
  }

  /**
   * Utility helper to generate valid webhook signatures (used for test harnesses)
   */
  generateTestWebhookSignature(rawBody: string | Buffer, secret?: string): string {
    const bodyBuffer = typeof rawBody === 'string' ? Buffer.from(rawBody, 'utf8') : rawBody;
    return crypto
      .createHmac('sha256', secret || this.webhookSecret)
      .update(bodyBuffer)
      .digest('hex');
  }
}
