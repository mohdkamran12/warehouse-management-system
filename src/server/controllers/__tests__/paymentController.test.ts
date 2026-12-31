import request from 'supertest';
import express, { Express } from 'express';
import paymentController from '../paymentController';
import antiFraudService from '../../services/antiFraudService';
import orderService from '../../services/orderService';

// Mock services
jest.mock('../../services/antiFraudService');
jest.mock('../../services/orderService');

describe('PaymentController - createCheckout', () => {
  let app: Express;

  beforeAll(() => {
    app = express();
    app.use(express.json());
    app.post('/api/payments/create-checkout', 
      paymentController.createCheckout.bind(paymentController)
    );
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should successfully create checkout session', async () => {
    // Mock fraud check to pass
    (antiFraudService.checkVelocityLimits as jest.Mock).mockResolvedValue({
      allowed: true,
    });

    // Mock order creation
    (orderService.createOrderAndCheckoutSession as jest.Mock).mockResolvedValue({
      orderId: 123,
      checkoutUrl: 'https://checkout.stripe.com/test',
    });

    // Mock log attempt
    (antiFraudService.logAttempt as jest.Mock).mockResolvedValue(undefined);

    const response = await request(app)
      .post('/api/payments/create-checkout')
      .send({
        userId: 1,
        items: [{ productId: 1, quantity: 2 }],
      })
      .expect(200);

    expect(response.body).toEqual({
      orderId: 123,
      url: 'https://checkout.stripe.com/test',
    });

    expect(antiFraudService.checkVelocityLimits).toHaveBeenCalledWith({
      userId: 1,
      ipAddress: expect.any(String),
    });

    expect(antiFraudService.logAttempt).toHaveBeenCalledWith(
      1,
      expect.any(String)
    );
  });

  it('should block checkout when fraud check fails', async () => {
    // Mock fraud check to fail
    (antiFraudService.checkVelocityLimits as jest.Mock).mockResolvedValue({
      allowed: false,
      reason: 'Too many checkout attempts. Please try again in an hour.',
      retryAfter: 3600,
    });

    const response = await request(app)
      .post('/api/payments/create-checkout')
      .send({
        userId: 1,
        items: [{ productId: 1, quantity: 2 }],
      })
      .expect(429);

    expect(response.body).toEqual({
      error: 'Too many checkout attempts. Please try again in an hour.',
      retryAfter: 3600,
    });

    // Should not create order
    expect(orderService.createOrderAndCheckoutSession).not.toHaveBeenCalled();
  });

  it('should validate missing userId', async () => {
    const response = await request(app)
      .post('/api/payments/create-checkout')
      .send({
        items: [{ productId: 1, quantity: 2 }],
      })
      .expect(400);

    expect(response.body.error).toContain('userId and items array are required');
  });

  it('should validate empty items array', async () => {
    const response = await request(app)
      .post('/api/payments/create-checkout')
      .send({
        userId: 1,
        items: [],
      })
      .expect(400);

    expect(response.body.error).toContain('userId and items array are required');
  });

  it('should validate item structure', async () => {
    const response = await request(app)
      .post('/api/payments/create-checkout')
      .send({
        userId: 1,
        items: [{ productId: 1 }], // Missing quantity
      })
      .expect(400);

    expect(response.body.error).toContain('Each item must have productId and quantity');
  });

  it('should extract IP from x-forwarded-for header', async () => {
    (antiFraudService.checkVelocityLimits as jest.Mock).mockResolvedValue({
      allowed: true,
    });

    (orderService.createOrderAndCheckoutSession as jest.Mock).mockResolvedValue({
      orderId: 123,
      checkoutUrl: 'https://checkout.stripe.com/test',
    });

    (antiFraudService.logAttempt as jest.Mock).mockResolvedValue(undefined);

    await request(app)
      .post('/api/payments/create-checkout')
      .set('x-forwarded-for', '203.0.113.1, 198.51.100.1')
      .send({
        userId: 1,
        items: [{ productId: 1, quantity: 1 }],
      })
      .expect(200);

    expect(antiFraudService.checkVelocityLimits).toHaveBeenCalledWith({
      userId: 1,
      ipAddress: '203.0.113.1', // First IP from the list
    });
  });
});

