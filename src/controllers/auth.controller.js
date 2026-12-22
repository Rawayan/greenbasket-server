
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { OAuth2Client } from "google-auth-library";

import User from "../models/User.js";
import AppError from "../utils/AppError.js";
import asyncHandler from "../utils/asyncHandler.js";

import {
  createAccessToken,
  createRefreshToken,
  hashToken,
  verifyRefreshToken,
} from "../utils/token.js";

import { sendPasswordResetEmail } from "../services/email.service.js";
import { uploadAvatarToCloudinary } from "../services/user.service.js";

const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);

const REFRESH_COOKIE_NAME = "greenbasket_refresh";

const refreshCookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/api/v1/auth",
  maxAge: 7 * 24 * 60 * 60 * 1000,
});

const clearRefreshCookie = (res) => {
  res.clearCookie(REFRESH_COOKIE_NAME, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/v1/auth",
  });
};

const publicUser = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  phone: user.phone,
  avatar: user.avatar,
  role: user.role,
  authProvider: user.authProvider,
  isEmailVerified: user.isEmailVerified,
  isActive: user.isActive,
});

const issueTokens = async (user, res) => {
  const accessToken = createAccessToken(user);
  const refreshToken = createRefreshToken(user);

  user.refreshTokenHash = hashToken(refreshToken);
  user.lastLoginAt = new Date();

  await user.save();

  res.cookie(
    REFRESH_COOKIE_NAME,
    refreshToken,
    refreshCookieOptions()
  );

  return accessToken;
};

// 5.1 User Registration
export const register = asyncHandler(async (req, res) => {
  const {
    name,
    email,
    password,
    phone,
    photoURL,
    role,
  } = req.validatedBody;

  const existingUser = await User.findOne({ email });

  if (existingUser) {
    throw new AppError(
      "An account with this email already exists.",
      409
    );
  }

  const passwordHash = await bcrypt.hash(password, 12);

  const isManager = role === "manager";

  let avatar = photoURL || "";

  if (req.file?.buffer) {
    const uploadResult = await uploadAvatarToCloudinary(
      req.file.buffer,
      `${Date.now()}-${Math.round(Math.random() * 1e6)}`
    );
    avatar = uploadResult.secure_url;
  }

  const user = await User.create({
    name,
    email,
    passwordHash,
    phone,
    avatar,
    role,
    authProvider: "local",

    // Managers require Admin activation before login.
    isActive: !isManager,
  });

  // Customer accounts can start a session immediately.
  // Manager accounts wait for Admin activation.
  let accessToken = null;

  if (!isManager) {
    accessToken = await issueTokens(user, res);
  }

  res.status(201).json({
    success: true,
    message: isManager
      ? "Manager registration submitted. Your account requires Admin activation."
      : "Registration successful.",

    data: {
      user: publicUser(user),
      ...(accessToken ? { accessToken } : {}),
    },
  });
});

// 5.2 User Login
export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.validatedBody;

  const user = await User.findOne({ email }).select("+passwordHash");

  if (!user || !user.passwordHash) {
    throw new AppError("Invalid email or password.", 401);
  }

  const passwordMatches = await bcrypt.compare(
    password,
    user.passwordHash
  );

  if (!passwordMatches) {
    throw new AppError("Invalid email or password.", 401);
  }

  if (!user.isActive) {
    throw new AppError(
      "Your account is inactive or awaiting Admin approval.",
      403
    );
  }

  const accessToken = await issueTokens(user, res);

  res.status(200).json({
    success: true,
    message: "Login successful.",
    data: {
      user: publicUser(user),
      accessToken,
    },
  });
});

// 5.6 Google Authentication
export const googleLogin = asyncHandler(async (req, res) => {
  const { credential } = req.validatedBody;

  if (!process.env.GOOGLE_CLIENT_ID) {
    throw new AppError(
      "Google authentication is not configured.",
      503
    );
  }

  let ticket;

  try {
    ticket = await googleClient.verifyIdToken({
      idToken: credential,
      audience: process.env.GOOGLE_CLIENT_ID,
    });
  } catch {
    throw new AppError("Invalid Google credential.", 401);
  }

  const payload = ticket.getPayload();

  if (
    !payload ||
    !payload.sub ||
    !payload.email ||
    !payload.email_verified
  ) {
    throw new AppError(
      "Google account verification failed.",
      401
    );
  }

  const email = payload.email.toLowerCase();

  let user = await User.findOne({
    $or: [
      { googleId: payload.sub },
      { email },
    ],
  });

  if (user) {
    if (!user.isActive) {
      throw new AppError("Your account is inactive.", 403);
    }

    if (user.googleId && user.googleId !== payload.sub) {
      throw new AppError(
        "Google account does not match.",
        409
      );
    }

    if (!user.googleId) {
      if (user.authProvider !== "google") {
        throw new AppError(
          "This email is already registered. Sign in using your existing method.",
          409
        );
      }

      user.googleId = payload.sub;
    }

    user.isEmailVerified = true;

    if (payload.picture) {
      user.avatar = payload.picture;
    }

    await user.save();
  } else {
    user = await User.create({
      name: payload.name || email.split("@")[0],
      email,
      googleId: payload.sub,
      authProvider: "google",
      avatar: payload.picture || "",
      isEmailVerified: true,
      role: "customer",
      isActive: true,
    });
  }

  const accessToken = await issueTokens(user, res);

  res.status(200).json({
    success: true,
    message: "Google login successful.",
    data: {
      user: publicUser(user),
      accessToken,
    },
  });
});

