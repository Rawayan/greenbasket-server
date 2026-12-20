
import { z } from "zod";

export const addCartItemSchema = z
  .object({
    productId: z
      .string()
      .regex(/^[a-f\d]{24}$/i, "Invalid product ID."),

    quantity: z.coerce
      .number()
      .int("Quantity must be a whole number.")
      .min(1, "Quantity must be at least 1.")
      .max(100, "Quantity cannot exceed 100.")
      .default(1),
  })
  .strict();

export const updateCartItemSchema = z
  .object({
    quantity: z.coerce
      .number()
      .int("Quantity must be a whole number.")
      .min(1, "Quantity must be at least 1.")
      .max(100, "Quantity cannot exceed 100."),
  })
  .strict();

export const cartProductIdSchema = z
  .string()
  .regex(/^[a-f\d]{24}$/i, "Invalid product ID.");
