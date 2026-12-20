import type { Types } from "mongoose";

export type PaymentMethod = "cash_on_delivery" | "card" | "mobile_banking" | "wallet" | "other";
export type PaymentStatus = "pending" | "authorized" | "succeeded" | "failed" | "refunded";

export interface IPayment {
  order: Types.ObjectId;
  customer: Types.ObjectId;
  amount: number;
  currency: string;
  method: PaymentMethod;
  status: PaymentStatus;
  provider?: string;
  providerReference?: string;
  paidAt?: Date;
}
