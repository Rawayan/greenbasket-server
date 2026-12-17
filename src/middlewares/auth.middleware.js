
import User from "../models/User.js";
import AppError from "../utils/AppError.js";
import asyncHandler from "../utils/asyncHandler.js";
import { verifyAccessToken } from "../utils/token.js";

export const authenticate = asyncHandler(async (req, res, next) => {
  const authorization = req.headers.authorization;

  if (!authorization || !authorization.startsWith("Bearer ")) {
    throw new AppError("Authentication required.", 401);
  }

  const token = authorization.split(" ")[1];

  if (!token) {
    throw new AppError("Invalid authentication token.", 401);
  }

  let payload;

  try {
    payload = verifyAccessToken(token);
  } catch {
    throw new AppError("Invalid or expired authentication token.", 401);
  }

  if (payload.type !== "access" || !payload.sub) {
    throw new AppError("Invalid authentication token.", 401);
  }

  const user = await User.findById(payload.sub).select(
    "_id name email role avatar phone isActive isEmailVerified authProvider"
  );

  if (!user || !user.isActive) {
    throw new AppError("Account not found or inactive.", 401);
  }

  req.user = user;

  next();
});
