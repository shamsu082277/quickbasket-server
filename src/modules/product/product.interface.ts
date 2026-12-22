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
  salesCount: number;
}

export type ProductSort =
  | "recommended"
  | "newest"
  | "price_asc"
  | "price_desc"
  | "name_asc"
  | "name_desc"
  | "popularity";
export type ProductAvailabilityFilter = "available" | "unavailable" | "all";

export interface ProductResponse extends Omit<IProduct, "shop" | "category"> {
  id: string;
  shop: {
    id: string;
    name: string;
    availability: string;
  };
  category: {
    id: string;
    name: string;
    slug: string;
  };
}

export interface ProductPagination<T> {
  products: T[];
  pagination: {
    currentPage: number;
    totalPages: number;
    totalProducts: number;
    pageSize: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
}
