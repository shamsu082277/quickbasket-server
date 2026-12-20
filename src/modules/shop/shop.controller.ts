import type { RequestHandler } from "express";
import { Types } from "mongoose";
import { HTTP_STATUS } from "../../constants/http-status.js";
import type { ApiResponse } from "../../interfaces/api-response.interface.js";
import type { AuthenticatedUser } from "../../interfaces/authenticated-user.interface.js";
import { AppError } from "../../utils/app-error.js";
import {
  assignShopManager,
  createShop,
  discoverShops,
  getAllShops,
  getManagedShops,
  getShop,
  updateShop,
  updateShopAvailability,
  updateShopLocation,
} from "./shop.service.js";
import type { ShopDiscoveryResponse, ShopResponse } from "./shop.interface.js";
import {
  assignShopManagerSchema,
  createShopSchema,
  nearbyShopsSchema,
  shopIdSchema,
  updateShopAvailabilitySchema,
  updateShopLocationSchema,
  updateShopSchema,
} from "./shop.validation.js";

const authenticatedUser = (req: Express.Request): AuthenticatedUser => {
  if (!req.authUser) {
    throw new AppError("Authentication required", HTTP_STATUS.UNAUTHORIZED);
  }
  return req.authUser;
};

const parseShopId = (value: unknown): Types.ObjectId =>
  new Types.ObjectId(shopIdSchema.parse(value));

const shopResponse = (message: string, shop: ShopResponse): ApiResponse<ShopResponse> => ({
  status: "success",
  message,
  data: shop,
});

export const createShopController: RequestHandler = async (req, res) => {
  const input = createShopSchema.parse(req.body);
  const shop = await createShop(input, authenticatedUser(req));
  res.status(HTTP_STATUS.CREATED).json(shopResponse("Shop registered", shop));
};

export const getShopController: RequestHandler = async (req, res) => {
  const shop = await getShop(parseShopId(req.params.shopId));
  res.status(HTTP_STATUS.OK).json(shopResponse("Shop loaded", shop));
};

export const updateShopController: RequestHandler = async (req, res) => {
  const shop = await updateShop(
    parseShopId(req.params.shopId),
    authenticatedUser(req),
    updateShopSchema.parse(req.body),
  );
  res.status(HTTP_STATUS.OK).json(shopResponse("Shop updated", shop));
};

export const updateShopLocationController: RequestHandler = async (req, res) => {
  const { location } = updateShopLocationSchema.parse(req.body);
  const shop = await updateShopLocation(
    parseShopId(req.params.shopId),
    authenticatedUser(req),
    location,
  );
  res.status(HTTP_STATUS.OK).json(shopResponse("Shop coordinates updated", shop));
};

export const updateShopAvailabilityController: RequestHandler = async (req, res) => {
  const { availability } = updateShopAvailabilitySchema.parse(req.body);
  const shop = await updateShopAvailability(
    parseShopId(req.params.shopId),
    authenticatedUser(req),
    availability,
  );
  res.status(HTTP_STATUS.OK).json(shopResponse("Shop availability updated", shop));
};

export const assignShopManagerController: RequestHandler = async (req, res) => {
  const { managerId } = assignShopManagerSchema.parse(req.body);
  const shop = await assignShopManager(
    parseShopId(req.params.shopId),
    new Types.ObjectId(managerId),
  );
  res.status(HTTP_STATUS.OK).json(shopResponse("Shop manager assigned", shop));
};

export const discoverShopsController: RequestHandler = async (req, res) => {
  const results: ShopDiscoveryResponse = await discoverShops(
    nearbyShopsSchema.parse(req.query),
  );
  const response: ApiResponse<ShopDiscoveryResponse> = {
    status: "success",
    message: "Nearby shop discovery complete",
    data: results,
  };
  res.status(HTTP_STATUS.OK).json(response);
};

export const getManagedShopsController: RequestHandler = async (req, res) => {
  const shops = await getManagedShops(authenticatedUser(req)._id);
  const response: ApiResponse<ShopResponse[]> = {
    status: "success",
    message: "Managed shops loaded",
    data: shops,
  };

  res.status(HTTP_STATUS.OK).json(response);
};

export const getAllShopsController: RequestHandler = async (_req, res) => {
  const shops = await getAllShops();
  const response: ApiResponse<ShopResponse[]> = {
    status: "success",
    message: "Shops loaded",
    data: shops,
  };
  res.status(HTTP_STATUS.OK).json(response);
};
