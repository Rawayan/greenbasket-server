import { Router } from "express";

import { authenticate } from "../middlewares/auth.middleware.js";
import { authorize } from "../middlewares/authorize.middleware.js";

import {
  createCheckoutSession,
  getPaymentStatus,
} from "../controllers/payment.controller.js";

const router = Router();

router.use(authenticate);
router.use(authorize("customer"));

// Create Stripe Checkout Session
router.post("/checkout", createCheckoutSession);

// Get individual payment status
router.get("/:paymentId", getPaymentStatus);

export default router;