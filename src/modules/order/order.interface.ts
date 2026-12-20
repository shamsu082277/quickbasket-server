import type { Types } from "mongoose";
import type { AddressSnapshot } from "../address/address.interface.js";

export type OrderStatus =
  | "pending"
  | "confirmed"
  | "preparing"
  | "ready"
  | "out_for_delivery"
  | "delivered"
  | "cancelled";

export interface OrderItem {
  product: Types.ObjectId;
  name: string;
  unit: string;
  quantity: number;
  unitPrice: number;
}

export interface IOrder {
  customer: Types.ObjectId;
  shop: Types.ObjectId;
  address: Types.ObjectId;
  deliveryAddress: AddressSnapshot;
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  discount: number;
  total: number;
  status: OrderStatus;
}
