import { Types, type PipelineStage } from "mongoose";
import { HTTP_STATUS } from "../../constants/http-status.js";
import type { AuthenticatedUser } from "../../interfaces/authenticated-user.interface.js";
import { Category } from "../category/category.model.js";
import type { ICategory } from "../category/category.interface.js";
import { Shop } from "../shop/shop.model.js";
import type { IShop } from "../shop/shop.interface.js";
import { User } from "../user/user.model.js";
import { AppError } from "../../utils/app-error.js";
import { Product } from "./product.model.js";
import type {
  IProduct,
  ProductPagination,
  ProductResponse,
  ProductSort,
} from "./product.interface.js";
import type {
  CreateProductInput,
  ProductQueryInput,
  UpdateProductInput,
} from "./product.validation.js";

interface ProductRecord extends IProduct {
  _id: Types.ObjectId;
}

interface CatalogProduct extends Omit<IProduct, "shop" | "category"> {
  _id: Types.ObjectId;
  shop: { _id: Types.ObjectId; name: string; availability: IShop["availability"] };
  category: { _id: Types.ObjectId; name: string; slug: string };
}

interface CatalogFacet {
  products: CatalogProduct[];
  total: { count: number }[];
}

export interface DeletedProduct {
  id: string;
  deleted: true;
}

const serializeProduct = (
  product: ProductRecord,
  shop: Pick<IShop, "name" | "availability"> & { _id: Types.ObjectId },
  category: Pick<ICategory, "name" | "slug"> & { _id: Types.ObjectId },
): ProductResponse => ({
  id: product._id.toString(),
  name: product.name,
  ...(product.description !== undefined ? { description: product.description } : {}),
  price: product.price,
  ...(product.discountedPrice !== undefined
    ? { discountedPrice: product.discountedPrice }
    : {}),
  unit: product.unit,
  stockQuantity: product.stockQuantity,
  ...(product.image !== undefined ? { image: product.image } : {}),
  isAvailable: product.isAvailable,
  salesCount: product.salesCount ?? 0,
  shop: {
    id: shop._id.toString(),
    name: shop.name,
    availability: shop.availability,
  },
  category: {
    id: category._id.toString(),
    name: category.name,
    slug: category.slug,
  },
});

const serializeCatalogProduct = (product: CatalogProduct): ProductResponse => ({
  id: product._id.toString(),
  name: product.name,
  ...(product.description !== undefined ? { description: product.description } : {}),
  price: product.price,
  ...(product.discountedPrice !== undefined
    ? { discountedPrice: product.discountedPrice }
    : {}),
  unit: product.unit,
  stockQuantity: product.stockQuantity,
  ...(product.image !== undefined ? { image: product.image } : {}),
  isAvailable: product.isAvailable,
  salesCount: product.salesCount ?? 0,
  shop: {
    id: product.shop._id.toString(),
    name: product.shop.name,
    availability: product.shop.availability,
  },
  category: {
    id: product.category._id.toString(),
    name: product.category.name,
    slug: product.category.slug,
  },
});

const ensureShopAccess = async (
  shopId: Types.ObjectId,
  user: AuthenticatedUser,
): Promise<void> => {
  const filter =
    user.role === "admin"
      ? { _id: shopId }
      : { _id: shopId, manager: user._id };
  const shop = await Shop.exists(filter);
  if (!shop) {
    throw new AppError("Shop not found", HTTP_STATUS.NOT_FOUND);
  }
};

const ensureCategoryBelongsToShop = async (
  categoryId: Types.ObjectId,
  shopId: Types.ObjectId,
): Promise<void> => {
  const category = await Category.exists({
    _id: categoryId,
    isActive: true,
    $or: [{ shop: shopId }, { shop: { $exists: false } }],
  });
  if (!category) {
    throw new AppError("Active category not found for this shop", HTTP_STATUS.BAD_REQUEST);
  }
};

const getProductResponse = async (product: ProductRecord): Promise<ProductResponse> => {
  const [shop, category] = await Promise.all([
    Shop.findById(product.shop).select("_id name availability"),
    Category.findById(product.category).select("_id name slug"),
  ]);
  if (!shop || !category) {
    throw new AppError("Product references an unavailable shop or category", HTTP_STATUS.NOT_FOUND);
  }
  return serializeProduct(product, shop, category);
};

