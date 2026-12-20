
import { z } from "zod";

const optionalCompareAtPrice = z.preprocess(
  (value) =>
    value === "" || value === undefined || value === null
      ? null
      : Number(value),
  z.number().min(0).nullable()
);

const productFields = {
  name: z.string().trim().min(2).max(160),
  description: z.string().trim().min(10).max(3000),
  sku: z.string().trim().min(2).max(60),
  categoryId: z.string().regex(/^[a-f\d]{24}$/i, "Invalid category ID."),
  price: z.coerce.number().min(0),
  compareAtPrice: optionalCompareAtPrice,
  unit: z.string().trim().min(1).max(40).optional(),
  stock: z.coerce.number().int().min(0),
  lowStockThreshold: z.coerce.number().int().min(0).optional(),
  brand: z.string().trim().max(100).optional(),
  isFeatured: z.coerce.boolean().optional(),
};

export const createProductSchema = z
  .object({
    ...productFields,
    storeId: z
      .string()
      .regex(/^[a-f\d]{24}$/i, "Invalid store ID.")
      .optional(),
  })
  .superRefine((data, context) => {
    if (
      data.compareAtPrice !== null &&
      data.compareAtPrice !== undefined &&
      data.compareAtPrice <= data.price
    ) {
      context.addIssue({
        code: "custom",
        path: ["compareAtPrice"],
        message: "Compare-at price must be greater than selling price.",
      });
    }
  });

export const updateProductSchema = z
  .object({
    name: productFields.name.optional(),
    description: productFields.description.optional(),
    sku: productFields.sku.optional(),
    categoryId: productFields.categoryId.optional(),
    price: productFields.price.optional(),
    compareAtPrice: productFields.compareAtPrice.optional(),
    unit: productFields.unit,
    stock: productFields.stock.optional(),
    lowStockThreshold: productFields.lowStockThreshold,
    brand: productFields.brand,
    isFeatured: productFields.isFeatured,
    isActive: z.coerce.boolean().optional(),
  })
  .superRefine((data, context) => {
    if (
      data.price !== undefined &&
      data.compareAtPrice !== undefined &&
      data.compareAtPrice !== null &&
      data.compareAtPrice <= data.price
    ) {
      context.addIssue({
        code: "custom",
        path: ["compareAtPrice"],
        message: "Compare-at price must be greater than selling price.",
      });
    }
  });

export const productIdSchema = z.object({
  productId: z.string().regex(/^[a-f\d]{24}$/i, "Invalid product ID."),
});
