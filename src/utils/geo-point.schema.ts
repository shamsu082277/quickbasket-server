import { Schema } from "mongoose";
import type { GeoJSONPoint } from "../interfaces/geo-point.interface.js";

export const geoPointSchema = new Schema<GeoJSONPoint>(
  {
    type: { type: String, enum: ["Point"], required: true, default: "Point" },
    coordinates: {
      type: [Number],
      required: true,
      validate: {
        validator: (coordinates: number[]) =>
          coordinates.length === 2 &&
          coordinates.every(
            (coordinate, index) =>
              Number.isFinite(coordinate) &&
              coordinate >= (index === 0 ? -180 : -90) &&
              coordinate <= (index === 0 ? 180 : 90),
          ),
        message: "Coordinates must be [longitude, latitude] within valid ranges",
      },
    },
  },
  { _id: false },
);
