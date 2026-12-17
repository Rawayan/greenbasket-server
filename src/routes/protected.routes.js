
import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware.js";
import { authorize } from "../middlewares/authorize.middleware.js";

const router = Router();

router.get("/authenticated", authenticate, (req, res) => {
  res.status(200).json({
    success: true,
    message: "You are authenticated.",
    data: {
      userId: req.user._id,
      email: req.user.email,
      role: req.user.role,
    },
  });
});

router.get(
  "/admin",
  authenticate,
  authorize("admin"),
  (req, res) => {
    res.status(200).json({
      success: true,
      message: "Admin access granted.",
    });
  }
);

router.get(
  "/manager",
  authenticate,
  authorize("manager", "admin"),
  (req, res) => {
    res.status(200).json({
      success: true,
      message: "Manager access granted.",
    });
  }
);

router.get(
  "/customer",
  authenticate,
  authorize("customer"),
  (req, res) => {
    res.status(200).json({
      success: true,
      message: "Customer access granted.",
    });
  }
);

export default router;
