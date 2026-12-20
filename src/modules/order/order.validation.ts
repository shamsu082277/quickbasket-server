import { z } from "zod";

const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i);
const paymentMethodSchema = z.enum([
  "cash_on_delivery",
  "card",
  "mobile_banking",
  "wallet",
  "other",
]);
const orderStatusSchema = z.enum([
  "pending",
  "confirmed",
  "processing",
  "ready_for_delivery",
  "out_for_delivery",
  "delivered",
  "cancelled",
]);

export const checkoutSchema = z
  .object({
    addressId: objectIdSchema,
    contactNumber: z.string().trim().min(6).max(30),
    paymentMethod: paymentMethodSchema,
    idempotencyKey: z.string().uuid(),
  })
  .strict();

export const updateOrderStatusSchema = z
  .object({ status: orderStatusSchema })
  .strict();

export const orderListQuerySchema = z
  .object({
    status: orderStatusSchema.optional(),
    page: z.coerce.number().int().positive().default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

export const orderIdSchema = objectIdSchema;

export type CheckoutInput = z.infer<typeof checkoutSchema>;
export type OrderListQuery = z.infer<typeof orderListQuerySchema>;