// 5.7 Forgot Password
export const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.validatedBody;

  const user = await User.findOne({
    email,
    authProvider: "local",
  });

  // Do not reveal whether an email address is registered.
  if (user && user.isActive) {
    const resetToken = crypto.randomBytes(32).toString("hex");

    user.passwordResetTokenHash = hashToken(resetToken);
    user.passwordResetExpiresAt = new Date(
      Date.now() + 15 * 60 * 1000
    );

    await user.save();

    const configuredClientUrl = (
      process.env.CLIENT_URL || "http://localhost:5173"
    )
      .split(",")[0]
      .trim()
      .replace(/\/$/, "");

    const resetUrl =
      `${configuredClientUrl}/reset-password?token=${encodeURIComponent(resetToken)}`;

    try {
      await sendPasswordResetEmail({
        email: user.email,
        name: user.name,
        resetUrl,
      });
    } catch (error) {
      // Do not expose account existence or reset tokens in API responses.
      console.error(
        "[PASSWORD RESET EMAIL ERROR]",
        error.message
      );
    }
  }

  res.status(200).json({
    success: true,
    message:
      "If an eligible account exists for this email, password reset instructions will be sent.",
  });
});

// 5.7 Reset Password
export const resetPassword = asyncHandler(async (req, res) => {
  const { token, password } = req.validatedBody;

  const user = await User.findOne({
    passwordResetTokenHash: hashToken(token),
    passwordResetExpiresAt: {
      $gt: new Date(),
    },
  }).select("+passwordHash");

  if (!user) {
    throw new AppError(
      "Invalid or expired password reset link.",
      400
    );
  }

  user.passwordHash = await bcrypt.hash(password, 12);

  // Invalidate existing sessions and the reset token.
  user.refreshTokenHash = null;
  user.passwordResetTokenHash = null;
  user.passwordResetExpiresAt = null;

  await user.save();

  res.status(200).json({
    success: true,
    message:
      "Password reset successful. Please log in with your new password.",
  });
});

// Existing refresh-token rotation
export const refresh = asyncHandler(async (req, res) => {
  const refreshToken = req.cookies?.[REFRESH_COOKIE_NAME];

  if (!refreshToken) {
    throw new AppError("Refresh token is missing.", 401);
  }

  let payload;

  try {
    payload = verifyRefreshToken(refreshToken);
  } catch {
    clearRefreshCookie(res);
    throw new AppError(
      "Invalid or expired refresh token.",
      401
    );
  }

  if (payload.type !== "refresh" || !payload.sub) {
    clearRefreshCookie(res);
    throw new AppError("Invalid refresh token.", 401);
  }

  const user = await User.findById(payload.sub).select(
    "+refreshTokenHash"
  );

  if (!user || !user.isActive || !user.refreshTokenHash) {
    clearRefreshCookie(res);
    throw new AppError("Session is no longer valid.", 401);
  }

  const suppliedHash = hashToken(refreshToken);

  if (suppliedHash !== user.refreshTokenHash) {
    user.refreshTokenHash = null;
    await user.save();

    clearRefreshCookie(res);

    throw new AppError("Session is no longer valid.", 401);
  }

  const accessToken = await issueTokens(user, res);

  res.status(200).json({
    success: true,
    message: "Access token refreshed.",
    data: {
      accessToken,
    },
  });
});

// Existing logout
export const logout = asyncHandler(async (req, res) => {
  const refreshToken = req.cookies?.[REFRESH_COOKIE_NAME];

  if (refreshToken) {
    try {
      const payload = verifyRefreshToken(refreshToken);

      if (payload.type === "refresh" && payload.sub) {
        const user = await User.findById(payload.sub).select(
          "+refreshTokenHash"
        );

        if (
          user &&
          user.refreshTokenHash === hashToken(refreshToken)
        ) {
          user.refreshTokenHash = null;
          await user.save();
        }
      }
    } catch {
      // Clear the cookie even when the token is expired or invalid.
    }
  }

  clearRefreshCookie(res);

  res.status(200).json({
    success: true,
    message: "Logout successful.",
  });
});

// Existing authenticated profile endpoint
export const getMe = asyncHandler(async (req, res) => {
  res.status(200).json({
    success: true,
    message: "Authenticated user retrieved successfully.",
    data: {
      user: publicUser(req.user),
    },
  });
});
