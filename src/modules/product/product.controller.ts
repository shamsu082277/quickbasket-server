import type { RequestHandler } from "express";
import { Types } from "mongoose";
import { HTTP_STATUS } from "../../constants/http-status.js";
import type { ApiResponse } from "../../interfaces/api-response.interface.js";
import type { AuthenticatedUser } from "../../interfaces/authenticated-user.interface.js";
import { AppError } from "../../utils/app-error.js";
import type { ProductPagination, ProductResponse } from "./product.interface.js";
import {
  browseProducts,
  createProduct,
  deleteProduct,
  getManagedProducts,
  getProduct,
  getProductsByShop,
  updateProduct,
  updateProductStock,
} from "./product.service.js";
import {
  createProductSchema,
  productIdSchema,
  productQuerySchema,
  updateProductSchema,
  updateStockSchema,
} from "./product.validation.js";

const authenticatedUser = (req: Express.Request): AuthenticatedUser => {
  if (!req.authUser) {
    throw new AppError("Authentication required", HTTP_STATUS.UNAUTHORIZED);
  }
  return req.authUser;
};

const parseId = (id: unknown): Types.ObjectId =>
  new Types.ObjectId(productIdSchema.parse(id));

export const getProductsController: RequestHandler = async (req, res) => {
  const result = await browseProducts(productQuerySchema.parse(req.query));
  const response: ApiResponse<ProductPagination<ProductResponse>> = {
    status: "success",
    message: "Products loaded",
    data: result,
  };
  res.status(HTTP_STATUS.OK).json(response);
};

export const getShopProductsController: RequestHandler = async (req, res) => {
  const result = await getProductsByShop(
    parseId(req.params.shopId),
    productQuerySchema.parse(req.query),
  );
  const response: ApiResponse<ProductPagination<ProductResponse>> = {
    status: "success",
    message: "Shop products loaded",
    data: result,
  };
  res.status(HTTP_STATUS.OK).json(response);
};

export const getManagedProductsController: RequestHandler = async (req, res) => {
  const result = await getManagedProducts(
    parseId(req.params.shopId),
    authenticatedUser(req),
    productQuerySchema.parse(req.query),
  );
  const response: ApiResponse<ProductPagination<ProductResponse>> = {
    status: "success",
    message: "Managed products loaded",
    data: result,
  };
  res.status(HTTP_STATUS.OK).json(response);
};

export const getProductController: RequestHandler = async (req, res) => {
  const product = await getProduct(parseId(req.params.productId));
  const response: ApiResponse<ProductResponse> = {
    status: "success",
    message: "Product loaded",
    data: product,
  };
  res.status(HTTP_STATUS.OK).json(response);
};

export const createProductController: RequestHandler = async (req, res) => {
  const product = await createProduct(
    parseId(req.params.shopId),
    authenticatedUser(req),
    createProductSchema.parse(req.body),
  );
  const response: ApiResponse<ProductResponse> = {
    status: "success",
    message: "Product created",
    data: product,
  };
  res.status(HTTP_STATUS.CREATED).json(response);
};

export const updateProductController: RequestHandler = async (req, res) => {
  const product = await updateProduct(
    parseId(req.params.productId),
    authenticatedUser(req),
    updateProductSchema.parse(req.body),
  );
  const response: ApiResponse<ProductResponse> = {
    status: "success",
    message: "Product updated",
    data: product,
  };
  res.status(HTTP_STATUS.OK).json(response);
};

export const updateStockController: RequestHandler = async (req, res) => {
  const { stockQuantity } = updateStockSchema.parse(req.body);
  const product = await updateProductStock(
    parseId(req.params.productId),
    authenticatedUser(req),
    stockQuantity,
  );
  const response: ApiResponse<ProductResponse> = {
    status: "success",
    message: "Product stock updated",
    data: product,
  };
  res.status(HTTP_STATUS.OK).json(response);
};

export const deleteProductController: RequestHandler = async (req, res) => {
  const result = await deleteProduct(parseId(req.params.productId), authenticatedUser(req));
  const response: ApiResponse<typeof result> = {
    status: "success",
    message: "Product deactivated",
    data: result,
  };
  res.status(HTTP_STATUS.OK).json(response);
};
