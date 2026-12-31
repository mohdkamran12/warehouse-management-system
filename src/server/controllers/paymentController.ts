import { Request, Response } from "express";
import paymentService from "../services/paymentService";
import stripeEventService from "../services/stripeEventService";
import orderService from "../services/orderService";
import antiFraudService from "../services/antiFraudService";
import Stripe from "stripe";

class PaymentController {
  /**
   * POST /api/payments/create-checkout
   * Create Order and Stripe Checkout Session
   * Body: { userId: number, items: [{ productId: number, quantity: number }] }
   */
  async createCheckout(req: Request, res: Response) {
    try {
      const { userId, items } = req.body;
      const idempotencyKey =
        (req.headers["idempotency-key"] as string) || req.body.idempotencyKey;

      // Validate input
      if (!userId || !items || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({
          error: "userId and items array are required",
        });
      }

      // Validate items structure
      for (const item of items) {
        if (!item.productId || !item.quantity || item.quantity < 1) {
          return res.status(400).json({
            error: "Each item must have productId and quantity >= 1",
          });
        }
      }

      // Get IP address (handle proxies/load balancers)
      const ipAddress =
        (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() ||
        (req.headers["x-real-ip"] as string) ||
        req.socket.remoteAddress ||
        "unknown";

      // ANTI-FRAUD: Check velocity limits
      const fraudCheck = await antiFraudService.checkVelocityLimits({
        userId,
        ipAddress,
      });

      if (!fraudCheck.allowed) {
        return res.status(429).json({
          error: fraudCheck.reason,
          retryAfter: fraudCheck.retryAfter,
        });
      }

      const result = await orderService.createOrderAndCheckoutSession({
        userId,
        items,
        idempotencyKey,
      });

      // Log successful attempt
      await antiFraudService.logAttempt(userId, ipAddress);

      console.log("Order and checkout session created:", result.orderId);

      res.json({
        orderId: result.orderId,
        url: result.checkoutUrl,
      });
    } catch (error: any) {
      console.error("Error creating checkout session:", error);
      res.status(500).json({
        error: error.message || "Failed to create checkout session",
      });
    }
  }

  /**
   * GET /api/payments/verify-session
   * Verify a Stripe Checkout Session
   */
  async verifySession(req: Request, res: Response) {
    try {
      const sessionId = req.query.session_id as string;

      if (!sessionId) {
        return res.status(400).json({
          error: "Session ID is required",
        });
      }

      const result = await paymentService.verifySession(sessionId);

      if (result.success) {
        res.json({
          success: true,
          sessionId: result.sessionId,
          paymentStatus: result.paymentStatus,
        });
      } else {
        res.status(400).json({
          error: "Payment not completed",
          paymentStatus: result.paymentStatus,
        });
      }
    } catch (error: any) {
      console.error("Error verifying session:", error);
      res.status(500).json({
        error: error.message || "Failed to verify session",
      });
    }
  }

  /**
   * POST /api/payments/cancel-order
   * Cancel an order (mark as CANCELED)
   */
  async cancelOrder(req: Request, res: Response) {
    try {
      const { orderId } = req.body;

      if (!orderId) {
        return res.status(400).json({
          error: "Order ID is required",
        });
      }

      await orderService.cancelOrder(parseInt(orderId));

      res.json({
        success: true,
        message: "Order cancelled successfully",
      });
    } catch (error: any) {
      console.error("Error cancelling order:", error);
      res.status(500).json({
        error: error.message || "Failed to cancel order",
      });
    }
  }

  /**
   * POST /api/payments/refund-order
   * Refund a paid order
   * Body: { orderId: number }
   */
  async refundOrder(req: Request, res: Response) {
    try {
      const { orderId } = req.body;

      if (!orderId) {
        return res.status(400).json({
          error: "Order ID is required",
        });
      }

      const result = await orderService.refundOrder(parseInt(orderId));

      res.json({
        success: true,
        message: "Refund initiated successfully",
        refundId: result.refundId,
        status: result.status,
      });
    } catch (error: any) {
      console.error("Error refunding order:", error);
      res.status(500).json({
        error: error.message || "Failed to refund order",
      });
    }
  }

  /**
   * POST /api/payments/webhook
   * Handle Stripe webhook events
   * Based on official Stripe documentation: https://docs.stripe.com/webhooks
   *
   * Best practices followed:
   * - Quickly return 2xx response before complex logic
   * - Verify webhook signatures
   * - Handle duplicate events (idempotency)
   * - Process events asynchronously
   */
  async handleWebhook(req: Request, res: Response) {
    const requestId = `${Date.now()}-${Math.random()
      .toString(36)
      .substr(2, 9)}`;
    const sig = req.headers["stripe-signature"];

    if (!sig) {
      console.error(
        `[Webhook] Request ${requestId} - Missing stripe-signature header`
      );
      return res.status(400).json({ error: "Missing stripe-signature header" });
    }

    const endpointSecret = process.env.STRIPE_WEBHOOK_SECRET;

    if (!endpointSecret) {
      console.error("[Webhook] STRIPE_WEBHOOK_SECRET is not configured");
      return res.status(500).json({ error: "Webhook secret not configured" });
    }

    // Verify webhook secret format (should start with whsec_)
    if (!endpointSecret.startsWith("whsec_")) {
      console.error(
        "[Webhook] Invalid webhook secret format (should start with whsec_)"
      );
      return res.status(500).json({ error: "Invalid webhook secret format" });
    }

    // Get raw body (Buffer) - this is available because webhook route uses express.raw()
    const rawBody = req.body;
    const sigString = Array.isArray(sig) ? sig[0] : sig;

    let payload: Buffer | string;
    if (Buffer.isBuffer(rawBody)) {
      payload = rawBody;
    } else if (typeof rawBody === "string") {
      payload = Buffer.from(rawBody, "utf8");
    } else {
      console.error("[Webhook] Invalid request body format");
      return res.status(400).json({ error: "Invalid request body format" });
    }

    let event: Stripe.Event;

    try {
      const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || "", {
        apiVersion: "2025-11-17.clover",
      });

      event = stripe.webhooks.constructEvent(
        rawBody,
        sigString,
        endpointSecret
      );
    } catch (err: any) {
      console.error(
        `[Webhook] Request ${requestId} - ⚠️  Webhook signature verification failed: ${err.message}`
      );
      return res.status(400).json({
        error: `Webhook signature verification failed: ${err.message}`,
      });
    }

    try {
      await this.processWebhookEvent(event, requestId);
      console.log(
        `[Webhook] Request ${requestId} - Processed event ${event.id}, sending 200 response`
      );
      return res.status(200).json({ received: true });
    } catch (error) {
      console.error(
        `[Webhook] Request ${requestId} - Error processing event ${event.id}:`,
        error
      );
      // Non-2xx so Stripe will retry
      return res.status(500).json({ error: "Webhook processing failed" });
    }
  }

