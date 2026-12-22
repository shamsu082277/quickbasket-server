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
  image?: string;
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

export interface ShopResponse extends Omit<IShop, "manager"> {
  id: string;
}

export interface ShopDiscoveryItem extends ShopResponse {
  distanceKm: number;
  estimatedPreparationMinutes: number;
  estimatedTravelMinutes: number;
  estimatedDeliveryMinutes: number;
  eligible: boolean;
}

export interface ShopDiscoveryResponse {
  searchRadiusKm: number;
  requestedAvailability: ShopAvailability;
  shops: ShopDiscoveryItem[];
  eligibleShops: ShopDiscoveryItem[];
  alternatives: ShopDiscoveryItem[];
  deliveryEstimate: {
    targetMinutes: number;
    guaranteed: false;
    assumptions: {
      averageTravelSpeedKmh: number;
      routeDistanceFactor: number;
      minimumPreparationMinutes: number;
      preparationBufferMinutes: number;
    };
    method: string;
  };
}
