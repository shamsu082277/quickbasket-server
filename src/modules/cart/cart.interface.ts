import type { Types } from "mongoose";

export interface CartItem {
  product: Types.ObjectId;
  quantity: number;
  unitPrice: number;
}

export interface ICart {
  user: Types.ObjectId;
  shop?: Types.ObjectId;
  items: CartItem[];
  revision: number;
}
