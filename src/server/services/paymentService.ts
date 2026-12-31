import Stripe from "stripe";
import { prisma } from "../../lib/prisma";
import orderService from "./orderService";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || "", {
  apiVersion: "2025-11-17.clover",
});
const db = prisma as any;

export class PaymentService {
  /**
   * Verify a Stripe Checkout Session
   */
  async verifySession(sessionId: string) {
    if (!process.env.STRIPE_SECRET_KEY) {
      throw new Error("STRIPE_SECRET_KEY is not configured");
    }

    const session = await stripe.checkout.sessions.retrieve(sessionId);

    return {
      success: session.payment_status === "paid",
      sessionId: session.id,
      paymentStatus: session.payment_status,
      metadata: session.metadata,
    };
  }

  /**
   * Verify Stripe webhook signature using official Stripe method
   * Uses stripe.webhooks.constructEvent() as per Stripe documentation
   */
  verifyWebhookSignature(
    payload: string | Buffer,
    signature: string
  ): Stripe.Event {
    const endpointSecret = process.env.STRIPE_WEBHOOK_SECRET;

    if (!endpointSecret) {
      throw new Error("STRIPE_WEBHOOK_SECRET is not configured");
    }

    try {
      const event = stripe.webhooks.constructEvent(
        payload,
        signature,
        endpointSecret
      );
      return event;
    } catch (err: any) {
      throw new Error(`Webhook signature verification failed: ${err.message}`);
    }
  }

  /**
   * Handle Stripe webhook events
   * Tracks payment_intent.succeeded, payment_intent.payment_failed, and charge.refunded
   */
  async handleWebhookEvent(event: Stripe.Event) {
    switch (event.type) {
      case "payment_intent.succeeded": {
        const paymentIntent = event.data.object as Stripe.PaymentIntent;

        // Find order by ID from metadata
        const orderId = paymentIntent.metadata?.orderId;

        if (!orderId) {
          console.log("No orderId found in payment intent metadata");
          return { handled: false, eventType: event.type };
        }

        const order = await db.order.findUnique({
          where: { id: parseInt(orderId) },
        });

        if (order) {
          const wasAlreadyPaid = order.status === "PAID";

          // Update order status to PAID (idempotent-ish)
          if (!wasAlreadyPaid) {
            await db.order.update({
              where: { id: order.id },
              data: {
                status: "PAID",
                paidAt: new Date(),
              },
            });

            // Commit reserved inventory for this order:
            // - reservedQuantity -= qty
            // - stockQuantity -= qty
            await orderService.commitReservedForOrder(order.id);
          }

          // Create Payment record (with idempotency check)
          const existingPayment = await db.payment.findUnique({
            where: { stripePaymentIntentId: paymentIntent.id },
          });

          if (!existingPayment) {
            await db.payment.create({
              data: {
                orderId: order.id,
                stripePaymentIntentId: paymentIntent.id,
                stripeChargeId: (paymentIntent.latest_charge as string) || null,
                amountCents: paymentIntent.amount,
                currency: paymentIntent.currency,
                status: "SUCCEEDED",
                rawStripeData: paymentIntent as any,
              },
            });
            console.log(`Payment record created for order ${order.id}`);
          } else {
            console.log(
              `Payment already exists for order ${order.id}, skipping creation`
            );
          }

          console.log(`Order ${order.id} marked as PAID`);
        } else {
          console.log(
            `No order found with payment_intent_id: ${paymentIntent.id}`
          );
        }

        return { handled: true, eventType: event.type };
      }

      case "payment_intent.payment_failed": {
        const paymentIntent = event.data.object as Stripe.PaymentIntent;
        console.log("Payment intent failed:", {
          paymentIntentId: paymentIntent.id,
          lastPaymentError: paymentIntent.last_payment_error,
        });

        // Find order by ID from metadata
        const orderId = paymentIntent.metadata?.orderId;

        if (!orderId) {
          console.log("No orderId found in payment intent metadata");
          return { handled: false, eventType: event.type };
        }

        const order = await db.order.findUnique({
          where: { id: parseInt(orderId) },
        });

        if (order) {
          const isPaid = order.status === "PAID";

          // If it was already paid, do not downgrade/release.
          if (!isPaid) {
            await db.order.update({
              where: { id: order.id },
              data: { status: "FAILED" },
            });

            // Release reserved inventory for this order:
            // reservedQuantity -= qty (back to normal for those items)
            await orderService.releaseReservedForOrder(order.id);
          }

          console.log(`Order ${order.id} marked as FAILED`);
        } else {
          console.log(`No order found with id: ${orderId}`);
        }

        return { handled: true, eventType: event.type };
      }

      case "charge.refunded": {
        console.log("charge.refunde call!!!");
        const charge = event.data.object as Stripe.Charge;
        console.log("Charge refunded:", {
          chargeId: charge.id,
          paymentIntentId: charge.payment_intent,
          amountRefunded: charge.amount_refunded,
        });

        // Find order by stripePaymentIntentId
        const paymentIntentId = charge.payment_intent as string;

        if (!paymentIntentId) {
          console.log("No payment intent ID found in charge");
          return { handled: false, eventType: event.type };
        }

        const order = await db.order.findUnique({
          where: { stripePaymentIntentId: paymentIntentId },
        });

        if (order) {
          // Only allow refund if order was PAID
          if (order.status !== "PAID") {
            console.log(
              `Cannot refund order ${order.id} with status: ${order.status}`
            );
            return { handled: false, eventType: event.type };
          }

          // Update order status to REFUNDED
          await db.order.update({
            where: { id: order.id },
            data: {
              status: "REFUNDED",
              refundedAt: new Date(),
            },
          });

          console.log(`Order ${order.id} marked as REFUNDED`);
        } else {
          console.log(
            `No order found with stripePaymentIntentId: ${paymentIntentId}`
          );
        }

        return { handled: true, eventType: event.type };
      }

      default:
        console.log(`Unhandled event type: ${event.type}`);
        return { handled: false, eventType: event.type };
    }
  }
}

export default new PaymentService();
