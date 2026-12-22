import { z } from "zod";

const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i);
const nameSchema = z.string().trim().min(2).max(150);
const descriptionSchema = z.string().trim().max(3000).optional();
const priceSchema = z.coerce.number().finite().nonnegative();
const unitSchema = z.string().trim().min(1).max(30);
const stockSchema = z.coerce.number().int().nonnegative();
const imageSchema = z.string().url().max(2048).optional();

export const createProductSchema = z
  .object({
    categoryId: objectIdSchema,
    name: nameSchema,
    description: descriptionSchema,
    price: priceSchema,
    discountedPrice: priceSchema.optional(),
    unit: unitSchema,
    stockQuantity: stockSchema,
    image: imageSchema,
    isAvailable: z.boolean().default(true),
  })
  .strict()
  .refine(
    (product) =>
      product.discountedPrice === undefined || product.discountedPrice <= product.price,
    { message: "Discounted price cannot exceed the regular price" },
  );

export const updateProductSchema = z
  .object({
    categoryId: objectIdSchema.optional(),
    name: nameSchema.optional(),
    description: descriptionSchema,
    price: priceSchema.optional(),
    discountedPrice: priceSchema.nullable().optional(),
    unit: unitSchema.optional(),
    image: imageSchema,
    isAvailable: z.boolean().optional(),
  })
  .strict()
  .refine((product) => Object.values(product).some((value) => value !== undefined), {
    message: "Provide at least one product field to update",
  });

export const updateStockSchema = z
  .object({ stockQuantity: stockSchema })
  .strict();

export const productQuerySchema = z
  .object({
    q: z.string().trim().min(1).max(100).optional(),
    shopId: objectIdSchema.optional(),
    categoryId: objectIdSchema.optional(),
    minPrice: priceSchema.optional(),
    maxPrice: priceSchema.optional(),
    availability: z.enum(["available", "unavailable", "all"]).default("available"),
    sortBy: z.enum(["recommended", "newest", "price_asc", "price_desc", "name_asc", "name_desc", "popularity"]).default("recommended"),
    page: z.coerce.number().int().positive().default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict()
  .refine(
    (filters) =>
      filters.minPrice === undefined ||
      filters.maxPrice === undefined ||
      filters.minPrice <= filters.maxPrice,
    { message: "minPrice cannot exceed maxPrice" },
  );

export const productIdSchema = objectIdSchema;

export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
export type ProductQueryInput = z.infer<typeof productQuerySchema>;
