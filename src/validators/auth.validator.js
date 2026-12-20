
import { z } from "zod";

const emailSchema = z
  .string()
  .trim()
  .email("Please provide a valid email address.")
  .max(254)
  .transform((value) => value.toLowerCase());

const passwordSchema = z
  .string()
  .min(8, "Password must contain at least 8 characters.")
  .max(72, "Password is too long.")
  .regex(/[a-z]/, "Password must contain a lowercase letter.")
  .regex(/[A-Z]/, "Password must contain an uppercase letter.")
  .regex(/[0-9]/, "Password must contain a number.");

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
