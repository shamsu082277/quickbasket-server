import { z } from "zod";

export const assistantRequestSchema = z
  .object({
    message: z.string().trim().min(2).max(1000),
  })
  .strict();

export const assistantResultSchema = z
  .object({
    message: z.string().trim().min(1).max(1000),
    recommendedProductIds: z.array(z.string().regex(/^[a-f\d]{24}$/i)).max(10),
  })
  .strict();
