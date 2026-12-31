import { prisma } from "../../lib/prisma";

interface VelocityCheckResult {
  allowed: boolean;
  reason?: string;
  retryAfter?: number; // seconds
}

export class AntiFraudService {
  private readonly USER_MAX_ATTEMPTS_PER_HOUR = 5;
  private readonly IP_MAX_ATTEMPTS_PER_HOUR = 10;

  /**
   * Check if checkout attempt should be allowed
   */
  async checkVelocityLimits(params: {
    userId: number;
    ipAddress: string;
  }): Promise<VelocityCheckResult> {
    const { userId, ipAddress } = params;
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000);

    // Check user attempts in last hour
    const userAttempts = await prisma.checkoutAttempt.count({
      where: {
        userId,
        createdAt: { gte: oneHourAgo },
      },
    });

    if (userAttempts >= this.USER_MAX_ATTEMPTS_PER_HOUR) {
      return {
        allowed: false,
        reason: "Too many checkout attempts. Please try again in an hour.",
        retryAfter: 3600,
      };
    }

    // Check IP attempts in last hour
    const ipAttempts = await prisma.checkoutAttempt.count({
      where: {
        ipAddress,
        createdAt: { gte: oneHourAgo },
      },
    });

    if (ipAttempts >= this.IP_MAX_ATTEMPTS_PER_HOUR) {
      return {
        allowed: false,
        reason:
          "Too many checkout attempts from this location. Please try again in an hour.",
        retryAfter: 3600,
      };
    }

    return { allowed: true };
  }

  /**
   * Log checkout attempt
   */
  async logAttempt(userId: number, ipAddress: string): Promise<void> {
    await prisma.checkoutAttempt.create({
      data: { userId, ipAddress },
    });
  }
}

export default new AntiFraudService();

