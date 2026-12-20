
import express from "express";

import {
  createProduct,
  getProducts,
  getMyProducts,
  getProductById,
  updateProduct,
  deleteProduct,
  uploadProductImagesController,
  removeProductImage,
} from "../controllers/product.controller.js";

import { authenticate } from "../middlewares/auth.middleware.js";
import { authorize } from "../middlewares/authorize.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import {
  createProductSchema,
  updateProductSchema,
} from "../validators/product.validator.js";
import {
  uploadProductImages,
} from "../middlewares/product-upload.middleware.js";

const router = express.Router();

// Public routes
router.get("/", getProducts);

// Manager's own products
router.get(
  "/mine",
  authenticate,
  authorize("manager"),
  getMyProducts
);

// Create product
router.post(
  "/",
  authenticate,
  authorize("admin", "manager"),
  validate(createProductSchema),
  createProduct
);

// Upload product images
router.post(
  "/:productId/images",
  authenticate,
  authorize("admin", "manager"),
  uploadProductImages,
  uploadProductImagesController
);

// Remove a product image
router.delete(
  "/:productId/images",
  authenticate,
  authorize("admin", "manager"),
  removeProductImage
);

// Update product
router.patch(
  "/:productId",
  authenticate,
  authorize("admin", "manager"),
  validate(updateProductSchema),
  updateProduct
);

// Soft-delete product
router.delete(
  "/:productId",
  authenticate,
  authorize("admin", "manager"),
  deleteProduct
);

// Public product details — keep after the specific routes above
router.get("/:productId", getProductById);

export default router;
