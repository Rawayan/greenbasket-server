import express from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import cookieParser from "cookie-parser";
import morgan from "morgan";

import productRoutes from "./routes/product.routes.js";
import cartRoutes from "./routes/cart.routes.js";
import orderRoutes from "./routes/order.routes.js";
import analyticsRoutes from "./routes/analytics.routes.js";
import assistantRoutes from "./routes/assistant.routes.js";
import userRoutes from "./routes/user.routes.js";
import paymentRoutes from "./routes/payment.routes.js";

import {
  handleStripeWebhook,
} from "./controllers/stripe-webhook.controller.js";

import corsMiddleware from "./config/cors.js";

import authRoutes from "./routes/auth.routes.js";
import protectedRoutes from "./routes/protected.routes.js";
import storeRoutes from "./routes/store.routes.js";
import categoryRoutes from "./routes/category.routes.js";

import notFound from "./middlewares/not-found.middleware.js";
import errorHandler from "./middlewares/error.middleware.js";

const app = express();

if (process.env.TRUST_PROXY === "true") {
  app.set("trust proxy", 1);
}

app.use(helmet());
app.use(corsMiddleware);

// Stripe webhook MUST receive the raw request body.
// Keep this route before express.json().
app.post(
  "/api/v1/payments/webhook",
  express.raw({ type: "application/json" }),
  handleStripeWebhook
);

// Normal request body parsers
app.use(express.json({ limit: "10kb" }));
app.use(
  express.urlencoded({
    extended: true,
    limit: "10kb",
  })
);

app.use(cookieParser());

if (process.env.NODE_ENV !== "production") {
  app.use(morgan("dev"));
}

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many requests. Please try again later.",
  },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many authentication attempts. Please try again later.",
  },
});

app.use("/api/v1", apiLimiter);

app.get("/api/v1/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "GreenBasket API is running",
    environment: process.env.NODE_ENV || "development",
  });
});

// Authentication
app.use("/api/v1/auth", authLimiter, authRoutes);

// Product management
app.use("/api/v1/products", productRoutes);

// Shopping cart
app.use("/api/v1/cart", cartRoutes);

// Orders
app.use("/api/v1/orders", orderRoutes);

// Stripe payments
app.use("/api/v1/payments", paymentRoutes);

// Analytics
app.use("/api/v1/analytics", analyticsRoutes);

// AI assistant
app.use("/api/v1/assistant", assistantRoutes);

// User and profile management
app.use("/api/v1/users", userRoutes);

// Store management
app.use("/api/v1/stores", storeRoutes);

// Category management
app.use("/api/v1/categories", categoryRoutes);

// Existing protected routes
app.use("/api/v1/protected", protectedRoutes);

// 404 and centralized error handlers
app.use(notFound);
app.use(errorHandler);

export default app;