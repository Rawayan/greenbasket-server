
import { z } from "zod";

const emailSchema = z
  .string()
  .trim()
  .email("Please provide a valid email address.")
  .max(254)
  .transform((value) => value.toLowerCase());

const passwordSchema = z
  .string()
  .min(6, "Password must be at least 6 characters long.")
  .max(72, "Password is too long.")
  .regex(/[a-z]/, "Password must contain at least one lowercase letter.")
  .regex(/[A-Z]/, "Password must contain at least one uppercase letter.");

const photoUrlSchema = z
  .string()
  .trim()
  .url("Please provide a valid photo URL.")
  .or(z.literal(""))
  .optional()
  .default("");

export const registerSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Name must contain at least 2 characters.")
      .max(80),

    email: emailSchema,

    password: passwordSchema,

    phone: z.string().trim().max(25).optional().default(""),

    photoURL: photoUrlSchema,

    role: z.enum(["manager", "customer"]).default("customer"),
  })
  .strict();

export const loginSchema = z
  .object({
    email: emailSchema,
    password: z.string().min(1, "Password is required.").max(72),
  })
  .strict();

export const googleLoginSchema = z
  .object({
    credential: z.string().min(1, "Google credential is required."),
  })
  .strict();

export const forgotPasswordSchema = z
  .object({
    email: emailSchema,
  })
  .strict();

export const resetPasswordSchema = z
  .object({
    token: z
      .string()
      .regex(/^[a-f0-9]{64}$/i, "Invalid or expired reset token."),

    password: passwordSchema,
  })
  .strict();
