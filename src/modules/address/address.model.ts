import { Schema, model } from "mongoose";
import { geoPointSchema } from "../../utils/geo-point.schema.js";
import type { IAddress } from "./address.interface.js";

const addressSchema = new Schema<IAddress>(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    label: { type: String, required: true, trim: true, maxlength: 50 },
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
    location: { type: geoPointSchema, default: undefined },
    isDefault: { type: Boolean, default: false },
  },
  { timestamps: true },
);

addressSchema.index(
  { user: 1 },
  { unique: true, partialFilterExpression: { isDefault: true } },
);

export const Address = model<IAddress>("Address", addressSchema);
