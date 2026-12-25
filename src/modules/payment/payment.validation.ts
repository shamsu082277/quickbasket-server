import { z } from "zod";

const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i);

export const initiatePaymentSchema = z.object({}).strict();

export const paymentCallbackSchema = z.object({
  val_id: z.string().trim().min(1).max(200).optional(),
  tran_id: z.string().trim().min(1).max(200),
});

export const verifyPaymentSchema = z.object({
  val_id: z.string().trim().min(1).max(200),
}).strict();

export const paymentCallbackOutcomeSchema = z.enum(["success", "failure", "cancel", "ipn"]);

export const paymentIdSchema = objectIdSchema;
export const paymentHistoryQuerySchema = z
  .object({
    status: z.enum(["pending", "paid", "failed", "cancelled", "refunded"]).optional(),
    page: z.coerce.number().int().positive().default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

export type PaymentHistoryQuery = z.infer<typeof paymentHistoryQuerySchema>;
