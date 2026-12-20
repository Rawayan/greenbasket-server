import { Router } from "express";

import { authenticate } from "../middlewares/auth.middleware.js";
import { authorize } from "../middlewares/authorize.middleware.js";
import { uploadProfileAvatar } from "../middlewares/profile-upload.middleware.js";

import {
  getMyProfileController,
  updateMyProfileController,
  updateMyProfileAvatarController,
  getAllUsersController,
  getUserByIdController,
  updateUserRoleController,
  updateUserStatusController,
} from "../controllers/user.controller.js";

const router = Router();

// All user/profile routes require authentication.
router.use(authenticate);

// ==========================================
// PERSONAL PROFILE ROUTES
// Admin, Manager, and Customer can access
// only their own profile through these routes.
// ==========================================

router.get("/me", getMyProfileController);

router.patch("/me", updateMyProfileController);

router.patch(
  "/me/avatar",
  uploadProfileAvatar,
  updateMyProfileAvatarController
);

// ==========================================
// ADMIN USER MANAGEMENT ROUTES
// Only administrators can access these.
// ==========================================

router.get(
  "/admin",
  authorize("admin"),
  getAllUsersController
);

router.get(
  "/admin/:userId",
  authorize("admin"),
  getUserByIdController
);

router.patch(
  "/admin/:userId/role",
  authorize("admin"),
  updateUserRoleController
);

router.patch(
  "/admin/:userId/status",
  authorize("admin"),
  updateUserStatusController
);

export default router;