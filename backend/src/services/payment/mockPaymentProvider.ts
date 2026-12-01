import crypto from 'crypto';
import { IPaymentProvider } from './paymentProvider.interface';
import {
  CreateOrderInput,
  ProviderOrderResult,
  VerifySignatureInput,
} from './payment.types';

export class MockPaymentProvider implements IPaymentProvider {
  public secret: string;
  public webhookSecret: string;
  public simulateFailure: boolean = false;
  public createdOrders: Map<string, CreateOrderInput> = new Map();

  constructor(secret = 'mock_rzp_secret_key_1234567890', webhookSecret = 'mock_webhook_secret_1234567890') {
    this.secret = secret;
    this.webhookSecret = webhookSecret;
  }

  async createOrder(input: CreateOrderInput): Promise<ProviderOrderResult> {
    if (this.simulateFailure) {
      throw new Error('SIMULATED_PAYMENT_GATEWAY_DOWN');
    }
    const orderId = `order_mock_${crypto.randomBytes(8).toString('hex')}`;
    this.createdOrders.set(orderId, input);

    return {
      orderId,
      amount: input.amount,
      currency: input.currency,
      receipt: input.receipt,
      status: 'created',
    };
  }

  verifyPaymentSignature(input: VerifySignatureInput): boolean {
    if (!input.orderId || !input.paymentId || !input.signature) {
      return false;
    }
    const payload = `${input.orderId}|${input.paymentId}`;
    const expected = crypto.createHmac('sha256', this.secret).update(payload).digest('hex');

    const sigBuf = Buffer.from(input.signature.trim(), 'utf8');
    const expBuf = Buffer.from(expected, 'utf8');

    if (sigBuf.length !== expBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(sigBuf, expBuf);
  }

  verifyWebhookSignature(rawBody: string | Buffer, signature: string, secret?: string): boolean {
    if (!rawBody || !signature) {
      return false;
    }
    const sec = secret || this.webhookSecret;
    const bodyBuffer = typeof rawBody === 'string' ? Buffer.from(rawBody, 'utf8') : rawBody;
    const expected = crypto.createHmac('sha256', sec).update(bodyBuffer).digest('hex');

    const sigBuf = Buffer.from(signature.trim(), 'utf8');
    const expBuf = Buffer.from(expected, 'utf8');

    if (sigBuf.length !== expBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(sigBuf, expBuf);
  }

  createSignature(orderId: string, paymentId: string): string {
    return crypto
      .createHmac('sha256', this.secret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');
  }

  createWebhookSignature(rawBody: string | Buffer): string {
    const bodyBuffer = typeof rawBody === 'string' ? Buffer.from(rawBody, 'utf8') : rawBody;
    return crypto.createHmac('sha256', this.webhookSecret).update(bodyBuffer).digest('hex');
  }
}
