import { z } from "zod";

const analyticsQuerySchema = z
  .object({
    from: z.string().datetime({ offset: true }).optional(),
    to: z.string().datetime({ offset: true }).optional(),
    page: z.coerce.number().int().positive().default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict()
  .refine(
    ({ from, to }) => !from || !to || new Date(from).getTime() <= new Date(to).getTime(),
    { message: "'from' must be earlier than or equal to 'to'", path: ["from"] },
  );

export const analyticsShopIdSchema = z.string().regex(/^[a-f\d]{24}$/i);
export { analyticsQuerySchema };
export type AnalyticsQuery = z.infer<typeof analyticsQuerySchema>;
