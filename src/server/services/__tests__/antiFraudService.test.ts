import antiFraudService from '../antiFraudService';
import { prisma } from '../../../lib/prisma';

describe('AntiFraudService', () => {
  const mockUserId = 1;
  const mockIpAddress = '192.168.1.1';

  beforeEach(async () => {
    // Clean slate for each test
    await prisma.checkoutAttempt.deleteMany({});
  });

  describe('checkVelocityLimits', () => {
    it('should allow first checkout attempt', async () => {
      const result = await antiFraudService.checkVelocityLimits({
        userId: mockUserId,
        ipAddress: mockIpAddress,
      });

      expect(result.allowed).toBe(true);
      expect(result.reason).toBeUndefined();
    });

    it('should block user after 5 attempts in an hour', async () => {
      // Create 5 attempts
      for (let i = 0; i < 5; i++) {
        await prisma.checkoutAttempt.create({
          data: {
            userId: mockUserId,
            ipAddress: mockIpAddress,
            createdAt: new Date(),
          },
        });
      }

      const result = await antiFraudService.checkVelocityLimits({
        userId: mockUserId,
        ipAddress: mockIpAddress,
      });

      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('Too many checkout attempts');
      expect(result.retryAfter).toBe(3600);
    });

    it('should block IP after 10 attempts in an hour', async () => {
      // Create 10 attempts from different users but same IP
      for (let i = 0; i < 10; i++) {
        await prisma.checkoutAttempt.create({
          data: {
            userId: i + 1,
            ipAddress: mockIpAddress,
            createdAt: new Date(),
          },
        });
      }

      const result = await antiFraudService.checkVelocityLimits({
        userId: 999, // Different user
        ipAddress: mockIpAddress,
      });

      expect(result.allowed).toBe(false);
      expect(result.reason).toContain('Too many checkout attempts from this location');
      expect(result.retryAfter).toBe(3600);
    });

    it('should allow attempts older than 1 hour', async () => {
      // Create attempt older than 1 hour
      const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000);
      await prisma.checkoutAttempt.create({
        data: {
          userId: mockUserId,
          ipAddress: mockIpAddress,
          createdAt: twoHoursAgo,
        },
      });

      const result = await antiFraudService.checkVelocityLimits({
        userId: mockUserId,
        ipAddress: mockIpAddress,
      });

      expect(result.allowed).toBe(true);
    });

    it('should allow different user from different IP', async () => {
      // Max out attempts for user 1 from IP 1
      for (let i = 0; i < 5; i++) {
        await prisma.checkoutAttempt.create({
          data: {
            userId: 1,
            ipAddress: '192.168.1.1',
            createdAt: new Date(),
          },
        });
      }

      // Different user, different IP should be allowed
      const result = await antiFraudService.checkVelocityLimits({
        userId: 2,
        ipAddress: '192.168.1.2',
      });

      expect(result.allowed).toBe(true);
    });
  });

  describe('logAttempt', () => {
    it('should log checkout attempt', async () => {
      await antiFraudService.logAttempt(mockUserId, mockIpAddress);

      const attempts = await prisma.checkoutAttempt.findMany({
        where: { userId: mockUserId },
      });

      expect(attempts).toHaveLength(1);
      expect(attempts[0].ipAddress).toBe(mockIpAddress);
    });
  });
});

