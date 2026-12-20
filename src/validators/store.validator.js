
import { z } from "zod";

const addressSchema = z
  .object({
    street: z.string().trim().max(200).optional().default(""),
    city: z.string().trim().max(100).optional().default(""),
    district: z.string().trim().max(100).optional().default(""),
    postalCode: z.string().trim().max(20).optional().default(""),
  })
  .strict();

export const createStoreSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Store name must contain at least 2 characters.")
      .max(120),

    description: z.string().trim().max(1000).optional().default(""),

    managerId: z
      .string()
      .regex(/^[a-f\d]{24}$/i, "Invalid manager ID."),

    logo: z
      .string()
      .trim()
      .url("Logo must be a valid URL.")
      .or(z.literal(""))
      .optional()
      .default(""),

    address: addressSchema.optional().default({}),

    contactPhone: z
      .string()
      .trim()
      .max(25)
      .optional()
      .default(""),
  })
  .strict();

export const updateStoreSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),

    description: z.string().trim().max(1000).optional(),

    logo: z
      .string()
      .trim()
      .url()
      .or(z.literal(""))
      .optional(),

    address: addressSchema.optional(),

    contactPhone: z.string().trim().max(25).optional(),

    isActive: z.boolean().optional(),

    status: z.enum(["pending", "active", "suspended"]).optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided.",
  });

export const assignManagerSchema = z
  .object({
    managerId: z
      .string()
      .regex(/^[a-f\d]{24}$/i, "Invalid manager ID."),
  })
  .strict();

export const managerStatusSchema = z
  .object({
    isActive: z.boolean(),
  })
  .strict();
