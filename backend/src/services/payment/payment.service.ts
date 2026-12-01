import crypto from 'crypto';
import { SubscriptionPlan, SubscriptionStatus, PaymentOrderStatus } from '../../lib/prisma';
import prisma from '../../config/database';
import { IPaymentProvider } from './paymentProvider.interface';
import { RazorpayPaymentProvider } from './razorpayProvider';
import { MockPaymentProvider } from './mockPaymentProvider';
import {
  PLAN_CONFIGS,
  PlanConfig,
  VerifySignatureInput,
  RazorpayWebhookPayload,
} from './payment.types';
import {
  InvalidPlanError,
  PaymentOrderNotFoundError,
  PaymentOrderAlreadyProcessedError,
  PaymentVerificationError,
  WebhookSignatureVerificationError,
  WebhookPayloadValidationError,
  UnauthorizedBillingAccessError,
} from '../../errors/payment.errors';
import { logger } from '../../utils/logger';

export class PaymentService {
  private provider: IPaymentProvider;

  constructor(provider?: IPaymentProvider) {
    if (provider) {
      this.provider = provider;
    } else if (process.env.NODE_ENV !== 'production' && process.env.PAYMENT_PROVIDER === 'mock') {
      this.provider = new MockPaymentProvider();
    } else {
      this.provider = new RazorpayPaymentProvider();
    }
  }

  /**
   * Sets custom provider for testing and mocking without live network calls.
   */
  public setProvider(provider: IPaymentProvider): void {
    this.provider = provider;
  }

  /**
   * Returns list of configured subscription plans with server-authoritative pricing.
   */
  getPlans(): PlanConfig[] {
    return Object.values(PLAN_CONFIGS);
  }

