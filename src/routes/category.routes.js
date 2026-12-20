
import { Router } from "express";

import {
  getCategories,
  getAllCategoriesAdmin,
  createCategory,
  updateCategory,
  deleteCategory,
  activateCategory,
} from "../controllers/category.controller.js";

import {
  createCategorySchema,
  updateCategorySchema,
} from "../validators/category.validator.js";

import validate from "../middlewares/validate.middleware.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import { authorize } from "../middlewares/authorize.middleware.js";

const router = Router();

// Public: active categories for the Shop page.
router.get("/", getCategories);

// Admin: all categories, including inactive categories.
router.get(
  "/admin/all",
  authenticate,
  authorize("admin"),
  getAllCategoriesAdmin
);

// Admin: create a category.
router.post(
  "/",
  authenticate,
  authorize("admin"),
  validate(createCategorySchema),
  createCategory
);

// Admin: update category.
router.patch(
  "/:categoryId",
  authenticate,
  authorize("admin"),
  validate(updateCategorySchema),
  updateCategory
);

// Admin: deactivate category.
router.delete(
  "/:categoryId",
  authenticate,
  authorize("admin"),
  deleteCategory
);

// Admin: reactivate category.
router.patch(
  "/:categoryId/activate",
  authenticate,
  authorize("admin"),
  activateCategory
);

export default router;
