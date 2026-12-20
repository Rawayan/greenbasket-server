
import { Router } from "express";

import { authenticate } from "../middlewares/auth.middleware.js";
import { authorize } from "../middlewares/authorize.middleware.js";

import {
  createOrder,
  getStoreOrders,
  getAllOrders,
  updateOrderStatus,
  cancelOrder,
  getMyOrders,
} from "../controllers/order.controller.js";

const router = Router();

// All order endpoints require authentication.
router.use(authenticate);

// Customer: create order from cart
router.post(
  "/",
  authorize("customer"),
  createOrder
);

// Customer: order history
router.get(
  "/my",
  authorize("customer"),
  getMyOrders
);

// Customer: cancel eligible order
router.patch(
  "/:orderId/cancel",
  authorize("customer"),
  cancelOrder
);

// Store Manager: incoming orders for assigned store
router.get(
  "/store",
  authorize("manager"),
  getStoreOrders
);

// Store Manager: update order status
router.patch(
  "/:orderId/status",
  authorize("manager"),
  updateOrderStatus
);

// Admin: view all orders
router.get(
  "/admin/all",
  authorize("admin"),
  getAllOrders
);

export default router;
