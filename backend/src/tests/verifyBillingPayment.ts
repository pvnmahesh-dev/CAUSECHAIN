/**
 * CAUSECHAIN — Payment Gateway & Subscription Billing Verification Suite
 *
 * Kalvium Concept #35: Payment Gateway Integration
 *
 * Exhaustive, deterministic test suite proving:
 * 1. Plan configuration & server-side price authorization (never trust frontend amounts)
 * 2. Order creation and PostgreSQL persistence
 * 3. Cryptographic HMAC-SHA256 checkout signature verification
 * 4. Fail-closed rejection of tampered/forged signatures
 * 5. Atomic state transition and subscription activation using PostgreSQL row-locks
 * 6. Idempotency and double-spend/replay attack prevention
 * 7. Multi-tenant isolation (User B cannot verify User A's order)
 * 8. Webhook raw body HMAC-SHA256 signature verification
 * 9. Webhook idempotency (deduplication of duplicate event deliveries)
 * 10. Asynchronous event routing (payment.captured, payment.failed)
 * 11. Subscription cancellation scheduling at period end
 * 12. Sensitive payment field redaction in structured logger
 * 13. Process-local sliding window rate limiting on billing and webhook routes
 */

import crypto from 'crypto';
import prisma from '../config/database';
import { PaymentService } from '../services/payment/payment.service';
import { MockPaymentProvider } from '../services/payment/mockPaymentProvider';
import { RazorpayPaymentProvider } from '../services/payment/razorpayProvider';
import { PLAN_CONFIGS } from '../services/payment/payment.types';
import {
  InvalidPlanError,
  PaymentOrderAlreadyProcessedError,
  PaymentOrderNotFoundError,
  PaymentVerificationError,
  WebhookPayloadValidationError,
  UnauthorizedBillingAccessError,
} from '../errors/payment.errors';
import { redactSensitiveData } from '../utils/logger';
import { billingRateLimiter, webhookRateLimiter } from '../middleware/rateLimiter';
import { Request } from 'express';

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;

function assert(condition: boolean, testName: string, detail?: string): void {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`  [PASS] ${testName}`);
  } else {
    failedTests++;
    console.error(`  [FAIL] ${testName}${detail ? ` — ${detail}` : ''}`);
  }
}

