import type { RequestHandler } from "express";
import { Types } from "mongoose";
import { HTTP_STATUS } from "../../constants/http-status.js";
import type { ApiResponse } from "../../interfaces/api-response.interface.js";
import type { AuthenticatedUser } from "../../interfaces/authenticated-user.interface.js";
import { AppError } from "../../utils/app-error.js";
import {
  addCartItem,
  clearCart,
  getCart,
  removeCartItem,
  updateCartItem,
  type CartResponse,
} from "./cart.service.js";
import {
  addCartItemSchema,
  cartProductIdSchema,
  updateCartItemSchema,
} from "./cart.validation.js";

const authenticatedUser = (req: Express.Request): AuthenticatedUser => {
  if (!req.authUser) {
    throw new AppError("Authentication required", HTTP_STATUS.UNAUTHORIZED);
  }
  return req.authUser;
};

const parseProductId = (id: unknown): Types.ObjectId =>
  new Types.ObjectId(cartProductIdSchema.parse(id));

const response = (cart: CartResponse): ApiResponse<CartResponse> => ({
  status: "success",
  message: "Cart loaded",
  data: cart,
});

export const getCartController: RequestHandler = async (req, res) => {
  res.status(HTTP_STATUS.OK).json(await getCart(authenticatedUser(req)._id).then(response));
};

export const addCartItemController: RequestHandler = async (req, res) => {
  const cart = await addCartItem(
    authenticatedUser(req)._id,
    addCartItemSchema.parse(req.body),
  );
  res.status(HTTP_STATUS.OK).json(response(cart));
};

export const updateCartItemController: RequestHandler = async (req, res) => {
  const { quantity } = updateCartItemSchema.parse(req.body);
  const cart = await updateCartItem(
    authenticatedUser(req)._id,
    parseProductId(req.params.productId),
    quantity,
  );
  res.status(HTTP_STATUS.OK).json(response(cart));
};

export const removeCartItemController: RequestHandler = async (req, res) => {
  const cart = await removeCartItem(
    authenticatedUser(req)._id,
    parseProductId(req.params.productId),
  );
  res.status(HTTP_STATUS.OK).json(response(cart));
};

export const clearCartController: RequestHandler = async (req, res) => {
  const cart = await clearCart(authenticatedUser(req)._id);
  res.status(HTTP_STATUS.OK).json(response(cart));
};
