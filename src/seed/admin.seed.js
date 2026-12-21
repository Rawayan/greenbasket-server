
import "dotenv/config";

import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import dns from "node:dns";

import connectDB from "../config/db.js";
import User from "../models/User.js";

try {
  dns.setServers(["8.8.8.8", "1.1.1.1"]);
} catch (error) {
  console.error("DNS configuration failed:", error.message);
}

const seedAdmin = async () => {
  const name = process.env.ADMIN_NAME || "GreenBasket Admin";
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;

  if (!email || !password) {
    throw new Error(
      "ADMIN_EMAIL and ADMIN_PASSWORD must be configured in the environment."
    );
  }

  if (password.length < 12 || password.length > 72) {
    throw new Error(
      "ADMIN_PASSWORD must contain between 12 and 72 characters."
    );
  }

  if (
    !/[a-z]/.test(password) ||
    !/[A-Z]/.test(password) ||
    !/[0-9]/.test(password)
  ) {
    throw new Error(
      "ADMIN_PASSWORD must contain uppercase, lowercase, and numeric characters."
    );
  }

  await connectDB();

  const existingUser = await User.findOne({ email });

  if (existingUser) {
    if (existingUser.role !== "admin") {
      throw new Error(
        "The configured ADMIN_EMAIL already belongs to a non-admin account. No role changes were made."
      );
    }

    console.log("Admin account already exists. No changes were made.");
    return;
  }

  const passwordHash = await bcrypt.hash(password, 12);

  await User.create({
    name,
    email,
    passwordHash,
    role: "admin",
    authProvider: "local",
    isActive: true,
    isEmailVerified: true,
  });

  console.log("GreenBasket Admin account created successfully.");
  console.log(`Admin email: ${email}`);
};

try {
  await seedAdmin();
} catch (error) {
  console.error("Admin seeding failed:", error.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
