import { z } from "zod";

const productIdSchema = z.string().regex(/^[a-f\d]{24}$/i);

export const addCartItemSchema = z
  .object({
    productId: productIdSchema,
    quantity: z.number().int().positive(),
  })
  .strict();

export const updateCartItemSchema = z
  .object({ quantity: z.number().int().positive() })
  .strict();

export const cartProductIdSchema = productIdSchema;

export type AddCartItemInput = z.infer<typeof addCartItemSchema>;
