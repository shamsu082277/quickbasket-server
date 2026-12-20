import type { Types } from "mongoose";

export interface IProduct {
  shop: Types.ObjectId;
  category: Types.ObjectId;
  name: string;
  description?: string;
  price: number;
  discountedPrice?: number;
  unit: string;
  stockQuantity: number;
  image?: string;
  isAvailable: boolean;
}
