import type { Types } from "mongoose";
import type { GeoJSONPoint, LocalityType } from "../../interfaces/geo-point.interface.js";

export type DayOfWeek =
  | "monday"
  | "tuesday"
  | "wednesday"
  | "thursday"
  | "friday"
  | "saturday"
  | "sunday";
export type ShopAvailability = "open" | "closed" | "temporarily_unavailable";

export interface OpeningHours {
  day: DayOfWeek;
  openTime?: string;
  closeTime?: string;
  isClosed: boolean;
}

export interface IShop {
  name: string;
  manager: Types.ObjectId;
  description?: string;
  address: string;
  city?: string;
  area?: string;
  locality: string;
  localityType: LocalityType;
  location: GeoJSONPoint;
  openingHours: OpeningHours[];
  availability: ShopAvailability;
  estimatedPreparationMinutes: number;
  minimumOrder?: number;
}
