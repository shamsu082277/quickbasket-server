import { Schema, model } from "mongoose";
import type { IPayment, PaymentAttempt } from "./payment.interface.js";

const paymentAttemptSchema = new Schema<PaymentAttempt>(
  {
    attemptNumber: { type: Number, required: true, min: 1 },
    provider: { type: String, required: true, trim: true, maxlength: 100 },
    sessionId: { type: String, required: true, trim: true, maxlength: 200 },
    paymentIntentId: { type: String, trim: true, maxlength: 200 },
    checkoutUrl: { type: String, trim: true, maxlength: 2048 },
    status: {
      type: String,
      enum: ["pending", "paid", "failed", "cancelled", "refunded"],
      default: "pending",
      required: true,
    },
    failureReason: { type: String, trim: true, maxlength: 500 },
    createdAt: { type: Date, default: () => new Date(), required: true },
    updatedAt: { type: Date, default: () => new Date(), required: true },
  },
  { _id: false },
);

const paymentSchema = new Schema<IPayment>(
  {
    order: { type: Schema.Types.ObjectId, ref: "Order", required: true },
    customer: { type: Schema.Types.ObjectId, ref: "User", required: true },
    shop: { type: Schema.Types.ObjectId, ref: "Shop", required: true },
    amount: { type: Number, required: true, min: 0 },
    currency: {
      type: String,
      required: true,
      uppercase: true,
      minlength: 3,
      maxlength: 3,
      match: /^[A-Z]{3}$/,
    },
    method: {
      type: String,
      enum: ["cash_on_delivery", "card", "mobile_banking", "wallet", "other"],
      required: true,
    },
    status: {
      type: String,
      enum: ["pending", "paid", "failed", "cancelled", "refunded"],
      default: "pending",
      required: true,
    },
    provider: { type: String, trim: true, maxlength: 100 },
    providerReference: { type: String, trim: true, maxlength: 200 },
    providerValidationId: { type: String, trim: true, maxlength: 200 },
    redirectUrl: { type: String, trim: true, maxlength: 2048 },
    attempts: { type: [paymentAttemptSchema], default: [] },
    processedWebhookEvents: { type: [String], default: [] },
    paidAt: { type: Date },
  },
  { timestamps: true },
);

paymentSchema.index({ order: 1 }, { unique: true });
paymentSchema.index({ customer: 1, createdAt: -1 });
paymentSchema.index({ shop: 1, status: 1, createdAt: -1 });
paymentSchema.index({ status: 1, createdAt: -1 });
paymentSchema.index(
  { provider: 1, providerReference: 1 },
  {
    unique: true,
    partialFilterExpression: { providerReference: { $exists: true } },
  },
);
paymentSchema.index({ "attempts.sessionId": 1 });
paymentSchema.index({ providerValidationId: 1 });

export const Payment = model<IPayment>("Payment", paymentSchema);
