import { rateLimit, ipKeyGenerator } from "express-rate-limit";
import AppError from "../utils/AppError.js";

const windowMs = Number(
  process.env.AI_RATE_LIMIT_WINDOW_MS || 15 * 60 * 1000
);

const maxRequests = Number(
  process.env.AI_RATE_LIMIT_MAX_REQUESTS || 20
);

const dailyLimit = Number(
  process.env.AI_DAILY_REQUEST_LIMIT || 50
);

export const assistantRateLimiter = rateLimit({
  windowMs,
  limit: maxRequests,
  standardHeaders: "draft-8",
  legacyHeaders: false,

  keyGenerator: (req) => {
    const userId = req.user?._id || req.user?.id;

    if (userId) {
      return `user:${userId}`;
    }

    return ipKeyGenerator(req.ip);
  },

  handler: (req, res, next) => {
    next(
      new AppError(
        "You have sent too many AI requests. Please try again later.",
        429
      )
    );
  },
});

// In-memory daily usage counter.
// For a multi-server production deployment, move this counter to Redis.
const dailyUsage = new Map();

export const assistantDailyLimit = (req, res, next) => {
  const userId = req.user?._id || req.user?.id;

  if (!userId) {
    return next(new AppError("Authentication required.", 401));
  }

  const today = new Date().toISOString().slice(0, 10);
  const key = `${userId}:${today}`;

  // Remove expired daily entries.
  for (const storedKey of dailyUsage.keys()) {
    if (!storedKey.endsWith(`:${today}`)) {
      dailyUsage.delete(storedKey);
    }
  }

  const currentUsage = dailyUsage.get(key) || 0;

  if (currentUsage >= dailyLimit) {
    return next(
      new AppError(
        "You have reached your daily AI request limit. Please try again tomorrow.",
        429
      )
    );
  }

  dailyUsage.set(key, currentUsage + 1);

  next();
};