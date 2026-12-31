import { prisma } from "../../lib/prisma";
import Stripe from "stripe";

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || "", {
  apiVersion: "2025-11-17.clover",
});
const db = prisma as any;

export class OrderService {
  /**
   * Create Order and Checkout Session
   * items: array of { productId, quantity }
   * idempotencyKey: request-level dedupe key (should come from client and be reused on retries)
   */
  async createOrderAndCheckoutSession(params: {
    userId: number;
    items: { productId: number; quantity: number }[];
    idempotencyKey?: string;
  }) {
    const { userId, items, idempotencyKey } = params;

    if (items.length === 0) {
      throw new Error("No items in order");
    }

    // Use client-provided key when available; otherwise generate a fallback
    const key =
      idempotencyKey ||
      `order-${userId}-${Date.now()}-${Math.random()
        .toString(36)
        .substr(2, 9)}`;

    // If an order already exists for this key, reuse its checkout session or create a new one
    const existingOrder = await db.order.findUnique({
      where: { idempotencyKey: key },
      include: { orderItems: true },
    });

    if (existingOrder) {
      // If already paid, do not create another checkout
      if (existingOrder.status === "PAID") {
        throw new Error(
          "This order is already paid. Cannot create new checkout session."
        );
      }

      // Try to reuse an existing open session
      if (existingOrder.stripeCheckoutSessionId) {
        try {
          const session = await stripe.checkout.sessions.retrieve(
            existingOrder.stripeCheckoutSessionId
          );
          if (session.status === "open" && session.url) {
            return { orderId: existingOrder.id, checkoutUrl: session.url };
          }
        } catch (err) {
          console.log(
            `[Idempotency] Failed to retrieve existing session ${existingOrder.stripeCheckoutSessionId}:`,
            err
          );
        }
      }

      // Build a new session for the existing order
      const productIds = existingOrder.orderItems.map(
        (oi: any) => oi.productId
      );
      const products = await db.product.findMany({
        where: { id: { in: productIds } },
      });

      const stripeCurrency = existingOrder.currency.toLowerCase();
      const baseUrl =
        process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:3000";

      const newSession = await stripe.checkout.sessions.create({
        mode: "payment",
        customer: (await this.ensureCustomer(userId)).stripeCustomerId,
        success_url: `${baseUrl}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${baseUrl}/payment/cancelled?order_id=${existingOrder.id}`,
        line_items: existingOrder.orderItems.map((item: any) => {
          const product = products.find((p: any) => p.id === item.productId)!;
          return {
            price_data: {
              currency: stripeCurrency,
              unit_amount: item.unitPriceCents,
              product_data: {
                name: product.title,
                description: product.description ?? undefined,
              },
            },
            quantity: item.quantity,
          };
        }),
        payment_intent_data: {
          metadata: {
            orderId: String(existingOrder.id),
            userId: String(userId),
          },
        },
        metadata: {
          orderId: String(existingOrder.id),
          userId: String(userId),
        },
      });

      await db.order.update({
        where: { id: existingOrder.id },
        data: {
          stripeCheckoutSessionId: newSession.id,
          stripePaymentIntentId: newSession.payment_intent as string,
        },
      });

      return { orderId: existingOrder.id, checkoutUrl: newSession.url };
    }

    // Ensure user exists and Stripe customer is ready
    const { stripeCustomerId } = await this.ensureCustomer(userId);

    // 1) Load products from DB and compute totals (never trust client)
    const productIds = items.map((i) => i.productId);
    const products = await db.product.findMany({
      where: { id: { in: productIds }, availability: true },
    });

    if (products.length !== items.length) {
      throw new Error("Some products not found or unavailable");
    }

    // Assume all products in same currency (use first product's currency)
    const currency = products[0].currency;
    // Convert enum to lowercase for Stripe API
    const stripeCurrency = currency.toLowerCase();
    let totalAmountCents = 0;

    const orderItemsData = items.map((item) => {
      const product = products.find((p: any) => p.id === item.productId)!;
      // Convert Decimal price to cents
      const unitPriceCents = Math.round(Number(product.price) * 100);
      const lineTotal = unitPriceCents * item.quantity;
      totalAmountCents += lineTotal;

      return {
        productId: product.id,
        quantity: item.quantity,
        unitPriceCents,
        currency: product.currency,
      };
    });

    // 2) Reserve inventory + create Order + OrderItems atomically
    const order = await prisma.$transaction(async (tx) => {
      // Reserve inventory per item (atomic conditional update)
      for (const item of orderItemsData) {
        const updatedCount = await tx.$executeRaw`
          UPDATE "public"."Product"
          SET "reservedQuantity" = "reservedQuantity" + ${item.quantity}
          WHERE "id" = ${item.productId}
            AND "availability" = TRUE
            AND ("stockQuantity" - "reservedQuantity") >= ${item.quantity}
        `;

        // In Postgres, UPDATE returns number of affected rows
        if (Number(updatedCount) === 0) {
          throw new Error(
            `Insufficient stock to reserve productId=${item.productId} (requested ${item.quantity})`
          );
        }
      }

      return (tx as any).order.create({
        data: {
          userId,
          idempotencyKey: key,
          status: "PENDING",
          currency,
          totalAmountCents,
          orderItems: {
            create: orderItemsData,
          },
        },
      });
    });

    console.log("order!!!!", order);

    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "http://localhost:3000";

    // 5) Create Stripe Checkout Session
    let session: Stripe.Checkout.Session;
    try {
      session = await stripe.checkout.sessions.create({
        mode: "payment",
        customer: stripeCustomerId,
        success_url: `${baseUrl}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${baseUrl}/payment/cancelled?order_id=${order.id}`,
        line_items: orderItemsData.map((item) => {
          const product = products.find((p: any) => p.id === item.productId)!;
          return {
            price_data: {
              currency: stripeCurrency,
              unit_amount: item.unitPriceCents,
              product_data: {
                name: product.title,
                description: product.description ?? undefined,
              },
            },
            quantity: item.quantity,
          };
        }),
        payment_intent_data: {
          metadata: {
            orderId: String(order.id),
            userId: String(userId),
          },
        },
        metadata: {
          orderId: String(order.id),
          userId: String(userId),
        },
      });
    } catch (err) {
      // If Stripe session creation fails, release reservation + delete order (best effort)
      await this.releaseReservedForOrder(order.id).catch(() => undefined);
      await prisma
        .$transaction(async (tx) => {
          const tdb = tx as any;
          await tdb.orderItem.deleteMany({ where: { orderId: order.id } });
          await tdb.order.delete({ where: { id: order.id } });
        })
        .catch(() => undefined);
      throw err;
    }

    // 6) Store stripeCheckoutSessionId and stripePaymentIntentId in the order
    await db.order.update({
      where: { id: order.id },
      data: {
        stripeCheckoutSessionId: session.id,
        stripePaymentIntentId: session.payment_intent as string,
      },
    });

    return {
      orderId: order.id,
      checkoutUrl: session.url,
    };
  }

