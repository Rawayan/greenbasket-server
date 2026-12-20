
import { Router } from "express";

import { authenticate } from "../middlewares/auth.middleware.js";
import { authorize } from "../middlewares/authorize.middleware.js";

import {
  getAdminDashboard,
  getManagerDashboard,
  getCustomerDashboard,
} from "../controllers/analytics.controller.js";

const router = Router();

// All analytics endpoints require authentication.
router.use(authenticate);

// Admin dashboard
router.get(
  "/admin",
  authorize("admin"),
  getAdminDashboard
);

// Store Manager dashboard
router.get(
  "/manager",
  authorize("manager"),
  getManagerDashboard
);

// Customer dashboard
router.get(
  "/customer",
  authorize("customer"),
  getCustomerDashboard
);

export default router;