  /**
   * Retrieves active subscription and recent payment history for an authenticated user.
   */
  async getUserSubscription(userId: string) {
    const subscription = await prisma.subscription.findUnique({
      where: { userId },
    });

    const orders = await prisma.paymentOrder.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 10,
      include: {
        transactions: {
          select: {
            id: true,
            paymentId: true,
            amount: true,
            currency: true,
            status: true,
            method: true,
            createdAt: true,
          },
        },
      },
    });

    // Default to FREE if no subscription is recorded
    const activeSub = subscription || {
      plan: 'FREE' as SubscriptionPlan,
      status: 'ACTIVE' as SubscriptionStatus,
      currentPeriodStart: new Date(),
      currentPeriodEnd: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      cancelAtPeriodEnd: false,
      provider: 'INTERNAL',
    };

    return {
      subscription: activeSub,
      planConfig: PLAN_CONFIGS[activeSub.plan],
      orders,
    };
  }

  /**
   * Creates a checkout order server-side.
   * SECURITY INVARIANT: Amount is ALWAYS derived server-side from PLAN_CONFIGS.
   * Frontend-supplied amounts are strictly ignored.
   */
  async createCheckoutOrder(userId: string, plan: SubscriptionPlan, clientIp?: string) {
    if (!plan || !(plan in PLAN_CONFIGS)) {
      throw new InvalidPlanError(`Unknown subscription plan: '${plan}'.`);
    }

    if (plan === 'FREE') {
      throw new InvalidPlanError('Free tier does not require checkout processing.');
    }

    const planConfig = PLAN_CONFIGS[plan];
    const receipt = `rcpt_${userId.slice(0, 8)}_${Date.now()}`;

    // Create order with payment provider
    const providerOrder = await this.provider.createOrder({
      userId,
      plan,
      amount: planConfig.amount,
      currency: planConfig.currency,
      receipt,
      notes: {
        userId,
        plan,
      },
    });

    // Persist order in PostgreSQL
    const order = await prisma.paymentOrder.create({
      data: {
        userId,
        orderId: providerOrder.orderId,
        plan,
        amount: planConfig.amount,
        currency: planConfig.currency,
        status: 'CREATED',
        receipt,
      },
    });

    // Record billing audit log
    await prisma.billingAuditLog.create({
      data: {
        userId,
        action: 'ORDER_CREATED',
        details: {
          orderId: order.orderId,
          plan,
          amount: planConfig.amount,
          currency: planConfig.currency,
        },
        ipAddress: clientIp || null,
      },
    });

    logger.info('Payment order created successfully', {
      userId,
      orderId: order.orderId,
      plan,
      amount: planConfig.amount,
    });

    const isMock = this.provider instanceof MockPaymentProvider && process.env.NODE_ENV !== 'production';
    const mockPaymentId = isMock ? `pay_mock_${Date.now()}` : undefined;
    const mockSignature = isMock && mockPaymentId
      ? (this.provider as MockPaymentProvider).createSignature(order.orderId, mockPaymentId)
      : undefined;

    return {
      orderId: order.orderId,
      amount: order.amount,
      currency: order.currency,
      plan: order.plan,
      receipt: order.receipt,
      keyId: isMock
        ? 'rzp_mock_key'
        : process.env.RAZORPAY_KEY_ID ||
          (process.env.NODE_ENV === 'production' ? '' : 'rzp_test_causechain_dummy_key'),
      provider: isMock ? ('MOCK' as const) : ('RAZORPAY' as const),
      mockPaymentId,
      mockSignature,
    };
  }

  /**
   * Verifies payment signature and atomically transitions order and subscription states.
   * Uses PostgreSQL transactions with row-level locking to prevent race conditions or double crediting.
   */
  async verifyPayment(userId: string, input: VerifySignatureInput, clientIp?: string) {
    if (!input.orderId || !input.paymentId || !input.signature) {
      throw new PaymentVerificationError('Missing required payment verification parameters.');
    }

    // 1. Fetch order with ownership and status checks
    const order = await prisma.paymentOrder.findUnique({
      where: { orderId: input.orderId },
    });

    if (!order) {
      throw new PaymentOrderNotFoundError('Payment order not found in database.');
    }

    if (order.userId !== userId) {
      logger.warn('Unauthorized payment verification attempt: user mismatch', {
        orderUserId: order.userId,
        requestUserId: userId,
        orderId: input.orderId,
      });
      throw new UnauthorizedBillingAccessError('Order belongs to a different user context.');
    }

    // Optional workspace ownership / membership boundary verification
    if (input.workspaceId) {
      const workspace = await prisma.project.findUnique({
        where: { id: input.workspaceId },
        include: { members: true },
      });
      if (!workspace) {
        throw new UnauthorizedBillingAccessError(`Workspace '${input.workspaceId}' not found.`);
      }
      const hasAccess = workspace.ownerId === userId || workspace.members.some((m: { userId: string }) => m.userId === userId);
      if (!hasAccess) {
        logger.warn('Unauthorized billing access: user does not belong to specified workspace', {
          userId,
          workspaceId: input.workspaceId,
        });
        throw new UnauthorizedBillingAccessError('User does not belong to the specified workspace.');
      }
    }

    // Verify payment ID is not already bound to a different order
    const existingTx = await prisma.paymentTransaction.findUnique({
      where: { paymentId: input.paymentId },
    });
    if (existingTx && existingTx.orderId !== input.orderId) {
      logger.warn('Payment ID belongs to a different order', {
        submittedOrderId: input.orderId,
        existingOrderId: existingTx.orderId,
        paymentId: input.paymentId,
      });
      throw new PaymentVerificationError(`Payment ID '${input.paymentId}' is already associated with order '${existingTx.orderId}'.`);
    }

    if (order.status !== 'CREATED') {
      throw new PaymentOrderAlreadyProcessedError(
        `Order ${order.orderId} has already been processed with status '${order.status}'.`
      );
    }

    // 2. Cryptographic signature check
    const isValid = this.provider.verifyPaymentSignature(input);

    if (!isValid) {
      await prisma.$transaction(async (tx) => {
        await tx.paymentOrder.update({
          where: { orderId: input.orderId },
          data: { status: 'FAILED' },
        });

        await tx.paymentTransaction.create({
          data: {
            orderId: input.orderId,
            paymentId: input.paymentId,
            amount: order.amount,
            currency: order.currency,
            status: 'FAILED',
            signature: input.signature,
            verified: false,
          },
        });

        await tx.billingAuditLog.create({
          data: {
            userId,
            action: 'PAYMENT_VERIFICATION_FAILED',
            details: {
              orderId: input.orderId,
              paymentId: input.paymentId,
              reason: 'HMAC_SIGNATURE_MISMATCH',
            },
            ipAddress: clientIp || null,
          },
        });
      });

      logger.error('Payment verification failed: HMAC signature mismatch', {
        userId,
        orderId: input.orderId,
      });

      throw new PaymentVerificationError('HMAC-SHA256 signature verification failed.');
    }

    // 3. Signature is valid! Perform atomic state transition with row lock
    return await prisma.$transaction(async (tx) => {
      // Re-lock and re-check in transaction to guarantee mutual exclusion
      const lockedOrders = await tx.$queryRaw<
        Array<{
          id: string;
          user_id: string;
          order_id: string;
          plan: SubscriptionPlan;
          amount: number;
          currency: string;
          status: PaymentOrderStatus;
          receipt: string;
        }>
      >`
        SELECT id, user_id, order_id, plan, amount, currency, status, receipt
        FROM payment_orders
        WHERE order_id = ${input.orderId}
        FOR UPDATE;
      `;

      if (lockedOrders.length === 0 || lockedOrders[0].status !== 'CREATED') {
        throw new PaymentOrderAlreadyProcessedError(
          `Order ${input.orderId} is no longer in CREATED status.`
        );
      }

      // Record captured transaction
      await tx.paymentTransaction.create({
        data: {
          orderId: input.orderId,
          paymentId: input.paymentId,
          amount: order.amount,
          currency: order.currency,
          status: 'CAPTURED',
          verified: true,
          signature: input.signature,
        },
      });

      // Update order status to PAID
      await tx.paymentOrder.update({
        where: { orderId: input.orderId },
        data: { status: 'PAID' },
      });

      // Upsert user subscription
      const now = new Date();
      const periodEnd = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000); // 30-day billing cycle
      const providerName = this.provider instanceof MockPaymentProvider ? 'MOCK' : 'RAZORPAY';

      const subscription = await tx.subscription.upsert({
        where: { userId },
        create: {
          userId,
          plan: order.plan,
          status: 'ACTIVE',
          currentPeriodStart: now,
          currentPeriodEnd: periodEnd,
          cancelAtPeriodEnd: false,
          provider: providerName,
        },
        update: {
          plan: order.plan,
          status: 'ACTIVE',
          currentPeriodStart: now,
          currentPeriodEnd: periodEnd,
          cancelAtPeriodEnd: false,
          provider: providerName,
        },
      });

      // Write audit log
      await tx.billingAuditLog.create({
        data: {
          userId,
          action: 'PAYMENT_CAPTURED',
          details: {
            orderId: input.orderId,
            paymentId: input.paymentId,
            plan: order.plan,
            amount: order.amount,
          },
          ipAddress: clientIp || null,
        },
      });

      logger.info('Payment verified and subscription activated', {
        userId,
        orderId: input.orderId,
        paymentId: input.paymentId,
        plan: order.plan,
      });

      return {
        success: true,
        orderId: order.orderId,
        paymentId: input.paymentId,
        subscription,
      };
    });
  }

  /**
   * Processes incoming payment provider webhooks with signature verification and idempotency.
   */
  async handleWebhook(rawBody: string | Buffer, signature: string, secret?: string) {
    // 1. Verify webhook cryptographic signature over rawBody
    if (!rawBody || (typeof rawBody === 'string' && rawBody.trim().length === 0)) {
      throw new WebhookSignatureVerificationError('Missing raw request body for webhook signature verification.');
    }
    const isValid = this.provider.verifyWebhookSignature(rawBody, signature, secret);
    if (!isValid) {
      logger.error('Webhook rejected: Invalid cryptographic signature');
      throw new WebhookSignatureVerificationError('Invalid webhook signature.');
    }

    // 2. Parse payload safely
    const bodyStr = typeof rawBody === 'string' ? rawBody : rawBody.toString('utf8');
    let payload: RazorpayWebhookPayload;
    try {
      payload = JSON.parse(bodyStr);
    } catch {
      throw new WebhookPayloadValidationError('Malformed JSON payload in webhook body.');
    }

    if (!payload || !payload.event) {
      throw new WebhookPayloadValidationError('Missing event type in webhook payload.');
    }

    const paymentEntity = payload.payload?.payment?.entity;
    const paymentId = paymentEntity?.id;
    const orderId = paymentEntity?.order_id;
    const eventId = `rzp_${payload.event}_${paymentId || payload.payload?.order?.entity?.id || Date.now()}`;
    const payloadHash = crypto.createHash('sha256').update(bodyStr).digest('hex');

    // 3. Webhook Idempotency Check: Store event ID
    try {
      await prisma.webhookEvent.create({
        data: {
          eventId,
          eventType: payload.event,
          provider: this.provider instanceof MockPaymentProvider ? 'MOCK' : 'RAZORPAY',
          payloadHash,
          status: 'PROCESSED',
        },
      });
    } catch (err: any) {
      if (err.code === 'P2002') {
        // Unique constraint violation -> Already processed!
        logger.info('Webhook duplicate detected; ignoring safely for idempotency', { eventId });
        return { status: 'already_processed', eventId };
      }
      throw err;
    }

    // 4. Handle Event Types with strict invariant enforcement
    if (payload.event === 'payment.captured') {
      if (!paymentEntity) {
        throw new WebhookPayloadValidationError('Missing payment entity for payment.captured event.');
      }
      if (!paymentId || typeof paymentId !== 'string' || paymentId.trim().length === 0) {
        throw new WebhookPayloadValidationError('Missing or invalid payment ID in webhook entity.');
      }
      if (!orderId || typeof orderId !== 'string' || orderId.trim().length === 0) {
        throw new WebhookPayloadValidationError('Missing order ID in payment entity.');
      }

      // Check: Webhook order entity ID vs Payment entity order ID
      const webhookOrderId = payload.payload?.order?.entity?.id;
      if (webhookOrderId && webhookOrderId !== orderId) {
        logger.error('Payment entity order ID does not match webhook order entity ID', {
          paymentOrderId: orderId,
          webhookOrderId,
        });
        throw new WebhookPayloadValidationError(
          `Payment entity order_id '${orderId}' does not match webhook order entity id '${webhookOrderId}'.`
        );
      }

      // Explicit accepted state check: payment must be in 'captured' state
      if (paymentEntity.status !== 'captured') {
        logger.warn('Payment entity is not in captured status', { paymentId, status: paymentEntity.status });
        throw new WebhookPayloadValidationError(`Payment status is '${paymentEntity.status}', expected 'captured'.`);
      }

      return await prisma.$transaction(async (tx) => {
        // Acquire row lock on local order
        const lockedOrders = await tx.$queryRaw<
          Array<{
            id: string;
            user_id: string;
            order_id: string;
            plan: SubscriptionPlan;
            amount: number;
            currency: string;
            status: PaymentOrderStatus;
            receipt: string;
          }>
        >`
          SELECT id, user_id, order_id, plan, amount, currency, status, receipt
          FROM payment_orders
          WHERE order_id = ${orderId}
          FOR UPDATE;
        `;

        if (lockedOrders.length === 0) {
          logger.warn('Webhook rejected: order not found in database', { orderId });
          throw new PaymentOrderNotFoundError(`Order '${orderId}' not found in database.`);
        }

        const localOrder = lockedOrders[0];

        // Invariant: Verify payment ID is not already bound to a different order in database
        const existingTx = await tx.paymentTransaction.findUnique({
          where: { paymentId },
        });
        if (existingTx && existingTx.orderId !== orderId) {
          logger.error('Payment ID belongs to a different order in database', {
            paymentId,
            orderId,
            existingOrderId: existingTx.orderId,
          });
          await prisma.billingAuditLog.create({
            data: {
              userId: localOrder.user_id,
              action: 'WEBHOOK_PAYMENT_ID_MISMATCH',
              details: { orderId, paymentId, existingOrderId: existingTx.orderId },
            },
          });
          throw new WebhookPayloadValidationError(
            `Payment '${paymentId}' is already associated with order '${existingTx.orderId}'.`
          );
        }

        // Invariant: Workspace notes boundary
        const webhookWorkspaceId =
          (paymentEntity as any).notes?.workspace_id ||
          (payload.payload?.order?.entity as any)?.notes?.workspace_id;
        if (webhookWorkspaceId) {
          const workspace = await tx.project.findUnique({
            where: { id: webhookWorkspaceId },
            include: { members: true },
          });
          if (
            workspace &&
            workspace.ownerId !== localOrder.user_id &&
            !workspace.members.some((m: { userId: string }) => m.userId === localOrder.user_id)
          ) {
            logger.warn('Webhook rejected: payment associated with a different workspace', {
              orderUserId: localOrder.user_id,
              workspaceId: webhookWorkspaceId,
            });
            await prisma.billingAuditLog.create({
              data: {
                userId: localOrder.user_id,
                action: 'WEBHOOK_WORKSPACE_MISMATCH',
                details: { orderId, paymentId, workspaceId: webhookWorkspaceId },
              },
            });
            throw new UnauthorizedBillingAccessError('Payment is associated with a different workspace.');
          }
        }

        // Invariant: Amount match against server-authoritative local order
        if (paymentEntity.amount !== localOrder.amount) {
          logger.error('Webhook amount mismatch detected', {
            orderId,
            expected: localOrder.amount,
            received: paymentEntity.amount,
          });
          // Persist audit log immediately on primary client so it survives transaction rollback
          await prisma.billingAuditLog.create({
            data: {
              userId: localOrder.user_id,
              action: 'WEBHOOK_AMOUNT_MISMATCH',
              details: {
                orderId,
                paymentId,
                expectedAmount: localOrder.amount,
                receivedAmount: paymentEntity.amount,
              },
            },
          });
          throw new WebhookPayloadValidationError(
            `Payment amount ${paymentEntity.amount} does not match order amount ${localOrder.amount}.`
          );
        }

        // Invariant: Currency match against server-authoritative local order
        if (paymentEntity.currency !== localOrder.currency) {
          logger.error('Webhook currency mismatch detected', {
            orderId,
            expected: localOrder.currency,
            received: paymentEntity.currency,
          });
          // Persist audit log immediately on primary client so it survives transaction rollback
          await prisma.billingAuditLog.create({
            data: {
              userId: localOrder.user_id,
              action: 'WEBHOOK_CURRENCY_MISMATCH',
              details: {
                orderId,
                paymentId,
                expectedCurrency: localOrder.currency,
                receivedCurrency: paymentEntity.currency,
              },
            },
          });
          throw new WebhookPayloadValidationError(
            `Payment currency ${paymentEntity.currency} does not match order currency ${localOrder.currency}.`
          );
        }

        // Out-of-order check: If order is ALREADY in PAID status, do NOT extend subscription again
        if (localOrder.status === 'PAID') {
          logger.info('Webhook received for already PAID order; preventing duplicate subscription extension', { orderId });
          return { status: 'already_paid_noop', orderId, eventId };
        }

        if (localOrder.status !== 'CREATED') {
          logger.warn('Webhook received for order with non-CREATED status', { orderId, status: localOrder.status });
          throw new PaymentOrderAlreadyProcessedError(`Order '${orderId}' is in non-creatable status '${localOrder.status}'.`);
        }

        // Verify user ownership
        const userExists = await tx.user.findUnique({
          where: { id: localOrder.user_id },
        });
        if (!userExists) {
          throw new UnauthorizedBillingAccessError(`Order owner user '${localOrder.user_id}' does not exist.`);
        }

        // Transition order status to PAID
        await tx.paymentOrder.update({
          where: { orderId },
          data: { status: 'PAID' },
        });

        // Upsert payment transaction
        await tx.paymentTransaction.upsert({
          where: { paymentId },
          create: {
            orderId,
            paymentId,
            amount: paymentEntity.amount,
            currency: paymentEntity.currency,
            status: 'CAPTURED',
            method: paymentEntity.method || 'unknown',
            verified: true,
          },
          update: {
            status: 'CAPTURED',
            verified: true,
          },
        });

        // Activate / extend subscription
        const now = new Date();
        const periodEnd = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
        const providerName = this.provider instanceof MockPaymentProvider ? 'MOCK' : 'RAZORPAY';

        await tx.subscription.upsert({
          where: { userId: localOrder.user_id },
          create: {
            userId: localOrder.user_id,
            plan: localOrder.plan,
            status: 'ACTIVE',
            currentPeriodStart: now,
            currentPeriodEnd: periodEnd,
            cancelAtPeriodEnd: false,
            provider: providerName,
          },
          update: {
            plan: localOrder.plan,
            status: 'ACTIVE',
            currentPeriodStart: now,
            currentPeriodEnd: periodEnd,
            cancelAtPeriodEnd: false,
            provider: providerName,
          },
        });

        await tx.billingAuditLog.create({
          data: {
            userId: localOrder.user_id,
            action: 'WEBHOOK_PAYMENT_CAPTURED',
            details: { orderId, paymentId, eventId, plan: localOrder.plan, amount: localOrder.amount },
          },
        });

        return { status: 'processed', eventId, event: payload.event, orderId, paymentId };
      });
    } else if (payload.event === 'payment.failed') {
      if (!paymentEntity) {
        throw new WebhookPayloadValidationError('Missing payment entity for payment.failed event.');
      }
      if (!orderId) {
        return { status: 'ignored_no_order', eventId };
      }

      // Out-of-order guard: A failed payment event CANNOT downgrade an already PAID order!
      return await prisma.$transaction(async (tx) => {
        const lockedOrders = await tx.$queryRaw<
          Array<{
            id: string;
            order_id: string;
            status: PaymentOrderStatus;
          }>
        >`
          SELECT id, order_id, status
          FROM payment_orders
          WHERE order_id = ${orderId}
          FOR UPDATE;
        `;

        if (lockedOrders.length === 0) {
          return { status: 'order_not_found', orderId };
        }

        const localOrder = lockedOrders[0];
        if (localOrder.status === 'PAID') {
          logger.warn('Rejected attempt to downgrade PAID order via payment.failed webhook', { orderId });
          return { status: 'cannot_downgrade_paid_order', orderId };
        }

        if (localOrder.status === 'CREATED') {
          await tx.paymentOrder.update({
            where: { orderId },
            data: { status: 'FAILED' },
          });
          if (paymentId) {
            await tx.paymentTransaction.upsert({
              where: { paymentId },
              create: {
                orderId,
                paymentId,
                amount: paymentEntity.amount || 0,
                currency: paymentEntity.currency || 'INR',
                status: 'FAILED',
                method: paymentEntity.method || 'unknown',
                verified: false,
              },
              update: {
                status: 'FAILED',
              },
            });
          }
        }
        return { status: 'marked_failed', orderId, eventId };
      });
    }

    return { status: 'ignored_unsupported_event', eventId, event: payload.event };
  }

  /**
   * Schedules subscription cancellation at the end of the current billing cycle.
   */
  async cancelSubscription(userId: string) {
    const sub = await prisma.subscription.findUnique({
      where: { userId },
    });

    if (!sub || sub.plan === 'FREE') {
      return { success: false, message: 'No active paid subscription to cancel.' };
    }

    const updated = await prisma.subscription.update({
      where: { userId },
      data: { cancelAtPeriodEnd: true },
    });

    await prisma.billingAuditLog.create({
      data: {
        userId,
        action: 'SUBSCRIPTION_CANCELLATION_SCHEDULED',
        details: { plan: sub.plan, currentPeriodEnd: sub.currentPeriodEnd },
      },
    });

    return {
      success: true,
      subscription: updated,
      message: 'Subscription will remain active until the end of the current billing period.',
    };
  }
}

export const paymentService = new PaymentService();