  /**
   * Ensure Stripe customer exists for the user and return user + customerId
   */
  private async ensureCustomer(userId: number) {
    const user = await db.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new Error("User not found");
    }

    let stripeCustomerId = user.stripeCustomerId ?? undefined;
    if (!stripeCustomerId) {
      const customer = await stripe.customers.create({
        email: user.email,
        name: user.name ?? undefined,
        metadata: { userId: String(user.id) },
      });
      await db.user.update({
        where: { id: user.id },
        data: { stripeCustomerId: customer.id },
      });
      stripeCustomerId = customer.id;
    }

    return { user, stripeCustomerId };
  }

  /**
   * Cancel an order
   */
  async cancelOrder(orderId: number) {
    const order = await db.order.findUnique({
      where: { id: orderId },
    });

    if (!order) {
      throw new Error("Order not found");
    }

    // Only allow cancellation of PENDING orders
    if (order.status !== "PENDING") {
      throw new Error(`Cannot cancel order with status: ${order.status}`);
    }

    await db.order.update({
      where: { id: orderId },
      data: {
        status: "CANCELED",
      },
    });

    console.log(`Order ${orderId} marked as CANCELED`);

    return { success: true, orderId };
  }

  /**
   * Refund an order (manual refund trigger)
   * Note: This doesn't actually process the refund in Stripe,
   * it just updates the order status. Use Stripe Dashboard or API to refund.
   */
  async refundOrder(orderId: number) {
    const order = await db.order.findUnique({
      where: { id: orderId },
    });

    if (!order) {
      throw new Error("Order not found");
    }

    // Only allow refunding of PAID orders
    if (order.status !== "PAID") {
      throw new Error(`Cannot refund order with status: ${order.status}`);
    }

    if (!order.stripePaymentIntentId) {
      throw new Error("No payment intent found for this order");
    }

    // Process refund via Stripe
    const refund = await stripe.refunds.create({
      payment_intent: order.stripePaymentIntentId,
    });

    console.log(`Refund initiated for order ${orderId}:`, refund.id);

    // Note: The order status will be updated to REFUNDED when the
    // charge.refunded webhook event is received

    return {
      success: true,
      orderId,
      refundId: refund.id,
      status: refund.status,
    };
  }

  /**
   * Release reservedQuantity for all items of an order
   * Used when payment fails / checkout cancelled (and during rollback on Stripe session create failure)
   */
  async releaseReservedForOrder(orderId: number) {
    const items = await db.orderItem.findMany({
      where: { orderId },
      select: { productId: true, quantity: true },
    });

    await prisma.$transaction(async (tx) => {
      for (const item of items) {
        await tx.$executeRaw`
          UPDATE "public"."Product"
          SET "reservedQuantity" = GREATEST("reservedQuantity" - ${item.quantity}, 0)
          WHERE "id" = ${item.productId}
        `;
      }
    });
  }

  /**
   * Commit reserved inventory to stock on successful payment
   * reservedQuantity -= qty; stockQuantity -= qty
   */
  async commitReservedForOrder(orderId: number) {
    const items = await db.orderItem.findMany({
      where: { orderId },
      select: { productId: true, quantity: true },
    });

    await prisma.$transaction(async (tx) => {
      for (const item of items) {
        const updatedCount = await tx.$executeRaw`
          UPDATE "public"."Product"
          SET
            "reservedQuantity" = GREATEST("reservedQuantity" - ${item.quantity}, 0),
            "stockQuantity" = GREATEST("stockQuantity" - ${item.quantity}, 0)
          WHERE "id" = ${item.productId}
        `;

        if (Number(updatedCount) === 0) {
          throw new Error(
            `Failed to commit inventory for productId=${item.productId}`
          );
        }
      }
    });
  }
}

export default new OrderService();
