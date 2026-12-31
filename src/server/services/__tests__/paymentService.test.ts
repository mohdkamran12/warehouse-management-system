import paymentService from '../paymentService';
import { prisma } from '../../../lib/prisma';
import Stripe from 'stripe';

describe('PaymentService - handleWebhookEvent', () => {
  let testOrder: any;
  let testUser: any;
  let testProduct: any;

  beforeEach(async () => {
    // Create test user
    testUser = await prisma.user.create({
      data: {
        email: `test-${Date.now()}@example.com`,
        password: 'hashedpassword',
        name: 'Test User',
      },
    });

    // Create test product
    testProduct = await prisma.product.create({
      data: {
        title: 'Test Product',
        description: 'Test Description',
        image: '/test.jpg',
        category: 'Electronics',
        price: 99.99,
        currency: 'USD',
      },
    });

    // Create test order
    testOrder = await prisma.order.create({
      data: {
        userId: testUser.id,
        status: 'PENDING',
        totalAmountCents: 9999,
        currency: 'USD',
        stripePaymentIntentId: 'pi_test123',
        orderItems: {
          create: {
            productId: testProduct.id,
            quantity: 1,
            unitPriceCents: 9999,
            currency: 'USD',
          },
        },
      },
    });
  });

  describe('payment_intent.succeeded', () => {
    it('should update order to PAID and create payment record', async () => {
      const mockEvent: Stripe.Event = {
        id: 'evt_test123',
        object: 'event',
        type: 'payment_intent.succeeded',
        data: {
          object: {
            id: 'pi_test123',
            object: 'payment_intent',
            amount: 9999,
            currency: 'usd',
            latest_charge: 'ch_test123',
            metadata: {
              orderId: String(testOrder.id),
              userId: String(testOrder.userId),
            },
          } as Stripe.PaymentIntent,
        },
      } as Stripe.Event;

      const result = await paymentService.handleWebhookEvent(mockEvent);

      expect(result.handled).toBe(true);

      // Check order updated
      const updatedOrder = await prisma.order.findUnique({
        where: { id: testOrder.id },
      });
      expect(updatedOrder?.status).toBe('PAID');
      expect(updatedOrder?.paidAt).toBeDefined();

      // Check payment created
      const payment = await prisma.payment.findUnique({
        where: { stripePaymentIntentId: 'pi_test123' },
      });
      expect(payment).toBeDefined();
      expect(payment?.status).toBe('SUCCEEDED');
      expect(payment?.amountCents).toBe(9999);
    });

    it('should handle duplicate payment_intent.succeeded (idempotency)', async () => {
      // Create existing payment
      await prisma.payment.create({
        data: {
          orderId: testOrder.id,
          stripePaymentIntentId: 'pi_test123',
          amountCents: 9999,
          currency: 'usd',
          status: 'SUCCEEDED',
        },
      });

      const mockEvent: Stripe.Event = {
        id: 'evt_test456',
        object: 'event',
        type: 'payment_intent.succeeded',
        data: {
          object: {
            id: 'pi_test123',
            object: 'payment_intent',
            amount: 9999,
            currency: 'usd',
            latest_charge: 'ch_test123',
            metadata: { orderId: String(testOrder.id) },
          } as Stripe.PaymentIntent,
        },
      } as Stripe.Event;

      const result = await paymentService.handleWebhookEvent(mockEvent);

      expect(result.handled).toBe(true);

      // Should not create duplicate payment
      const payments = await prisma.payment.findMany({
        where: { stripePaymentIntentId: 'pi_test123' },
      });
      expect(payments).toHaveLength(1);
    });
  });

  describe('payment_intent.payment_failed', () => {
    it('should update order to FAILED', async () => {
      const mockEvent: Stripe.Event = {
        id: 'evt_failed123',
        object: 'event',
        type: 'payment_intent.payment_failed',
        data: {
          object: {
            id: 'pi_test123',
            object: 'payment_intent',
            metadata: { orderId: String(testOrder.id) },
            last_payment_error: { message: 'Card declined' },
          } as Stripe.PaymentIntent,
        },
      } as Stripe.Event;

      const result = await paymentService.handleWebhookEvent(mockEvent);

      expect(result.handled).toBe(true);

      const updatedOrder = await prisma.order.findUnique({
        where: { id: testOrder.id },
      });
      expect(updatedOrder?.status).toBe('FAILED');
    });
  });

  describe('charge.refunded', () => {
    beforeEach(async () => {
      // Set order to PAID first
      await prisma.order.update({
        where: { id: testOrder.id },
        data: { status: 'PAID', paidAt: new Date() },
      });
    });

    it('should update order to REFUNDED', async () => {
      const mockEvent: Stripe.Event = {
        id: 'evt_refund123',
        object: 'event',
        type: 'charge.refunded',
        data: {
          object: {
            id: 'ch_test123',
            object: 'charge',
            payment_intent: 'pi_test123',
            amount_refunded: 9999,
          } as Stripe.Charge,
        },
      } as Stripe.Event;

      const result = await paymentService.handleWebhookEvent(mockEvent);

      expect(result.handled).toBe(true);

      const updatedOrder = await prisma.order.findUnique({
        where: { id: testOrder.id },
      });
      expect(updatedOrder?.status).toBe('REFUNDED');
      expect(updatedOrder?.refundedAt).toBeDefined();
    });

    it('should not refund order that is not PAID', async () => {
      // Set order to PENDING
      await prisma.order.update({
        where: { id: testOrder.id },
        data: { status: 'PENDING', paidAt: null },
      });

      const mockEvent: Stripe.Event = {
        id: 'evt_refund456',
        object: 'event',
        type: 'charge.refunded',
        data: {
          object: {
            id: 'ch_test123',
            object: 'charge',
            payment_intent: 'pi_test123',
            amount_refunded: 9999,
          } as Stripe.Charge,
        },
      } as Stripe.Event;

      const result = await paymentService.handleWebhookEvent(mockEvent);

      expect(result.handled).toBe(false);

      const order = await prisma.order.findUnique({
        where: { id: testOrder.id },
      });
      expect(order?.status).toBe('PENDING'); // Status unchanged
    });
  });
});

