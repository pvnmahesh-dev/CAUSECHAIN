import { Router } from 'express';
import { billingController } from '../controllers/billing.controller';
import { authenticate } from '../middleware/authenticate';
import { billingRateLimiter, webhookRateLimiter } from '../middleware/rateLimiter';

const router = Router();

// Public / open plans list
router.get('/plans', billingController.getPlans);

// Authenticated user subscription & history
router.get('/subscription', authenticate, billingController.getSubscription);

// Authenticated order creation (with rate limiter)
router.post('/order', authenticate, billingRateLimiter.middleware(), billingController.createOrder);

// Authenticated payment signature verification
router.post('/verify', authenticate, billingController.verifyPayment);

// Authenticated subscription cancellation
router.post('/cancel', authenticate, billingController.cancelSubscription);

// Payment provider webhook endpoint (with rate limiter & signature check)
router.post('/webhook', webhookRateLimiter.middleware(), billingController.handleWebhook);

export default router;
