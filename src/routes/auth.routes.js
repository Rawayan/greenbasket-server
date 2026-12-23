
import { Router } from "express";

import {
  register,
  login,
  googleLogin,
  forgotPassword,
  resetPassword,
  refresh,
  logout,
  getMe,
} from "../controllers/auth.controller.js";

import {
  registerSchema,
  loginSchema,
  googleLoginSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
} from "../validators/auth.validator.js";

import validate from "../middlewares/validate.middleware.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import { uploadProfileAvatar } from "../middlewares/profile-upload.middleware.js";
import { authLimiter } from "../middlewares/rateLimit.middleware.js";

const router = Router();

router.post(
  "/register",
  authLimiter,
  uploadProfileAvatar,
  validate(registerSchema),
  register
);

router.post("/login", authLimiter, validate(loginSchema), login);

router.post("/google", authLimiter, validate(googleLoginSchema), googleLogin);

router.post(
  "/forgot-password",
  authLimiter,
  validate(forgotPasswordSchema),
  forgotPassword
);

router.post(
  "/reset-password",
  authLimiter,
  validate(resetPasswordSchema),
  resetPassword
);

router.post("/refresh", refresh);

router.post("/logout", logout);

router.get("/me", authenticate, getMe);

export default router;
