import { prisma } from "../../lib/prisma";
import Stripe from "stripe";

/**
 * Service for managing Stripe webhook events in the database
 * Provides idempotency by tracking processed events
 */
class StripeEventService {
  /**
   * Save a Stripe event to the database
   * Returns true if event was saved (new), false if it already exists (duplicate)
   * @throws Error if database operation fails
   */
  async saveEvent(event: Stripe.Event): Promise<boolean> {
    try {
      await prisma.stripeEvent.create({
        data: {
          id: event.id,
          type: event.type,
          createdAt: new Date(event.created * 1000), // Convert Unix timestamp to Date
        },
      });
      return true; // Event was saved (new event)
    } catch (error: any) {
      // Check if error is due to duplicate key (event already exists)
      if (error.code === "P2002") {
        // Prisma unique constraint violation
        console.log(`[StripeEvent] Event ${event.id} already exists in database (duplicate)`);
        return false; // Event already exists
      }
      // Re-throw other errors
      throw error;
    }
  }

  /**
   * Mark an event as processed
   */
  async markAsProcessed(eventId: string): Promise<void> {
    await prisma.stripeEvent.update({
      where: { id: eventId },
      data: { processedAt: new Date() },
    });
  }

  /**
   * Check if an event has been processed
   */
  async isProcessed(eventId: string): Promise<boolean> {
    const event = await prisma.stripeEvent.findUnique({
      where: { id: eventId },
      select: { processedAt: true },
    });
    return event?.processedAt !== null;
  }

  /**
   * Get event by ID
   */
  async getEvent(eventId: string) {
    return prisma.stripeEvent.findUnique({
      where: { id: eventId },
    });
  }
}

export default new StripeEventService();

