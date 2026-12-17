
import { z } from "zod";

const emailSchema = z
  .string()
  .trim()
  .email("Please provide a valid email address.")
  .max(254)
  .transform((value) => value.toLowerCase());

export const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name must contain at least 2 characters.")
    .max(80),

  email: emailSchema,

  password: z
    .string()
    .min(8, "Password must contain at least 8 characters.")
    .max(72, "Password is too long.")
    .regex(/[a-z]/, "Password must contain a lowercase letter.")
    .regex(/[A-Z]/, "Password must contain an uppercase letter.")
    .regex(/[0-9]/, "Password must contain a number."),

  phone: z.string().trim().max(25).optional().default(""),
}).strict();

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