  /**
   * Process webhook event asynchronously
   * Includes idempotency check using database to prevent duplicate processing
   * Based on Stripe best practices: https://docs.stripe.com/webhooks#best-practices
   */
  private async processWebhookEvent(
    event: Stripe.Event,
    requestId: string
  ): Promise<void> {
    console.log(
      `[Webhook] Request ${requestId} - Processing event: ${event.id} (${event.type})`
    );

    // Idempotency check - try to save event to database
    // If event already exists, it's a duplicate and we skip processing
    const isNewEvent = await stripeEventService.saveEvent(event);

    if (!isNewEvent) {
      console.log(
        `[Webhook] Request ${requestId} - Event ${event.id} already exists in database, skipping (idempotency)`
      );
      return;
    }

    try {
      const result = await paymentService.handleWebhookEvent(event);

      // Mark event as successfully processed
      await stripeEventService.markAsProcessed(event.id);

      console.log(
        `[Webhook] Request ${requestId} - Event ${event.id} processed successfully:`,
        result
      );
    } catch (error: any) {
      console.error(
        `[Webhook] Request ${requestId} - Error handling event ${event.id}:`,
        error
      );
      // Event remains in database but without processedAt timestamp
      // This allows for manual retry or investigation
      throw error;
    }
  }
}

export default new PaymentController();
