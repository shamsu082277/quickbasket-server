import type { RequestHandler } from "express";
import mongoose, { Types } from "mongoose";
import { HTTP_STATUS } from "../constants/http-status.js";
import type { AuthenticatedUser } from "../interfaces/authenticated-user.interface.js";
import { Cart } from "../modules/cart/cart.model.js";
import { Order } from "../modules/order/order.model.js";
import { Product } from "../modules/product/product.model.js";
import { Shop } from "../modules/shop/shop.model.js";
import { AppError } from "../utils/app-error.js";

const getAuthenticatedUser = (user: AuthenticatedUser | undefined): AuthenticatedUser => {
  if (!user) {
    throw new AppError("Authentication required", HTTP_STATUS.UNAUTHORIZED);
  }
  return user;
};

export const requireShopAccess: RequestHandler = async (req, _res, next) => {
  const user = getAuthenticatedUser(req.authUser);
  if (user.role === "admin") {
    next();
    return;
  }
  if (user.role !== "manager") {
    throw new AppError("Insufficient permissions", HTTP_STATUS.FORBIDDEN);
  }

  const shopId = req.params.shopId;
  if (typeof shopId !== "string" || !mongoose.isValidObjectId(shopId)) {
    throw new AppError("Shop not found", HTTP_STATUS.NOT_FOUND);
  }
  const ownsShop = await Shop.exists({ _id: shopId, manager: user._id });
  if (!ownsShop) {
    throw new AppError("Shop not found", HTTP_STATUS.NOT_FOUND);
  }
  next();
};

const requireOwnedResource = (
  paramName: string,
  findOwned: (id: Types.ObjectId, userId: Types.ObjectId) => Promise<boolean>,
): RequestHandler => async (req, _res, next) => {
  const user = getAuthenticatedUser(req.authUser);
  if (user.role === "admin") {
    next();
    return;
  }
  if (user.role !== "customer") {
    throw new AppError("Insufficient permissions", HTTP_STATUS.FORBIDDEN);
  }

  const id = req.params[paramName];
  if (typeof id !== "string" || !mongoose.isValidObjectId(id)) {
    throw new AppError("Resource not found", HTTP_STATUS.NOT_FOUND);
  }
  const ownsResource = await findOwned(new Types.ObjectId(id), user._id);
  if (!ownsResource) {
    throw new AppError("Resource not found", HTTP_STATUS.NOT_FOUND);
  }
  next();
};

export const requireCartOwner = requireOwnedResource("cartId", async (id, userId) =>
  Boolean(await Cart.exists({ _id: id, user: userId })),
);

export const requireOrderOwner = requireOwnedResource("orderId", async (id, userId) =>
  Boolean(await Order.exists({ _id: id, customer: userId })),
);

export const requireOrderAccess: RequestHandler = async (req, _res, next) => {
  const user = getAuthenticatedUser(req.authUser);
  if (user.role === "admin") {
    next();
    return;
  }
  const orderId = req.params.orderId;
  if (typeof orderId !== "string" || !mongoose.isValidObjectId(orderId)) {
    throw new AppError("Order not found", HTTP_STATUS.NOT_FOUND);
  }

  const order = await Order.findById(orderId).select("customer shop");
  if (!order) {
    throw new AppError("Order not found", HTTP_STATUS.NOT_FOUND);
  }

  if (
    user.role === "customer" &&
    order.customer.equals(user._id)
  ) {
    next();
    return;
  }
  if (
    user.role === "manager" &&
    (await Shop.exists({ _id: order.shop, manager: user._id }))
  ) {
    next();
    return;
  }
  throw new AppError("Order not found", HTTP_STATUS.NOT_FOUND);
};

export const requireProductShopAccess: RequestHandler = async (req, _res, next) => {
  const user = getAuthenticatedUser(req.authUser);
  if (user.role === "admin") {
    next();
    return;
  }
  if (user.role !== "manager") {
    throw new AppError("Insufficient permissions", HTTP_STATUS.FORBIDDEN);
  }

  const productId = req.params.productId;
  if (typeof productId !== "string" || !mongoose.isValidObjectId(productId)) {
    throw new AppError("Product not found", HTTP_STATUS.NOT_FOUND);
  }
  const product = await Product.findById(productId).select("shop");
  if (!product || !(await Shop.exists({ _id: product.shop, manager: user._id }))) {
    throw new AppError("Product not found", HTTP_STATUS.NOT_FOUND);
  }
  next();
};
