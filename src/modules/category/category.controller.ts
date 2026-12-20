import type { RequestHandler } from "express";
import { Types } from "mongoose";
import { HTTP_STATUS } from "../../constants/http-status.js";
import type { ApiResponse } from "../../interfaces/api-response.interface.js";
import { AppError } from "../../utils/app-error.js";
import {
  createCategory,
  deactivateCategory,
  getCategories,
  updateCategory,
  type CategoryResponse,
} from "./category.service.js";
import { categoryIdSchema, createCategorySchema, updateCategorySchema } from "./category.validation.js";

export const getCategoriesController: RequestHandler = async (req, res) => {
  const shopIdValue = req.query.shopId;
  let shopId: Types.ObjectId | undefined;
  if (shopIdValue !== undefined) {
    if (typeof shopIdValue !== "string" || !/^[a-f\d]{24}$/i.test(shopIdValue)) {
      throw new AppError("Invalid shopId", HTTP_STATUS.BAD_REQUEST);
    }
    shopId = new Types.ObjectId(shopIdValue);
  }

  const categories = await getCategories(shopId);
  const response: ApiResponse<CategoryResponse[]> = {
    status: "success",
    message: "Categories loaded",
    data: categories,
  };

  res.status(HTTP_STATUS.OK).json(response);
};

export const createCategoryController: RequestHandler = async (req, res) => {
  const category = await createCategory(createCategorySchema.parse(req.body));
  const response: ApiResponse<CategoryResponse> = {
    status: "success",
    message: "Category created",
    data: category,
  };
  res.status(HTTP_STATUS.CREATED).json(response);
};

export const updateCategoryController: RequestHandler = async (req, res) => {
  const id = categoryIdSchema.parse(req.params.categoryId);
  const category = await updateCategory(new Types.ObjectId(id), updateCategorySchema.parse(req.body));
  const response: ApiResponse<CategoryResponse> = {
    status: "success",
    message: "Category updated",
    data: category,
  };
  res.status(HTTP_STATUS.OK).json(response);
};

export const deactivateCategoryController: RequestHandler = async (req, res) => {
  const id = categoryIdSchema.parse(req.params.categoryId);
  await deactivateCategory(new Types.ObjectId(id));
  const response: ApiResponse<never> = { status: "success", message: "Category deactivated" };
  res.status(HTTP_STATUS.OK).json(response);
};
