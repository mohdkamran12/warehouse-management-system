import { prisma } from "../../lib/prisma";

export class UserOrderService {
  /**
   * Get all product IDs that a user has ordered
   * Uses LEFT JOIN to get all orders for a user, then their order items
   */
  async getUserOrderedProductIds(userId: number): Promise<number[]> {
    const orders = await prisma.order.findMany({
      where: {
        userId,
        status: "PAID",
      },
      include: {
        orderItems: {
          select: {
            productId: true,
          },
        },
      },
    });

    // Extract unique product IDs from all order items
    const productIds = new Set<number>();

    orders.forEach((order: any) => {
      order.orderItems.forEach((item: any) => {
        productIds.add(item.productId);
      });
    });

    return Array.from(productIds);
  }
}

export default new UserOrderService();
