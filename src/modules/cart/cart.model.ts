import { Schema, model } from "mongoose";
import type { CartItem, ICart } from "./cart.interface.js";

const cartItemSchema = new Schema<CartItem>({
  product: { type: Schema.Types.ObjectId, ref: "Product", required: true },
  quantity: {
    type: Number,
    required: true,
    min: 1,
    validate: Number.isInteger,
  },
  unitPrice: { type: Number, required: true, min: 0 },
});

const cartSchema = new Schema<ICart>(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    shop: { type: Schema.Types.ObjectId, ref: "Shop" },
    items: { type: [cartItemSchema], default: [] },
    revision: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true },
);

cartSchema.index({ user: 1 }, { unique: true });

export const Cart = model<ICart>("Cart", cartSchema);
