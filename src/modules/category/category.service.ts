import { Types } from "mongoose";
import { Category } from "./category.model.js";
import { Product } from "../product/product.model.js";
import { Shop } from "../shop/shop.model.js";
import { HTTP_STATUS } from "../../constants/http-status.js";
import { AppError } from "../../utils/app-error.js";
import type { CreateCategoryInput, UpdateCategoryInput } from "./category.validation.js";

export interface CategoryResponse {
  id: string;
  name: string;
  slug: string;
  description?: string;
  image?: string;
  productCount: number;
}

export const getCategories = async (shopId?: Types.ObjectId): Promise<CategoryResponse[]> => {
  const categories = await Category.find({
    isActive: true,
    ...(shopId
      ? { $or: [{ shop: shopId }, { shop: { $exists: false } }] }
      : { shop: { $exists: false } }),
  })
    .sort({ name: 1 })
    .lean();

  const counts = await Product.aggregate<{ _id: Types.ObjectId; count: number }>([
    {
      $match: {
        category: { $in: categories.map((category) => category._id) },
        isAvailable: true,
        stockQuantity: { $gt: 0 },
        ...(shopId ? { shop: shopId } : {}),
      },
    },
    { $group: { _id: "$category", count: { $sum: 1 } } },
  ]);
  const countByCategory = new Map(
    counts.map((entry) => [entry._id.toString(), entry.count]),
  );

  return categories.map((category) => ({
    id: category._id.toString(),
    name: category.name,
    slug: category.slug,
    ...(category.description !== undefined ? { description: category.description } : {}),
    ...(category.image !== undefined ? { image: category.image } : {}),
    productCount: countByCategory.get(category._id.toString()) ?? 0,
  }));
};

export const createCategory = async (input: CreateCategoryInput): Promise<CategoryResponse> => {
  const shop = input.shopId ? new Types.ObjectId(input.shopId) : undefined;
  if (shop && !(await Shop.exists({ _id: shop }))) {
    throw new AppError("Shop not found", HTTP_STATUS.NOT_FOUND);
  }
  const category = await Category.create({
    name: input.name,
    slug: input.slug,
    ...(input.description !== undefined ? { description: input.description } : {}),
    ...(input.image !== undefined ? { image: input.image } : {}),
    ...(shop ? { shop } : {}),
    isActive: true,
  });
  return {
    id: category._id.toString(),
    name: category.name,
    slug: category.slug,
    ...(category.description !== undefined ? { description: category.description } : {}),
    ...(category.image !== undefined ? { image: category.image } : {}),
    productCount: 0,
  };
};

export const updateCategory = async (
  categoryId: Types.ObjectId,
  input: UpdateCategoryInput,
): Promise<CategoryResponse> => {
  const category = await Category.findOneAndUpdate(
    { _id: categoryId, isActive: true },
    { $set: input },
    { new: true, runValidators: true },
  );
  if (!category) throw new AppError("Category not found", HTTP_STATUS.NOT_FOUND);
  const productCount = await Product.countDocuments({
    category: category._id,
    isAvailable: true,
    stockQuantity: { $gt: 0 },
  });
  return {
    id: category._id.toString(),
    name: category.name,
    slug: category.slug,
    ...(category.description !== undefined ? { description: category.description } : {}),
    ...(category.image !== undefined ? { image: category.image } : {}),
    productCount,
  };
};

export const deactivateCategory = async (categoryId: Types.ObjectId): Promise<void> => {
  const result = await Category.updateOne(
    { _id: categoryId, isActive: true },
    { $set: { isActive: false } },
  );
  if (result.matchedCount !== 1) {
    throw new AppError("Category not found", HTTP_STATUS.NOT_FOUND);
  }
};