const makeMatch = (
  input: ProductQueryInput,
  publicOnly: boolean,
  forcedShopId?: Types.ObjectId,
): Record<string, unknown> => {
  const match: Record<string, unknown> = {};
  const shopId = forcedShopId ?? (input.shopId ? new Types.ObjectId(input.shopId) : undefined);
  if (shopId) match.shop = shopId;
  if (input.categoryId) match.category = new Types.ObjectId(input.categoryId);
  if (input.q) match.$text = { $search: input.q };

  if (input.minPrice !== undefined || input.maxPrice !== undefined) {
    const price: Record<string, number> = {};
    if (input.minPrice !== undefined) price.$gte = input.minPrice;
    if (input.maxPrice !== undefined) price.$lte = input.maxPrice;
    match.price = price;
  }

  if (publicOnly || input.availability === "available") {
    match.isAvailable = true;
    match.stockQuantity = { $gt: 0 };
  } else if (input.availability === "unavailable") {
    match.$or = [{ isAvailable: false }, { stockQuantity: { $lte: 0 } }];
  }
  return match;
};

const sortStage = (sortBy: ProductSort): PipelineStage.Sort["$sort"] => {
  switch (sortBy) {
    case "price_asc":
      return { price: 1, _id: 1 };
    case "price_desc":
      return { price: -1, _id: 1 };
    case "popularity":
      return { salesCount: -1, createdAt: -1, _id: 1 };
    case "name_asc":
      return { name: 1, _id: 1 };
    case "name_desc":
      return { name: -1, _id: 1 };
    case "recommended":
      return { salesCount: -1, createdAt: -1, _id: 1 };
    default:
      return { createdAt: -1, _id: 1 };
  }
};

const catalogPipeline = (
  input: ProductQueryInput,
  publicOnly: boolean,
  forcedShopId?: Types.ObjectId,
): PipelineStage[] => [
  { $match: makeMatch(input, publicOnly, forcedShopId) },
  {
    $lookup: {
      from: Shop.collection.name,
      localField: "shop",
      foreignField: "_id",
      as: "shop",
    },
  },
  { $unwind: "$shop" },
  ...(publicOnly ? [{ $match: { "shop.availability": "open" } }] : []),
  {
    $lookup: {
      from: Category.collection.name,
      localField: "category",
      foreignField: "_id",
      as: "category",
    },
  },
  { $unwind: "$category" },
  ...(publicOnly ? [{ $match: { "category.isActive": true } }] : []),
  {
    $facet: {
      products: [
        { $sort: sortStage(input.sortBy) },
        { $skip: (input.page - 1) * input.pageSize },
        { $limit: input.pageSize },
        {
          $project: {
            _id: 1,
            name: 1,
            description: 1,
            price: 1,
            discountedPrice: 1,
            unit: 1,
            stockQuantity: 1,
            image: 1,
            isAvailable: 1,
            salesCount: 1,
            shop: { _id: "$shop._id", name: "$shop.name", availability: "$shop.availability" },
            category: { _id: "$category._id", name: "$category.name", slug: "$category.slug" },
          },
        },
      ],
      total: [{ $count: "count" }],
    },
  },
];

const runCatalogQuery = async (
  input: ProductQueryInput,
  publicOnly: boolean,
  forcedShopId?: Types.ObjectId,
): Promise<ProductPagination<ProductResponse>> => {
  const [facet] = await Product.aggregate<CatalogFacet>(
    catalogPipeline(input, publicOnly, forcedShopId),
  ).exec();
  const products = facet?.products.map(serializeCatalogProduct) ?? [];
  const totalProducts = facet?.total[0]?.count ?? 0;
  const totalPages = Math.ceil(totalProducts / input.pageSize);

  return {
    products,
    pagination: {
      currentPage: input.page,
      totalPages,
      totalProducts,
      pageSize: input.pageSize,
      hasNextPage: input.page < totalPages,
      hasPreviousPage: input.page > 1 && totalProducts > 0,
    },
  };
};

export const browseProducts = (input: ProductQueryInput) => {
  if (input.availability !== "available") {
    throw new AppError("Public catalogue only exposes available products", HTTP_STATUS.BAD_REQUEST);
  }
  return runCatalogQuery(input, true);
};

export const getProductsByShop = (
  shopId: Types.ObjectId,
  input: ProductQueryInput,
) => {
  if (input.availability !== "available") {
    throw new AppError("Public catalogue only exposes available products", HTTP_STATUS.BAD_REQUEST);
  }
  return runCatalogQuery(input, true, shopId);
};

export const getManagedProducts = async (
  shopId: Types.ObjectId,
  user: AuthenticatedUser,
  input: ProductQueryInput,
) => {
  await ensureShopAccess(shopId, user);
  return runCatalogQuery(input, false, shopId);
};

