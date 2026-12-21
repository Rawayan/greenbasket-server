
import { Router } from "express";

import { authenticate } from "../middlewares/auth.middleware.js";
import { authorize } from "../middlewares/authorize.middleware.js";

import {
  getCart,
  addCartItem,
  updateCartItem,
  removeCartItem,
  clearCart,
} from "../controllers/cart.controller.js";

const router = Router();

// All cart routes require an authenticated customer.
router.use(authenticate, authorize("customer"));

// Get current customer's cart
router.get("/", getCart);

// Add product or increase its quantity
router.post("/items", addCartItem);

// Set quantity (increase or decrease)
router.patch("/items/:productId", updateCartItem);

// Remove product from cart
router.delete("/items/:productId", removeCartItem);

// Remove all items from the current customer's cart
router.delete("/", clearCart);

export default router;
