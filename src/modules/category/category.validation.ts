import { z } from "zod";

const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i);
const nameSchema = z.string().trim().min(2).max(100);
const slugSchema = z.string().trim().toLowerCase().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(120);
const descriptionSchema = z.string().trim().max(1000).optional();
const imageSchema = z.string().url().max(2048).optional();

export const createCategorySchema = z
  .object({
    name: nameSchema,
    slug: slugSchema,
    description: descriptionSchema,
    image: imageSchema,
    shopId: objectIdSchema.optional(),
  })
  .strict();

export const updateCategorySchema = z
  .object({
    name: nameSchema.optional(),
    slug: slugSchema.optional(),
    description: descriptionSchema,
    image: imageSchema,
  })
  .strict()
  .refine((category) => Object.values(category).some((value) => value !== undefined), {
    message: "Provide at least one category field to update",
  });

export const categoryIdSchema = objectIdSchema;

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
