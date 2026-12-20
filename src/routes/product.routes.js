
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
import validate from "../middlewares/validate.middleware.js";

import {
  createProductSchema,
  updateProductSchema,
} from "../validators/product.validator.js";

import {
  uploadProductImages,
} from "../middlewares/product-upload.middleware.js";

const router = express.Router();

// Public: advanced search, filters, sorting, and pagination
router.get("/", getProducts);

// Manager: view products belonging to assigned store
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

// Remove product image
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

// Public: product details
router.get("/:productId", getProductById);

export default router;
