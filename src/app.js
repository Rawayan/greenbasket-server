
import express from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import cookieParser from "cookie-parser";
import morgan from "morgan";

import corsMiddleware from "./config/cors.js";

import authRoutes from "./routes/auth.routes.js";
import protectedRoutes from "./routes/protected.routes.js";

import notFound from "./middlewares/not-found.middleware.js";
import errorHandler from "./middlewares/error.middleware.js";

const app = express();

// Trust proxy should only be enabled when deployed behind a trusted
// reverse proxy. Configure it explicitly in production if required.
if (process.env.TRUST_PROXY === "true") {
  app.set("trust proxy", 1);
}

// Security headers
app.use(helmet());

// CORS must be registered before API routes.
app.use(corsMiddleware);

// Request body parsing
app.use(express.json({ limit: "10kb" }));
app.use(express.urlencoded({ extended: true, limit: "10kb" }));

// HTTP-only refresh-token cookie support
app.use(cookieParser());

// Request logging during development
if (process.env.NODE_ENV !== "production") {
  app.use(morgan("dev"));
}

// General API rate limiter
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

// Stricter authentication rate limiter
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

// General API protection
app.use("/api/v1", apiLimiter);

// Health check
app.get("/api/v1/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "GreenBasket API is running",
    environment: process.env.NODE_ENV || "development",
  });
});

// Authentication routes
app.use("/api/v1/auth", authLimiter, authRoutes);

// Protected test routes
app.use("/api/v1/protected", protectedRoutes);

// Handle unknown routes
app.use(notFound);

// Centralized error handler must always be last.
app.use(errorHandler);

export default app;