export const getProduct = async (productId: Types.ObjectId): Promise<ProductResponse> => {
  const product = await Product.findOne({
    _id: productId,
    isAvailable: true,
    stockQuantity: { $gt: 0 },
  });
  if (!product) {
    throw new AppError("Product not found", HTTP_STATUS.NOT_FOUND);
  }
  const [shop, category] = await Promise.all([
    Shop.findOne({ _id: product.shop, availability: "open" }).select("_id name availability"),
    Category.findOne({ _id: product.category, isActive: true }).select("_id name slug"),
  ]);
  if (!shop || !category) {
    throw new AppError("Product not found", HTTP_STATUS.NOT_FOUND);
  }
  return serializeProduct(product, shop, category);
};

export const createProduct = async (
  shopId: Types.ObjectId,
  user: AuthenticatedUser,
  input: CreateProductInput,
): Promise<ProductResponse> => {
  await ensureShopAccess(shopId, user);
  const categoryId = new Types.ObjectId(input.categoryId);
  await ensureCategoryBelongsToShop(categoryId, shopId);
  const product = await Product.create({
    shop: shopId,
    category: categoryId,
    name: input.name,
    ...(input.description !== undefined ? { description: input.description } : {}),
    price: input.price,
    ...(input.discountedPrice !== undefined
      ? { discountedPrice: input.discountedPrice }
      : {}),
    unit: input.unit,
    stockQuantity: input.stockQuantity,
    ...(input.image !== undefined ? { image: input.image } : {}),
    isAvailable: input.isAvailable && input.stockQuantity > 0,
    salesCount: 0,
  });
  return getProductResponse(product);
};

export const updateProduct = async (
  productId: Types.ObjectId,
  user: AuthenticatedUser,
  input: UpdateProductInput,
): Promise<ProductResponse> => {
  const current = await Product.findById(productId);
  if (!current) throw new AppError("Product not found", HTTP_STATUS.NOT_FOUND);
  await ensureShopAccess(current.shop, user);

  const nextPrice = input.price ?? current.price;
  const nextDiscountedPrice =
    input.discountedPrice === null
      ? undefined
      : input.discountedPrice ?? current.discountedPrice;
  if (nextDiscountedPrice !== undefined && nextDiscountedPrice > nextPrice) {
    throw new AppError("Discounted price cannot exceed the regular price", HTTP_STATUS.BAD_REQUEST);
  }

  if (input.categoryId) {
    await ensureCategoryBelongsToShop(new Types.ObjectId(input.categoryId), current.shop);
  }

  const { categoryId, discountedPrice, ...fields } = input;
  const update: Record<string, unknown> = { ...fields };
  if (categoryId) update.category = new Types.ObjectId(categoryId);
  if (discountedPrice === null) {
    const updated = await Product.findOneAndUpdate(
      { _id: productId, shop: current.shop },
      { $set: update, $unset: { discountedPrice: 1 } },
      { new: true, runValidators: true },
    );
    if (!updated) throw new AppError("Product not found", HTTP_STATUS.NOT_FOUND);
    return getProductResponse(updated);
  }

  const updated = await Product.findOneAndUpdate(
    { _id: productId, shop: current.shop },
    { $set: { ...update, ...(discountedPrice !== undefined ? { discountedPrice } : {}) } },
    { new: true, runValidators: true },
  );
  if (!updated) throw new AppError("Product not found", HTTP_STATUS.NOT_FOUND);
  return getProductResponse(updated);
};

export const updateProductStock = async (
  productId: Types.ObjectId,
  user: AuthenticatedUser,
  stockQuantity: number,
): Promise<ProductResponse> => {
  const current = await Product.findById(productId);
  if (!current) throw new AppError("Product not found", HTTP_STATUS.NOT_FOUND);
  await ensureShopAccess(current.shop, user);
  const updated = await Product.findOneAndUpdate(
    { _id: productId, shop: current.shop },
    { $set: { stockQuantity } },
    { new: true, runValidators: true },
  );
  if (!updated) throw new AppError("Product not found", HTTP_STATUS.NOT_FOUND);
  return getProductResponse(updated);
};

export const deleteProduct = async (
  productId: Types.ObjectId,
  user: AuthenticatedUser,
): Promise<DeletedProduct> => {
  const current = await Product.findById(productId).select("shop");
  if (!current) throw new AppError("Product not found", HTTP_STATUS.NOT_FOUND);
  await ensureShopAccess(current.shop, user);
  const deleted = await Product.findOneAndUpdate(
    { _id: productId, shop: current.shop },
    { $set: { isAvailable: false } },
    { new: false },
  );
  if (!deleted) throw new AppError("Product not found", HTTP_STATUS.NOT_FOUND);
  return { id: productId.toString(), deleted: true };
};
