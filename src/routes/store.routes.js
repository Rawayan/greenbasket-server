
import { Router } from "express";

import {
  createStore,
  getAllStores,
  getStoreById,
  updateStore,
  assignStoreManager,
  updateManagerStatus,
  getMyStore,
  updateMyStore,
  getPublicStores,
} from "../controllers/store.controller.js";

import {
  createStoreSchema,
  updateStoreSchema,
  assignManagerSchema,
  managerStatusSchema,
} from "../validators/store.validator.js";

import validate from "../middlewares/validate.middleware.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import { authorize } from "../middlewares/authorize.middleware.js";

const router = Router();

// Public read-only store summaries for store filters.
router.get("/public", getPublicStores);

// All store-management endpoints require authentication.
router.use(authenticate);

// Store Manager: access only their own assigned store.
router.get(
  "/mine",
  authorize("manager"),
  getMyStore
);

router.patch(
  "/mine",
  authorize("manager"),
  validate(updateStoreSchema),
  updateMyStore
);

// Admin: create and list stores.
router.post(
  "/",
  authorize("admin"),
  validate(createStoreSchema),
  createStore
);

router.get(
  "/",
  authorize("admin"),
  getAllStores
);

// Admin: activate or deactivate a manager.
router.patch(
  "/managers/:managerId/status",
  authorize("admin"),
  validate(managerStatusSchema),
  updateManagerStatus
);

// Admin: assign or reassign a manager to a store.
router.patch(
  "/:storeId/manager",
  authorize("admin"),
  validate(assignManagerSchema),
  assignStoreManager
);

// Admin: update and retrieve individual stores.
router.patch(
  "/:storeId",
  authorize("admin"),
  validate(updateStoreSchema),
  updateStore
);

router.get(
  "/:storeId",
  authorize("admin"),
  getStoreById
);

export default router;
