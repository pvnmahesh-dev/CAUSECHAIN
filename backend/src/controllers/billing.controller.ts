import { Request, Response, NextFunction } from 'express';
import { PaymentService } from '../services/payment/payment.service';
import { SubscriptionPlan } from '../lib/prisma';
import { logger } from '../utils/logger';

const paymentService = new PaymentService();

/**
 * Controller handling subscription plans, checkout order creation,
 * cryptographic payment signature verification, subscription cancellation,
 * and incoming webhook processing.
 */
export class BillingController {
  private service: PaymentService;

  constructor(service?: PaymentService) {
    this.service = service || paymentService;
  }

  /**
   * GET /api/billing/plans
   * Lists available subscription plans and server-authoritative pricing.
   */
  public getPlans = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const plans = this.service.getPlans();
      res.status(200).json({
        success: true,
        data: plans,
      });
    } catch (err) {
      next(err);
    }
  };

  /**
   * GET /api/billing/subscription
   * Returns authenticated user's current subscription and recent order history.
   */
  public getSubscription = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user?.id;
      if (!userId) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const subscriptionData = await this.service.getUserSubscription(userId);
      res.status(200).json({
        success: true,
        data: subscriptionData,
      });
    } catch (err) {
      next(err);
    }
  };

  /**
   * POST /api/billing/order
   * Creates a checkout order with Razorpay test mode.
   * Server strictly derives the amount from plan configuration.
   */
  public createOrder = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user?.id;
      if (!userId) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const { plan } = req.body;
      if (!plan) {
        res.status(400).json({ success: false, error: 'Missing required field: plan.' });
        return;
      }

      const order = await this.service.createCheckoutOrder(userId, plan as SubscriptionPlan, req.ip);
      res.status(201).json({
        success: true,
        data: order,
      });
    } catch (err) {
      next(err);
    }
  };

  /**
   * POST /api/billing/verify
   * Verifies client-submitted Razorpay signature and activates subscription atomically.
   */
  public verifyPayment = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user?.id;
      if (!userId) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const { orderId, paymentId, signature, workspaceId } = req.body;
      if (!orderId || !paymentId || !signature) {
        res.status(400).json({
          success: false,
          error: 'Missing required verification fields: orderId, paymentId, signature.',
        });
        return;
      }

      const result = await this.service.verifyPayment(
        userId,
        { orderId, paymentId, signature, workspaceId },
        req.ip
      );

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (err) {
      next(err);
    }
  };

  /**
   * POST /api/billing/cancel
   * Schedules subscription cancellation at the end of the current billing period.
   */
  public cancelSubscription = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user?.id;
      if (!userId) {
        res.status(401).json({ success: false, error: 'Unauthorized' });
        return;
      }

      const result = await this.service.cancelSubscription(userId);
      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (err) {
      next(err);
    }
  };

  /**
   * POST /api/billing/webhook
   * Ingests asynchronous webhook events from payment gateway with HMAC verification.
   */
  public handleWebhook = async (req: Request, res: Response, _next: NextFunction): Promise<void> => {
    try {
      const signature = (req.headers['x-razorpay-signature'] as string) || '';
      if (!signature) {
        res.status(400).json({ success: false, error: 'Missing X-Razorpay-Signature header.' });
        return;
      }

      const rawBody = req.rawBody || JSON.stringify(req.body);
      const result = await this.service.handleWebhook(rawBody, signature);

      res.status(200).json({
        success: true,
        data: result,
      });
    } catch (err: any) {
      logger.error('Webhook processing error', { message: err.message });
      if (err.statusCode) {
        res.status(err.statusCode).json({ success: false, error: err.message });
      } else {
        res.status(400).json({ success: false, error: 'Webhook processing failed.' });
      }
    }
  };
}

export const billingController = new BillingController();