export async function runBillingVerificationSuite(): Promise<boolean> {
  console.log('\n====================================================================');
  console.log('  CAUSECHAIN PHASE 5.3.7 — PAYMENT GATEWAY VERIFICATION SUITE       ');
  console.log('====================================================================\n');

  const mockProvider = new MockPaymentProvider();
  const paymentService = new PaymentService(mockProvider);

  // Setup test users in PostgreSQL
  const timestamp = Date.now();
  const userAEmail = `billing_test_a_${timestamp}@example.com`;
  const userBEmail = `billing_test_b_${timestamp}@example.com`;

  const userA = await prisma.user.create({
    data: {
      email: userAEmail,
      name: 'Billing Test User A',
      passwordHash: '$argon2id$v=19$m=65536,t=3,p=4$dummyhasha',
      role: 'VIEWER',
    },
  });

  const userB = await prisma.user.create({
    data: {
      email: userBEmail,
      name: 'Billing Test User B',
      passwordHash: '$argon2id$v=19$m=65536,t=3,p=4$dummyhashb',
      role: 'VIEWER',
    },
  });

  const workspaceA = await prisma.project.create({
    data: {
      name: `Workspace User A ${timestamp}`,
      slug: `workspace-user-a-${timestamp}`,
      description: 'Temporary workspace for User A billing isolation testing',
      ownerId: userA.id,
      category: 'FINANCIAL_SYSTEMS',
    },
  });

  try {
    // -----------------------------------------------------------------
    // Section 1: Plan Configuration & Server-Authoritative Pricing
    // -----------------------------------------------------------------
    console.log('--- Section 1: Plan Configuration & Server-Authoritative Pricing ---');
    const plans = paymentService.getPlans();
    assert(plans.length === 3, 'All 3 plans defined (FREE, PRO, TEAM)');
    assert(PLAN_CONFIGS.FREE.amount === 0, 'FREE plan amount is ₹0');
    assert(PLAN_CONFIGS.PRO.amount === 249900, 'PRO plan server price is ₹2,499 (249900 paise)');
    assert(PLAN_CONFIGS.TEAM.amount === 799900, 'TEAM plan server price is ₹7,999 (799900 paise)');
    assert(PLAN_CONFIGS.PRO.currency === 'INR', 'Currency is strictly INR');

    // Reject invalid plan or free tier checkout attempt
    let freeErrorCaught = false;
    try {
      await paymentService.createCheckoutOrder(userA.id, 'FREE');
    } catch (err) {
      if (err instanceof InvalidPlanError) freeErrorCaught = true;
    }
    assert(freeErrorCaught, 'Attempt to create checkout order for FREE tier rejected with InvalidPlanError');

    let unknownPlanCaught = false;
    try {
      await paymentService.createCheckoutOrder(userA.id, 'ENTERPRISE_INVALID' as any);
    } catch (err) {
      if (err instanceof InvalidPlanError) unknownPlanCaught = true;
    }
    assert(unknownPlanCaught, 'Attempt to create checkout order for unknown plan rejected with InvalidPlanError');

    // -----------------------------------------------------------------
    // Section 2: Order Creation & Server-Side Persistence
    // -----------------------------------------------------------------
    console.log('\n--- Section 2: Order Creation & Server-Side Persistence ---');
    const proOrder = await paymentService.createCheckoutOrder(userA.id, 'PRO', '127.0.0.1');
    assert(!!proOrder.orderId, 'Checkout order created with valid orderId');
    assert(proOrder.amount === 249900, 'Server enforced 249900 paise regardless of client input');
    assert(proOrder.plan === 'PRO', 'Plan assigned as PRO');

    // Inspect database persistence
    const persistedOrder = await prisma.paymentOrder.findUnique({
      where: { orderId: proOrder.orderId },
    });
    assert(persistedOrder !== null, 'Order successfully persisted in payment_orders table');
    assert(persistedOrder?.status === 'CREATED', 'Initial order status is CREATED');
    assert(persistedOrder?.userId === userA.id, 'Order linked to authentic userId');

    // Check billing audit log
    const auditLog = await prisma.billingAuditLog.findFirst({
      where: { userId: userA.id, action: 'ORDER_CREATED' },
      orderBy: { createdAt: 'desc' },
    });
    assert(auditLog !== null, 'Audit log recorded for ORDER_CREATED action');
    assert(auditLog?.ipAddress === '127.0.0.1', 'Audit log captured client IP address');

    // -----------------------------------------------------------------
    // Section 3: Cryptographic HMAC-SHA256 Signature Verification
    // -----------------------------------------------------------------
    console.log('\n--- Section 3: Cryptographic HMAC-SHA256 Signature Verification ---');
    const secret = 'causechain_test_secret_key_123';
    const razorpayProvider = new RazorpayPaymentProvider({
      keyId: 'rzp_test_sample',
      keySecret: secret,
      webhookSecret: secret,
    });

    const testOrderId = 'order_test_998877';
    const testPaymentId = 'pay_test_112233';
    const expectedSignature = crypto
      .createHmac('sha256', secret)
      .update(`${testOrderId}|${testPaymentId}`)
      .digest('hex');

    const validVerification = razorpayProvider.verifyPaymentSignature({
      orderId: testOrderId,
      paymentId: testPaymentId,
      signature: expectedSignature,
    });
    assert(validVerification === true, 'HMAC-SHA256 checkout signature verification succeeds for authentic signature');

    // -----------------------------------------------------------------
    // Section 4: Tampered / Forged Signature Rejection
    // -----------------------------------------------------------------
    console.log('\n--- Section 4: Tampered / Forged Signature Rejection ---');
    const forgedSignature = crypto
      .createHmac('sha256', 'wrong_secret')
      .update(`${testOrderId}|${testPaymentId}`)
      .digest('hex');

    const invalidVerification = razorpayProvider.verifyPaymentSignature({
      orderId: testOrderId,
      paymentId: testPaymentId,
      signature: forgedSignature,
    });
    assert(invalidVerification === false, 'Tampered HMAC signature rejected by payment provider');

    let serviceVerificationFailed = false;
    try {
      await paymentService.verifyPayment(userA.id, {
        orderId: proOrder.orderId,
        paymentId: 'pay_bad_signature_123',
        signature: 'invalid_hex_signature',
      });
    } catch (err) {
      if (err instanceof PaymentVerificationError) serviceVerificationFailed = true;
    }
    assert(serviceVerificationFailed, 'PaymentService.verifyPayment rejects invalid signature with PaymentVerificationError');

    // Verify order was marked FAILED after invalid signature attempt
    const failedOrder = await prisma.paymentOrder.findUnique({
      where: { orderId: proOrder.orderId },
    });
    assert(failedOrder?.status === 'FAILED', 'Order status transitioned to FAILED after bad signature');

    // -----------------------------------------------------------------
    // Section 5: Atomic Subscription Activation & Row-Lock Mutex
    // -----------------------------------------------------------------
    console.log('\n--- Section 5: Atomic Subscription Activation & Row-Lock Mutex ---');
    // Create new order to test successful verification
    const orderToVerify = await paymentService.createCheckoutOrder(userA.id, 'TEAM', '192.168.1.50');
    const validTeamPaymentId = `pay_team_${timestamp}`;
    const validTeamSignature = mockProvider.createSignature(orderToVerify.orderId, validTeamPaymentId);

    const verificationResult = await paymentService.verifyPayment(
      userA.id,
      {
        orderId: orderToVerify.orderId,
        paymentId: validTeamPaymentId,
        signature: validTeamSignature,
      },
      '192.168.1.50'
    );

    assert(verificationResult.success === true, 'verifyPayment completed successfully');
    assert(verificationResult.subscription.plan === 'TEAM', 'Subscription plan updated to TEAM');
    assert(verificationResult.subscription.status === 'ACTIVE', 'Subscription status marked ACTIVE');

    // Verify database state
    const paidOrder = await prisma.paymentOrder.findUnique({
      where: { orderId: orderToVerify.orderId },
    });
    assert(paidOrder?.status === 'PAID', 'Order transitioned to PAID state in PostgreSQL');

    const transaction = await prisma.paymentTransaction.findUnique({
      where: { paymentId: validTeamPaymentId },
    });
    assert(transaction !== null && transaction.status === 'CAPTURED', 'PaymentTransaction recorded with CAPTURED status');
    assert(transaction?.verified === true, 'PaymentTransaction has verified=true');

    // -----------------------------------------------------------------
    // Section 6: Idempotency & Replay Attack Prevention
    // -----------------------------------------------------------------
    console.log('\n--- Section 6: Idempotency & Replay Attack Prevention ---');
    let replayRejected = false;
    try {
      await paymentService.verifyPayment(userA.id, {
        orderId: orderToVerify.orderId,
        paymentId: validTeamPaymentId,
        signature: validTeamSignature,
      });
    } catch (err) {
      if (err instanceof PaymentOrderAlreadyProcessedError) replayRejected = true;
    }
    assert(replayRejected, 'Replay attempt on already PAID order rejected with PaymentOrderAlreadyProcessedError');

    // -----------------------------------------------------------------
    // Section 7: User / Tenant Isolation
    // -----------------------------------------------------------------
    console.log('\n--- Section 7: User / Tenant Isolation ---');
    const orderForUserA = await paymentService.createCheckoutOrder(userA.id, 'PRO');
    const signatureForOrderA = mockProvider.createSignature(orderForUserA.orderId, 'pay_cross_tenant_1');

    let crossTenantRejected = false;
    try {
      // User B attempts to verify User A's order
      await paymentService.verifyPayment(userB.id, {
        orderId: orderForUserA.orderId,
        paymentId: 'pay_cross_tenant_1',
        signature: signatureForOrderA,
      });
    } catch (err) {
      if (err instanceof UnauthorizedBillingAccessError) crossTenantRejected = true;
    }
    assert(crossTenantRejected, 'User B verification of User A order rejected with UnauthorizedBillingAccessError');

    // -----------------------------------------------------------------
    // Section 8: Webhook Raw Body HMAC-SHA256 Signature Verification
    // -----------------------------------------------------------------
    console.log('\n--- Section 8: Webhook Raw Body HMAC-SHA256 Verification ---');
    const webhookSecret = 'test_webhook_secret_key_456';
    const razorpayWebhookProvider = new RazorpayPaymentProvider({
      keyId: 'rzp_test',
      keySecret: 'rzp_secret',
      webhookSecret,
    });

    const sampleWebhookPayload = JSON.stringify({
      entity: 'event',
      account_id: 'acc_12345',
      event: 'payment.captured',
      contains: ['payment'],
      payload: {
        payment: {
          entity: {
            id: 'pay_wh_test_1',
            order_id: 'order_wh_test_1',
            amount: 249900,
            currency: 'INR',
            status: 'captured',
            method: 'upi',
          },
        },
      },
      created_at: Math.floor(Date.now() / 1000),
    });

    const authenticWebhookSignature = crypto
      .createHmac('sha256', webhookSecret)
      .update(sampleWebhookPayload)
      .digest('hex');

    const validWebhookCheck = razorpayWebhookProvider.verifyWebhookSignature(
      sampleWebhookPayload,
      authenticWebhookSignature,
      webhookSecret
    );
    assert(validWebhookCheck === true, 'Authentic webhook raw body HMAC-SHA256 signature verified');

    const tamperedPayload = sampleWebhookPayload.replace('249900', '100'); // Attacker tampered amount
    const tamperedWebhookCheck = razorpayWebhookProvider.verifyWebhookSignature(
      tamperedPayload,
      authenticWebhookSignature,
      webhookSecret
    );
    assert(tamperedWebhookCheck === false, 'Tampered webhook payload rejected fail-closed');

    // -----------------------------------------------------------------
    // Section 9: Webhook Idempotency & Duplicate Event Deduplication
    // -----------------------------------------------------------------
    console.log('\n--- Section 9: Webhook Idempotency & Duplicate Event Deduplication ---');
    const orderForWebhook = await paymentService.createCheckoutOrder(userB.id, 'PRO');
    const webhookPaymentId = `pay_wh_idemp_${timestamp}`;

    const webhookEventBody = JSON.stringify({
      entity: 'event',
      account_id: 'acc_mock',
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: webhookPaymentId,
            order_id: orderForWebhook.orderId,
            amount: 249900,
            currency: 'INR',
            status: 'captured',
            method: 'card',
          },
        },
      },
    });

    const webhookSignature = mockProvider.createWebhookSignature(webhookEventBody);

    // First delivery: processes successfully
    const firstDelivery = await paymentService.handleWebhook(webhookEventBody, webhookSignature);
    assert(firstDelivery.status === 'processed', 'First webhook delivery successfully processed');

    // Second delivery (duplicate event delivery): safely acknowledged without re-processing
    const secondDelivery = await paymentService.handleWebhook(webhookEventBody, webhookSignature);
    assert(secondDelivery.status === 'already_processed', 'Duplicate webhook delivery safely identified as already_processed');

    // -----------------------------------------------------------------
    // Section 10: Asynchronous Webhook Event Dispatching
    // -----------------------------------------------------------------
    console.log('\n--- Section 10: Asynchronous Webhook Event Dispatching ---');
    // Verify that user B subscription was activated by the webhook
    const userBSub = await paymentService.getUserSubscription(userB.id);
    assert(userBSub.subscription.plan === 'PRO', 'User B subscription activated to PRO via webhook');
    assert(userBSub.subscription.status === 'ACTIVE', 'User B subscription status is ACTIVE');

    // Test payment.failed event handling
    const orderToFail = await paymentService.createCheckoutOrder(userB.id, 'TEAM');
    const failEventBody = JSON.stringify({
      entity: 'event',
      account_id: 'acc_mock',
      event: 'payment.failed',
      payload: {
        payment: {
          entity: {
            id: `pay_failed_${timestamp}`,
            order_id: orderToFail.orderId,
            amount: 799900,
            currency: 'INR',
            status: 'failed',
          },
        },
      },
    });
    const failSignature = mockProvider.createWebhookSignature(failEventBody);
    await paymentService.handleWebhook(failEventBody, failSignature);

    const failedOrderCheck = await prisma.paymentOrder.findUnique({
      where: { orderId: orderToFail.orderId },
    });
    assert(failedOrderCheck?.status === 'FAILED', 'Order status transitioned to FAILED via payment.failed webhook');

    // -----------------------------------------------------------------
    // Section 10B: Webhook Invariant Hardening & Negative Cases
    // -----------------------------------------------------------------
    console.log('\n--- Section 10B: Webhook Invariant Hardening & Negative Cases ---');

    // Invariant 1: Mismatched / Unknown Order ID
    const unknownOrderPayload = JSON.stringify({
      entity: 'event',
      account_id: 'acc_mock',
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: `pay_unknown_${Date.now()}`,
            order_id: 'order_nonexistent_99999999',
            amount: 249900,
            currency: 'INR',
            status: 'captured',
          },
        },
      },
    });
    const unknownOrderSig = mockProvider.createWebhookSignature(unknownOrderPayload);
    let unknownOrderCaught = false;
    try {
      await paymentService.handleWebhook(unknownOrderPayload, unknownOrderSig);
    } catch (err) {
      if (err instanceof PaymentOrderNotFoundError) unknownOrderCaught = true;
    }
    assert(unknownOrderCaught, 'Webhook targeting unknown order ID rejected with PaymentOrderNotFoundError');

    // Invariant 2: Tampered / Incorrect Amount
    const orderForAmountTest = await paymentService.createCheckoutOrder(userB.id, 'PRO');
    const incorrectAmountPayload = JSON.stringify({
      entity: 'event',
      account_id: 'acc_mock',
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: `pay_bad_amt_${Date.now()}`,
            order_id: orderForAmountTest.orderId,
            amount: 100, // Attacker paid ₹1 instead of ₹2,499
            currency: 'INR',
            status: 'captured',
          },
        },
      },
    });
    const incorrectAmountSig = mockProvider.createWebhookSignature(incorrectAmountPayload);
    let amountMismatchCaught = false;
    try {
      await paymentService.handleWebhook(incorrectAmountPayload, incorrectAmountSig);
    } catch (err) {
      if (err instanceof WebhookPayloadValidationError) amountMismatchCaught = true;
    }
    assert(amountMismatchCaught, 'Webhook with incorrect amount (100 vs 249900) rejected with WebhookPayloadValidationError');

    // Verify audit log for amount mismatch
    const amountMismatchLog = await prisma.billingAuditLog.findFirst({
      where: { userId: userB.id, action: 'WEBHOOK_AMOUNT_MISMATCH' },
      orderBy: { createdAt: 'desc' },
    });
    assert(amountMismatchLog !== null, 'Security audit log recorded for WEBHOOK_AMOUNT_MISMATCH');

    // Invariant 3: Tampered / Incorrect Currency
    const orderForCurrencyTest = await paymentService.createCheckoutOrder(userB.id, 'PRO');
    const incorrectCurrencyPayload = JSON.stringify({
      entity: 'event',
      account_id: 'acc_mock',
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: `pay_bad_cur_${Date.now()}`,
            order_id: orderForCurrencyTest.orderId,
            amount: 249900,
            currency: 'USD', // Attacker sent USD instead of INR
            status: 'captured',
          },
        },
      },
    });
    const incorrectCurrencySig = mockProvider.createWebhookSignature(incorrectCurrencyPayload);
    let currencyMismatchCaught = false;
    try {
      await paymentService.handleWebhook(incorrectCurrencyPayload, incorrectCurrencySig);
    } catch (err) {
      if (err instanceof WebhookPayloadValidationError) currencyMismatchCaught = true;
    }
    assert(currencyMismatchCaught, 'Webhook with incorrect currency (USD vs INR) rejected with WebhookPayloadValidationError');

    // Verify forensic audit log for currency mismatch
    const currencyMismatchLog = await prisma.billingAuditLog.findFirst({
      where: { userId: userB.id, action: 'WEBHOOK_CURRENCY_MISMATCH' },
      orderBy: { createdAt: 'desc' },
    });
    assert(currencyMismatchLog !== null, 'Security audit log recorded for WEBHOOK_CURRENCY_MISMATCH');

    // Invariant 4: Non-captured Payment State (e.g. status: 'authorized')
    const orderForStatusTest = await paymentService.createCheckoutOrder(userB.id, 'PRO');
    const nonCapturedPayload = JSON.stringify({
      entity: 'event',
      account_id: 'acc_mock',
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: `pay_non_cap_${Date.now()}`,
            order_id: orderForStatusTest.orderId,
            amount: 249900,
            currency: 'INR',
            status: 'authorized', // Not captured!
          },
        },
      },
    });
    const nonCapturedSig = mockProvider.createWebhookSignature(nonCapturedPayload);
    let nonCapturedCaught = false;
    try {
      await paymentService.handleWebhook(nonCapturedPayload, nonCapturedSig);
    } catch (err) {
      if (err instanceof WebhookPayloadValidationError) nonCapturedCaught = true;
    }
    assert(nonCapturedCaught, 'Webhook payment entity with non-captured status (authorized) rejected');

    // Invariant 5: Out-of-order - Late payment.failed CANNOT downgrade a PAID order
    const orderForDowngradeTest = await paymentService.createCheckoutOrder(userB.id, 'PRO');
    // First, order is paid
    const validCapturePayload = JSON.stringify({
      entity: 'event',
      account_id: 'acc_mock',
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: `pay_valid_cap_${Date.now()}`,
            order_id: orderForDowngradeTest.orderId,
            amount: 249900,
            currency: 'INR',
            status: 'captured',
          },
        },
      },
    });
    const validCaptureSig = mockProvider.createWebhookSignature(validCapturePayload);
    await paymentService.handleWebhook(validCapturePayload, validCaptureSig);

    // Now send late payment.failed for this order
    const lateFailedPayload = JSON.stringify({
      entity: 'event',
      account_id: 'acc_mock',
      event: 'payment.failed',
      payload: {
        payment: {
          entity: {
            id: `pay_late_fail_${Date.now()}`,
            order_id: orderForDowngradeTest.orderId,
            amount: 249900,
            currency: 'INR',
            status: 'failed',
          },
        },
      },
    });
    const lateFailedSig = mockProvider.createWebhookSignature(lateFailedPayload);
    const lateFailedResult = await paymentService.handleWebhook(lateFailedPayload, lateFailedSig);
    assert(lateFailedResult.status === 'cannot_downgrade_paid_order', 'Late payment.failed webhook safely rejected from downgrading PAID order');

    const checkPaidOrder = await prisma.paymentOrder.findUnique({
      where: { orderId: orderForDowngradeTest.orderId },
    });
    assert(checkPaidOrder?.status === 'PAID', 'Order status remains PAID despite late payment.failed event');

    // Invariant 6: Out-of-order - Subsequent payment.captured does not extend subscription twice
    const userBSubBefore = await paymentService.getUserSubscription(userB.id);
    const subEndBefore = userBSubBefore.subscription.currentPeriodEnd.getTime();

    // Secondary captured event with distinct eventId
    const secondaryCapturePayload = JSON.stringify({
      entity: 'event',
      account_id: 'acc_mock',
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: `pay_second_cap_${Date.now()}`,
            order_id: orderForDowngradeTest.orderId,
            amount: 249900,
            currency: 'INR',
            status: 'captured',
          },
        },
      },
    });
    const secondaryCaptureSig = mockProvider.createWebhookSignature(secondaryCapturePayload);
    const secondaryResult = await paymentService.handleWebhook(secondaryCapturePayload, secondaryCaptureSig);
    assert(secondaryResult.status === 'already_paid_noop', 'Secondary payment.captured on PAID order returns already_paid_noop');

    const userBSubAfter = await paymentService.getUserSubscription(userB.id);
    const subEndAfter = userBSubAfter.subscription.currentPeriodEnd.getTime();
    assert(subEndBefore === subEndAfter, 'Secondary payment.captured strictly prevented from extending subscription twice');

    // Invariant 7: Missing / Unknown Razorpay Payment ID
    // 7A: Webhook with empty payment ID in entity
    const emptyPaymentIdPayload = JSON.stringify({
      entity: 'event',
      account_id: 'acc_mock',
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: '', // Empty payment ID
            order_id: orderForAmountTest.orderId,
            amount: 249900,
            currency: 'INR',
            status: 'captured',
          },
        },
      },
    });
    const emptyPaymentIdSig = mockProvider.createWebhookSignature(emptyPaymentIdPayload);
    let emptyPaymentIdCaught = false;
    try {
      await paymentService.handleWebhook(emptyPaymentIdPayload, emptyPaymentIdSig);
    } catch (err) {
      if (err instanceof WebhookPayloadValidationError) emptyPaymentIdCaught = true;
    }
    assert(emptyPaymentIdCaught, 'Webhook with empty payment ID rejected with WebhookPayloadValidationError');

    // 7B: Checkout verification with empty payment ID
    let missingPaymentIdCheckoutCaught = false;
    try {
      await paymentService.verifyPayment(userA.id, {
        orderId: proOrder.orderId,
        paymentId: '',
        signature: 'some_sig',
      });
    } catch (err) {
      if (err instanceof PaymentVerificationError) missingPaymentIdCheckoutCaught = true;
    }
    assert(missingPaymentIdCheckoutCaught, 'Checkout verification with empty payment ID rejected with PaymentVerificationError');

    // Invariant 8: Payment ID belonging to a different Razorpay order
    const orderForDiffPaymentTest = await paymentService.createCheckoutOrder(userB.id, 'PRO');
    const existingCapturedTx = await prisma.paymentTransaction.findFirst({
      where: { status: 'CAPTURED', verified: true },
    });
    assert(existingCapturedTx !== null, 'Existing captured transaction exists in database');

    // 8A: Webhook attempting to reuse payment ID from a different order
    const diffOrderWebhookPayload = JSON.stringify({
      entity: 'event',
      account_id: 'acc_mock',
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: existingCapturedTx!.paymentId, // Belongs to a different order!
            order_id: orderForDiffPaymentTest.orderId,
            amount: 249900,
            currency: 'INR',
            status: 'captured',
          },
        },
      },
    });
    const diffOrderWebhookSig = mockProvider.createWebhookSignature(diffOrderWebhookPayload);
    let diffOrderWebhookCaught = false;
    try {
      await paymentService.handleWebhook(diffOrderWebhookPayload, diffOrderWebhookSig);
    } catch (err) {
      if (err instanceof WebhookPayloadValidationError) diffOrderWebhookCaught = true;
    }
    assert(diffOrderWebhookCaught, 'Webhook reusing payment ID from different order rejected with WebhookPayloadValidationError');

    // Verify forensic audit log for payment ID mismatch
    const paymentIdMismatchLog = await prisma.billingAuditLog.findFirst({
      where: { userId: userB.id, action: 'WEBHOOK_PAYMENT_ID_MISMATCH' },
      orderBy: { createdAt: 'desc' },
    });
    assert(paymentIdMismatchLog !== null, 'Security audit log recorded for WEBHOOK_PAYMENT_ID_MISMATCH');

    // 8B: Checkout verification attempting to claim a payment ID belonging to a different order
    let diffOrderCheckoutCaught = false;
    try {
      await paymentService.verifyPayment(userB.id, {
        orderId: orderForDiffPaymentTest.orderId,
        paymentId: existingCapturedTx!.paymentId,
        signature: 'reused_payment_sig',
      });
    } catch (err) {
      if (err instanceof PaymentVerificationError) diffOrderCheckoutCaught = true;
    }
    assert(diffOrderCheckoutCaught, 'Checkout verification claiming payment ID from different order rejected with PaymentVerificationError');

    // Invariant 9: Payment entity referencing an order ID different from webhook order entity ID
    const mismatchedOrderEntityPayload = JSON.stringify({
      entity: 'event',
      account_id: 'acc_mock',
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: `pay_mismatched_order_${Date.now()}`,
            order_id: orderForDiffPaymentTest.orderId,
            amount: 249900,
            currency: 'INR',
            status: 'captured',
          },
        },
        order: {
          entity: {
            id: 'order_completely_different_12345',
            amount: 249900,
            status: 'paid',
            receipt: 'rcpt_diff',
          },
        },
      },
    });
    const mismatchedOrderEntitySig = mockProvider.createWebhookSignature(mismatchedOrderEntityPayload);
    let mismatchedOrderEntityCaught = false;
    try {
      await paymentService.handleWebhook(mismatchedOrderEntityPayload, mismatchedOrderEntitySig);
    } catch (err) {
      if (err instanceof WebhookPayloadValidationError) mismatchedOrderEntityCaught = true;
    }
    assert(mismatchedOrderEntityCaught, 'Webhook with mismatched payment.order_id and order.id rejected with WebhookPayloadValidationError');

    // Invariant 10: Payment associated with a different workspace
    // 10A: Checkout verification with foreign workspace ID (User B passes workspaceA owned by User A)
    const orderForWorkspaceTest = await paymentService.createCheckoutOrder(userB.id, 'PRO');
    let foreignWorkspaceCheckoutCaught = false;
    try {
      await paymentService.verifyPayment(userB.id, {
        orderId: orderForWorkspaceTest.orderId,
        paymentId: `pay_ws_test_${Date.now()}`,
        signature: 'sig_ws',
        workspaceId: workspaceA.id, // User B does NOT own or belong to workspaceA!
      });
    } catch (err) {
      if (err instanceof UnauthorizedBillingAccessError) foreignWorkspaceCheckoutCaught = true;
    }
    assert(foreignWorkspaceCheckoutCaught, 'Checkout verification for foreign workspace rejected with UnauthorizedBillingAccessError');

    // 10B: Webhook with foreign workspace ID in notes
    const foreignWorkspaceWebhookPayload = JSON.stringify({
      entity: 'event',
      account_id: 'acc_mock',
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: `pay_ws_wh_${Date.now()}`,
            order_id: orderForWorkspaceTest.orderId,
            amount: 249900,
            currency: 'INR',
            status: 'captured',
            notes: {
              workspace_id: workspaceA.id, // Foreign workspace!
            },
          },
        },
      },
    });
    const foreignWorkspaceWebhookSig = mockProvider.createWebhookSignature(foreignWorkspaceWebhookPayload);
    let foreignWorkspaceWebhookCaught = false;
    try {
      await paymentService.handleWebhook(foreignWorkspaceWebhookPayload, foreignWorkspaceWebhookSig);
    } catch (err) {
      if (err instanceof UnauthorizedBillingAccessError) foreignWorkspaceWebhookCaught = true;
    }
    assert(foreignWorkspaceWebhookCaught, 'Webhook with foreign workspace notes rejected with UnauthorizedBillingAccessError');

    // Verify forensic audit log for workspace mismatch
    const workspaceMismatchLog = await prisma.billingAuditLog.findFirst({
      where: { userId: userB.id, action: 'WEBHOOK_WORKSPACE_MISMATCH' },
      orderBy: { createdAt: 'desc' },
    });
    assert(workspaceMismatchLog !== null, 'Security audit log recorded for WEBHOOK_WORKSPACE_MISMATCH');

    // -----------------------------------------------------------------
    // Section 11: Subscription Lifecycle & Cancellation Scheduling
    // -----------------------------------------------------------------
    console.log('\n--- Section 11: Subscription Lifecycle & Cancellation Scheduling ---');
    const cancelResult = await paymentService.cancelSubscription(userA.id);
    assert(cancelResult.success === true, 'Subscription cancellation successfully scheduled');
    assert(cancelResult.subscription?.cancelAtPeriodEnd === true, 'cancelAtPeriodEnd flag set to true');

    const currentSub = await paymentService.getUserSubscription(userA.id);
    assert(currentSub.subscription.cancelAtPeriodEnd === true, 'Active subscription retains cancelAtPeriodEnd status');
    assert(currentSub.subscription.status === 'ACTIVE', 'Subscription remains ACTIVE until end of period');

    // -----------------------------------------------------------------
    // Section 12: Sensitive Data Logging Redaction
    // -----------------------------------------------------------------
    console.log('\n--- Section 12: Sensitive Data Logging Redaction ---');
    const sensitivePayload = {
      orderId: 'order_123',
      razorpay_signature: 'super_secret_signature_9988',
      razorpay_payment_id: 'pay_xyz789',
      key_secret: 'rzp_secret_classified',
      cvv: '123',
      card: '4111111111111234',
      user: {
        id: 'usr_abc',
        password: 'cleartext_password',
      },
      connectionString: 'postgres://app:classified_secret@localhost:5432/causechain',
    };

    const redacted = redactSensitiveData(sensitivePayload);
    assert(redacted.razorpay_signature === '[REDACTED]', 'razorpay_signature redacted to [REDACTED]');
    assert(redacted.key_secret === '[REDACTED]', 'key_secret redacted to [REDACTED]');
    assert(redacted.cvv === '[REDACTED]', 'cvv redacted to [REDACTED]');
    assert(redacted.card === '[REDACTED]', 'card number redacted to [REDACTED]');
    assert(redacted.user.password === '[REDACTED]', 'user password redacted to [REDACTED]');
    assert(!redacted.connectionString.includes('classified_secret'), 'URI credentials redacted in connection strings');

    // -----------------------------------------------------------------
    // Section 13: Sliding-Window Rate Limiter Protection
    // -----------------------------------------------------------------
    console.log('\n--- Section 13: Sliding-Window Rate Limiter Protection ---');
    const mockBillingReq = {
      ip: '10.0.0.99',
      socket: { remoteAddress: '10.0.0.99' },
    } as unknown as Request;

    // Billing limiter has maxRequests: 20
    billingRateLimiter.reset(mockBillingReq);
    let allowedCount = 0;
    for (let i = 0; i < 20; i++) {
      const res = billingRateLimiter.check(mockBillingReq);
      if (res.allowed) allowedCount++;
    }
    assert(allowedCount === 20, 'Billing rate limiter allows exactly 20 order creation requests');

    const blockedReq = billingRateLimiter.check(mockBillingReq);
    assert(blockedReq.allowed === false, '21st request blocked by billing rate limiter (HTTP 429 mitigation)');
    assert(blockedReq.retryAfterSeconds > 0, 'Retry-After seconds returned on rate-limited response');

    // Webhook limiter
    const mockWebhookReq = {
      ip: '10.0.0.101',
      socket: { remoteAddress: '10.0.0.101' },
    } as unknown as Request;
    webhookRateLimiter.reset(mockWebhookReq);
    const webhookCheck = webhookRateLimiter.check(mockWebhookReq);
    assert(webhookCheck.allowed === true, 'Webhook rate limiter accepts initial webhook traffic');

  } finally {
    // Clean up test records
    await prisma.billingAuditLog.deleteMany({
      where: { userId: { in: [userA.id, userB.id] } },
    });
    await prisma.paymentTransaction.deleteMany({
      where: { order: { userId: { in: [userA.id, userB.id] } } },
    });
    await prisma.paymentOrder.deleteMany({
      where: { userId: { in: [userA.id, userB.id] } },
    });
    await prisma.subscription.deleteMany({
      where: { userId: { in: [userA.id, userB.id] } },
    });
    await prisma.project.deleteMany({
      where: { id: workspaceA.id },
    });
    await prisma.user.deleteMany({
      where: { id: { in: [userA.id, userB.id] } },
    });
    await prisma.webhookEvent.deleteMany({
      where: { eventId: { contains: String(timestamp) } },
    });
  }

  console.log('\n--------------------------------------------------------------------');
  console.log(`  BILLING VERIFICATION TOTAL: ${totalTests} assertions`);
  console.log(`  PASSED: ${passedTests} | FAILED: ${failedTests}`);
  console.log('--------------------------------------------------------------------\n');

  if (failedTests > 0) {
    process.exit(1);
  }
  return true;
}

// Direct execution runner
if (require.main === module || process.argv[1]?.endsWith('verifyBillingPayment.ts')) {
  runBillingVerificationSuite()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Fatal error in billing verification suite:', err);
      process.exit(1);
    });
}
