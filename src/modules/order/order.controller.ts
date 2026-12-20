import type { RequestHandler } from "express";
import { Types } from "mongoose";
import { HTTP_STATUS } from "../../constants/http-status.js";
import type { ApiResponse } from "../../interfaces/api-response.interface.js";
import type { AuthenticatedUser } from "../../interfaces/authenticated-user.interface.js";
import { AppError } from "../../utils/app-error.js";
import {
  cancelOrder,
  checkout,
  getAdminOrders,
  getCustomerOrders,
  getOrder,
  getShopOrders,
  updateOrderStatus,
  type OrderPagination,
} from "./order.service.js";
import type { OrderResponse } from "./order.interface.js";
import {
  checkoutSchema,
  orderIdSchema,
  orderListQuerySchema,
  updateOrderStatusSchema,
} from "./order.validation.js";

const authenticatedUser = (req: Express.Request): AuthenticatedUser => {
  if (!req.authUser) {
    throw new AppError("Authentication required", HTTP_STATUS.UNAUTHORIZED);
  }
  return req.authUser;
};

const parseId = (id: unknown): Types.ObjectId => new Types.ObjectId(orderIdSchema.parse(id));

export const checkoutController: RequestHandler = async (req, res) => {
  const result = await checkout(authenticatedUser(req)._id, checkoutSchema.parse(req.body));
  const response: ApiResponse<typeof result> = {
    status: "success",
    message: "Order placed",
    data: result,
  };
  res.status(HTTP_STATUS.CREATED).json(response);
};

export const getCustomerOrdersController: RequestHandler = async (req, res) => {
  const orders = await getCustomerOrders(
    authenticatedUser(req)._id,
    orderListQuerySchema.parse(req.query),
  );
  const response: ApiResponse<OrderPagination> = {
    status: "success",
    message: "Order history loaded",
    data: orders,
  };
  res.status(HTTP_STATUS.OK).json(response);
};

export const getShopOrdersController: RequestHandler = async (req, res) => {
  const orders = await getShopOrders(
    parseId(req.params.shopId),
    authenticatedUser(req),
    orderListQuerySchema.parse(req.query),
  );
  const response: ApiResponse<OrderPagination> = {
    status: "success",
    message: "Shop orders loaded",
    data: orders,
  };
  res.status(HTTP_STATUS.OK).json(response);
};

export const getAdminOrdersController: RequestHandler = async (req, res) => {
  const orders = await getAdminOrders(orderListQuerySchema.parse(req.query));
  const response: ApiResponse<OrderPagination> = {
    status: "success",
    message: "Orders loaded",
    data: orders,
  };
  res.status(HTTP_STATUS.OK).json(response);
};

export const getOrderController: RequestHandler = async (req, res) => {
  const order = await getOrder(parseId(req.params.orderId), authenticatedUser(req));
  const response: ApiResponse<OrderResponse> = {
    status: "success",
    message: "Order loaded",
    data: order,
  };
  res.status(HTTP_STATUS.OK).json(response);
};

export const cancelOrderController: RequestHandler = async (req, res) => {
  const order = await cancelOrder(parseId(req.params.orderId), authenticatedUser(req));
  const response: ApiResponse<OrderResponse> = {
    status: "success",
    message: "Order cancelled",
    data: order,
  };
  res.status(HTTP_STATUS.OK).json(response);
};

export const updateOrderStatusController: RequestHandler = async (req, res) => {
  const { status } = updateOrderStatusSchema.parse(req.body);
  const order = await updateOrderStatus(
    parseId(req.params.orderId),
    authenticatedUser(req),
    status,
  );
  const response: ApiResponse<OrderResponse> = {
    status: "success",
    message: "Order status updated",
    data: order,
  };
  res.status(HTTP_STATUS.OK).json(response);
};
