import { Router } from "express";
import paymentController from "../controllers/paymentController";
import express from "express";

const router = Router();

// POST /api/payments/webhook - Stripe webhook endpoint (must use raw body)
// This route must be registered BEFORE express.json() middleware in index.ts
router.post(
  "/webhook",
  express.raw({ type: "application/json", limit: "10mb" }),
  paymentController.handleWebhook.bind(paymentController)
);

// POST /api/payments/create-checkout - Create a Stripe Checkout Session
// This route needs JSON body parsing
router.post(
  "/create-checkout",
  express.json(), // ← ADD THIS LINE
  paymentController.createCheckout.bind(paymentController)
);

// GET /api/payments/verify-session - Verify a Stripe Checkout Session
router.get(
  "/verify-session",
  paymentController.verifySession.bind(paymentController)
);

// POST /api/payments/cancel-order - Cancel an order
router.post(
  "/cancel-order",
  express.json(),
  paymentController.cancelOrder.bind(paymentController)
);

// POST /api/payments/refund-order - Refund a paid order
router.post(
  "/refund-order",
  express.json(),
  paymentController.refundOrder.bind(paymentController)
);

export default router;
