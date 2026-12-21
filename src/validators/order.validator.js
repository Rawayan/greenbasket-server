
import { z } from "zod";

export const createOrderSchema = z
  .object({
    shippingAddress: z
      .object({
        recipientName: z.string().trim().min(2).max(100),
        phone: z.string().trim().min(7).max(20),
        street: z.string().trim().min(3).max(250),
        city: z.string().trim().min(2).max(100),
        district: z.string().trim().min(2).max(100),
        postalCode: z.string().trim().max(20).optional().default(""),
        deliveryInstructions: z
          .string()
          .trim()
          .max(500)
          .optional()
          .default(""),
      })
      .strict(),
    notes: z.string().trim().max(500).optional().default(""),
  })
  .strict();

export const updateOrderStatusSchema = z
  .object({
    status: z.enum([
      "confirmed",
      "processing",
      "ready_for_delivery",
      "out_for_delivery",
      "shipped",
      "delivered",
      "cancelled",
    ]),
  })
  .strict();

export const cancelOrderSchema = z
  .object({
    reason: z.string().trim().max(500).optional().default(""),
  })
  .strict();
