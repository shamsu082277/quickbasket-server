import type { Types } from "mongoose";

export type PaymentMethod = "cash_on_delivery" | "card" | "mobile_banking" | "wallet" | "other";
export type PaymentStatus = "pending" | "paid" | "failed" | "cancelled" | "refunded";

export interface PaymentAttempt {
  attemptNumber: number;
  provider: string;
  sessionId: string;
  paymentIntentId?: string;
  checkoutUrl?: string;
  status: PaymentStatus;
  failureReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface IPayment {
  order: Types.ObjectId;
  customer: Types.ObjectId;
  shop: Types.ObjectId;
  amount: number;
  currency: string;
  method: PaymentMethod;
  status: PaymentStatus;
  provider?: string;
  providerReference?: string;
  providerValidationId?: string;
  redirectUrl?: string;
  attempts: PaymentAttempt[];
  processedWebhookEvents: string[];
  paidAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
}
