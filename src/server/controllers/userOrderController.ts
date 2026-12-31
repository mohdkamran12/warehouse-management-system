import { Request, Response } from "express";
import userOrderService from "../services/userOrderService";

class UserOrderController {
  /**
   * GET /api/orders/user-ordered-products
   * Get all product IDs that the current user has ordered
   */
  async getUserOrderedProducts(req: Request, res: Response) {
    try {
      const userId = req.query.userId as string;

      if (!userId) {
        return res.status(400).json({
          error: "User ID is required",
        });
      }

      const productIds = await userOrderService.getUserOrderedProductIds(
        parseInt(userId)
      );

      res.json({
        productIds,
      });
    } catch (error: any) {
      console.error("Error fetching user ordered products:", error);
      res.status(500).json({
        error: error.message || "Failed to fetch ordered products",
      });
    }
  }
}

export default new UserOrderController();


