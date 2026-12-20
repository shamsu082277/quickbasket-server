import type { Types } from "mongoose";
import type { GeoJSONPoint, LocalityType } from "../../interfaces/geo-point.interface.js";

export interface AddressSnapshot {
  recipientName: string;
  phone: string;
  streetAddress: string;
  locality: string;
  localityType: LocalityType;
  city?: string;
  area?: string;
  postalCode?: string;
}

export interface IAddress extends AddressSnapshot {
  user: Types.ObjectId;
  label: string;
  location?: GeoJSONPoint;
  isDefault: boolean;
}
