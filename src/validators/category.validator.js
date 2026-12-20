
import { z } from "zod";

export const createCategorySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Category name must contain at least 2 characters.")
      .max(80),

    description: z
      .string()
      .trim()
      .max(500)
      .optional()
      .default(""),

    image: z
      .string()
      .trim()
      .url("Image must be a valid URL.")
      .or(z.literal(""))
      .optional()
      .default(""),

    displayOrder: z
      .number()
      .int()
      .min(0)
      .optional()
      .default(0),
  })
  .strict();

export const updateCategorySchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),

    description: z.string().trim().max(500).optional(),

    image: z.string().trim().url().or(z.literal("")).optional(),

    displayOrder: z.number().int().min(0).optional(),

    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided.",
  });
