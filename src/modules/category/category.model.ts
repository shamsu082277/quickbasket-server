import { Schema, model } from "mongoose";
import type { ICategory } from "./category.interface.js";

const categorySchema = new Schema<ICategory>(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    slug: { type: String, required: true, trim: true, lowercase: true, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 1000 },
    image: { type: String, trim: true },
    shop: { type: Schema.Types.ObjectId, ref: "Shop" },
    parent: { type: Schema.Types.ObjectId, ref: "Category" },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);

categorySchema.index({ shop: 1, slug: 1 }, { unique: true });
categorySchema.index({ parent: 1, isActive: 1 });

export const Category = model<ICategory>("Category", categorySchema);
