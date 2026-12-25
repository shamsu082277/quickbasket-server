import { Schema, model } from "mongoose";
import type { AddressSnapshot } from "../address/address.interface.js";
import type { IOrder, OrderItem } from "./order.interface.js";

const deliveryAddressSchema = new Schema<AddressSnapshot>(
  {
    recipientName: { type: String, required: true, trim: true, maxlength: 100 },
    phone: { type: String, required: true, trim: true, maxlength: 30 },
    streetAddress: { type: String, required: true, trim: true, maxlength: 500 },
    locality: { type: String, required: true, trim: true, maxlength: 100 },
    localityType: {
      type: String,
      enum: ["city", "town", "village", "rural"],
      required: true,
    },
    city: { type: String, trim: true, maxlength: 100 },
    area: { type: String, trim: true, maxlength: 100 },
    postalCode: { type: String, trim: true, maxlength: 20 },
  },
  { _id: false },
);

const orderItemSchema = new Schema<OrderItem>({
  product: { type: Schema.Types.ObjectId, ref: "Product", required: true },
  name: { type: String, required: true, trim: true, maxlength: 150 },
  unit: { type: String, required: true, trim: true, maxlength: 30 },
  quantity: {
    type: Number,
    required: true,
    min: 1,
    validate: Number.isInteger,
  },
  unitPrice: { type: Number, required: true, min: 0 },
  regularUnitPrice: { type: Number, required: true, min: 0 },
});

const orderSchema = new Schema<IOrder>(
  {
    orderNumber: { type: String, required: true, trim: true },
    idempotencyKey: { type: String, required: true, trim: true },
    customer: { type: Schema.Types.ObjectId, ref: "User", required: true },
    shop: { type: Schema.Types.ObjectId, ref: "Shop", required: true },
    address: { type: Schema.Types.ObjectId, ref: "Address", required: true },
    contactNumber: { type: String, required: true, trim: true, maxlength: 30 },
    deliveryAddress: { type: deliveryAddressSchema, required: true },
    paymentMethod: {
      type: String,
      enum: ["cash_on_delivery", "card", "mobile_banking", "wallet", "other"],
      required: true,
    },
    paymentStatus: {
      type: String,
      enum: ["pending", "paid", "failed", "cancelled", "refunded"],
      default: "pending",
      required: true,
    },
    items: {
      type: [orderItemSchema],
      required: true,
      validate: {
        validator: (items: OrderItem[]) => items.length > 0,
        message: "An order must contain at least one item",
      },
    },
    subtotal: { type: Number, required: true, min: 0 },
    deliveryFee: { type: Number, default: 0, min: 0 },
    discount: { type: Number, default: 0, min: 0 },
    total: { type: Number, required: true, min: 0 },
    status: {
      type: String,
      enum: [
        "pending",
        "confirmed",
        "processing",
        "ready_for_delivery",
        "out_for_delivery",
        "delivered",
        "cancelled",
      ],
      default: "pending",
      required: true,
    },
    inventoryDeducted: { type: Boolean, default: false },
    inventoryRestored: { type: Boolean, default: false },
  },
  { timestamps: true },
);

orderSchema.index({ orderNumber: 1 }, { unique: true });
orderSchema.index({ customer: 1, idempotencyKey: 1 }, { unique: true });
orderSchema.index({ customer: 1, createdAt: -1 });
orderSchema.index({ shop: 1, status: 1, createdAt: -1 });

export const Order = model<IOrder>("Order", orderSchema);
