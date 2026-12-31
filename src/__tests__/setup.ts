import { prisma } from '../lib/prisma';

// Mock Stripe
jest.mock('stripe', () => {
  return jest.fn().mockImplementation(() => ({
    webhooks: {
      constructEvent: jest.fn(),
    },
    checkout: {
      sessions: {
        create: jest.fn(),
        retrieve: jest.fn(),
      },
    },
    customers: {
      create: jest.fn(),
    },
    refunds: {
      create: jest.fn(),
    },
  }));
});

// Clean up database after each test
afterEach(async () => {
  await prisma.checkoutAttempt.deleteMany({});
  await prisma.orderItem.deleteMany({});
  await prisma.payment.deleteMany({});
  await prisma.order.deleteMany({});
});

afterAll(async () => {
  await prisma.$disconnect();
});

