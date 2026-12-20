import type { RequestHandler } from "express";
import { Types } from "mongoose";
import { HTTP_STATUS } from "../../constants/http-status.js";
import type { ApiResponse } from "../../interfaces/api-response.interface.js";
import type { AuthenticatedUser } from "../../interfaces/authenticated-user.interface.js";
import { AppError } from "../../utils/app-error.js";
import {
  getAdminDashboard,
  getCustomerDashboard,
  getManagerDashboard,
  type DashboardResponse,
} from "./analytics.service.js";
import { analyticsQuerySchema, analyticsShopIdSchema } from "./analytics.validation.js";

const authenticatedUser = (req: Express.Request): AuthenticatedUser => {
  if (!req.authUser) {
    throw new AppError("Authentication required", HTTP_STATUS.UNAUTHORIZED);
  }
  return req.authUser;
};

export const getAdminDashboardController: RequestHandler = async (req, res) => {
  const dashboard = await getAdminDashboard(analyticsQuerySchema.parse(req.query));
  const response: ApiResponse<DashboardResponse> = {
    status: "success",
    message: "Admin dashboard loaded",
    data: dashboard,
  };
  res.status(HTTP_STATUS.OK).json(response);
};

export const getManagerDashboardController: RequestHandler = async (req, res) => {
  const shopId = new Types.ObjectId(analyticsShopIdSchema.parse(req.params.shopId));
  const dashboard = await getManagerDashboard(shopId, analyticsQuerySchema.parse(req.query));
  const response: ApiResponse<DashboardResponse> = {
    status: "success",
    message: "Shop dashboard loaded",
    data: dashboard,
  };
  res.status(HTTP_STATUS.OK).json(response);
};

export const getCustomerDashboardController: RequestHandler = async (req, res) => {
  const dashboard = await getCustomerDashboard(
    authenticatedUser(req)._id,
    analyticsQuerySchema.parse(req.query),
  );
  const response: ApiResponse<DashboardResponse> = {
    status: "success",
    message: "Customer dashboard loaded",
    data: dashboard,
  };
  res.status(HTTP_STATUS.OK).json(response);
};
