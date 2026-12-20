import { Schema, model } from "mongoose";
import type { IProduct } from "./product.interface.js";

const productSchema = new Schema<IProduct>(
  {
    shop: { type: Schema.Types.ObjectId, ref: "Shop", required: true },
    category: { type: Schema.Types.ObjectId, ref: "Category", required: true },
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 150 },
    description: { type: String, trim: true, maxlength: 3000 },
    price: { type: Number, required: true, min: 0 },
    discountedPrice: { type: Number, min: 0 },
    unit: { type: String, required: true, trim: true, maxlength: 30 },
    stockQuantity: { type: Number, required: true, min: 0, validate: Number.isInteger },
    image: { type: String, trim: true },
    isAvailable: { type: Boolean, default: true },
    salesCount: { type: Number, min: 0, default: 0, validate: Number.isInteger },
  },
  { timestamps: true },
);

productSchema.pre("validate", function () {
  if (this.discountedPrice !== undefined && this.discountedPrice > this.price) {
    this.invalidate("discountedPrice", "Discounted price cannot exceed the regular price");
  }
});

productSchema.index({ shop: 1, category: 1, isAvailable: 1, stockQuantity: 1 });
productSchema.index({ isAvailable: 1, price: 1, createdAt: -1 });
productSchema.index({ salesCount: -1, createdAt: -1 });
productSchema.index({ name: "text", description: "text" });

export const Product = model<IProduct>("Product", productSchema);
