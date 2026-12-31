import { Router } from "express";
import userOrderController from "../controllers/userOrderController";

const router = Router();

// GET /api/orders/user-ordered-products - Get all product IDs user has ordered
router.get(
  "/user-ordered-products",
  userOrderController.getUserOrderedProducts.bind(userOrderController)
);

export default router;


