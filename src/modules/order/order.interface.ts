import type { Types } from "mongoose";
import type { AddressSnapshot } from "../address/address.interface.js";
import type { PaymentMethod, PaymentStatus } from "../payment/payment.interface.js";

export type OrderStatus =
  | "pending"
  | "confirmed"
  | "processing"
  | "ready_for_delivery"
  | "out_for_delivery"
  | "delivered"
  | "cancelled";

export interface OrderItem {
  product: Types.ObjectId;
  name: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  regularUnitPrice: number;
}

export interface IOrder {
  orderNumber: string;
  idempotencyKey: string;
  customer: Types.ObjectId;
  shop: Types.ObjectId;
  address: Types.ObjectId;
  contactNumber: string;
  deliveryAddress: AddressSnapshot;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  discount: number;
  total: number;
  status: OrderStatus;
  inventoryDeducted: boolean;
  inventoryRestored: boolean;
  createdAt?: Date;
}

export interface OrderResponse {
  id: string;
  orderNumber: string;
  customerId: string;
  shopId: string;
  addressId: string;
  contactNumber: string;
  deliveryAddress: AddressSnapshot;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  items: Array<{
    productId: string;
    name: string;
    unit: string;
    quantity: number;
    unitPrice: number;
    regularUnitPrice: number;
  }>;
  subtotal: number;
  deliveryFee: number;
  discount: number;
  total: number;
  status: OrderStatus;
  createdAt: string;
}
