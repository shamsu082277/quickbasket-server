import { Schema, model } from "mongoose";
import { geoPointSchema } from "../../utils/geo-point.schema.js";
import type { IShop, OpeningHours } from "./shop.interface.js";

const openingHoursSchema = new Schema<OpeningHours>(
  {
    day: {
      type: String,
      enum: ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"],
      required: true,
    },
    openTime: { type: String, match: /^(?:[01]\d|2[0-3]):[0-5]\d$/ },
    closeTime: { type: String, match: /^(?:[01]\d|2[0-3]):[0-5]\d$/ },
    isClosed: { type: Boolean, default: false },
  },
  { _id: false },
);

openingHoursSchema.pre("validate", function () {
  if (!this.isClosed && (!this.openTime || !this.closeTime)) {
    this.invalidate("openTime", "Opening and closing times are required on open days");
  }
});

const shopSchema = new Schema<IShop>(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 150 },
    image: { type: String, trim: true, maxlength: 2048 },
    manager: { type: Schema.Types.ObjectId, ref: "User", required: true },
    description: { type: String, trim: true, maxlength: 2000 },
    address: { type: String, required: true, trim: true, maxlength: 500 },
    city: { type: String, trim: true, maxlength: 100 },
    area: { type: String, trim: true, maxlength: 100 },
    locality: { type: String, required: true, trim: true, maxlength: 100 },
    localityType: {
      type: String,
      enum: ["city", "town", "village", "rural"],
      required: true,
    },
    location: { type: geoPointSchema, required: true },
    openingHours: { type: [openingHoursSchema], default: [] },
    availability: {
      type: String,
      enum: ["open", "closed", "temporarily_unavailable"],
      default: "closed",
      required: true,
    },
    estimatedPreparationMinutes: {
      type: Number,
      min: 0,
      required: true,
      validate: Number.isInteger,
    },
    minimumOrder: { type: Number, min: 0 },
  },
  { timestamps: true },
);

shopSchema.index({ location: "2dsphere" });
shopSchema.index({ manager: 1 });
shopSchema.index({ city: 1, area: 1, availability: 1 });

export const Shop = model<IShop>("Shop", shopSchema);
