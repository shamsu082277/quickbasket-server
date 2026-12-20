import { Types, type HydratedDocument } from "mongoose";
import { HTTP_STATUS } from "../../constants/http-status.js";
import { AppError } from "../../utils/app-error.js";
import { Product } from "../product/product.model.js";
import type { IProduct } from "../product/product.interface.js";
import { Shop } from "../shop/shop.model.js";
import type { IShop } from "../shop/shop.interface.js";
import { Cart } from "./cart.model.js";
import type { CartItem, ICart } from "./cart.interface.js";
import type { AddCartItemInput } from "./cart.validation.js";

interface CartLineResponse {
  productId: string;
  name: string;
  unit: string;
  image?: string;
  quantity: number;
  unitPrice: number;
  regularUnitPrice: number;
  discount: number;
  available: boolean;
  stockQuantity: number;
}

export interface CartResponse {
  id: string | null;
  revision: number;
  shop: { id: string; name: string; availability: string } | null;
  items: CartLineResponse[];
  subtotal: number;
  discount: number;
  total: number;
}

const duplicateKey = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  error.code === 11000;

const copyCartItem = (item: CartItem): CartItem => ({
  product: item.product,
  quantity: item.quantity,
  unitPrice: item.unitPrice,
});

const getOrCreateCart = async (userId: Types.ObjectId): Promise<ICart & { _id: Types.ObjectId }> => {
  try {
    const cart = await Cart.findOneAndUpdate(
      { user: userId },
      { $setOnInsert: { user: userId, items: [], revision: 0 } },
      { new: true, upsert: true, setDefaultsOnInsert: true },
    );
    if (!cart) throw new AppError("Could not load cart", HTTP_STATUS.INTERNAL_SERVER_ERROR);
    return cart;
  } catch (error) {
    if (duplicateKey(error)) {
      const cart = await Cart.findOne({ user: userId });
      if (cart) return cart;
    }
    throw error;
  }
};

const getAvailableProduct = async (
  productId: Types.ObjectId,
): Promise<{ product: HydratedDocument<IProduct>; shop: HydratedDocument<IShop> }> => {
  const product = await Product.findById(productId);
  if (!product || !product.isAvailable) {
    throw new AppError("Product is unavailable", HTTP_STATUS.CONFLICT);
  }
  if (product.stockQuantity < 1) {
    throw new AppError("Product is out of stock", HTTP_STATUS.CONFLICT);
  }
  const shop = await Shop.findOne({ _id: product.shop, availability: "open" });
  if (!shop) {
    throw new AppError("Product's shop is not accepting orders", HTTP_STATUS.CONFLICT);
  }
  return { product, shop };
};

const commitCartUpdate = async (
  cart: ICart & { _id: Types.ObjectId },
  update: Record<string, unknown>,
): Promise<void> => {
  const result = await Cart.updateOne(
    { _id: cart._id, revision: cart.revision },
    { ...update, $inc: { revision: 1 } },
  );
  if (result.matchedCount !== 1) {
    throw new AppError("Cart changed during this request; please retry", HTTP_STATUS.CONFLICT);
  }
};

const emptyCart = (): CartResponse => ({
  id: null,
  revision: 0,
  shop: null,
  items: [],
  subtotal: 0,
  discount: 0,
  total: 0,
});

export const getCart = async (userId: Types.ObjectId): Promise<CartResponse> => {
  const cart = await Cart.findOne({ user: userId });
  if (!cart) return emptyCart();

  const [products, shop] = await Promise.all([
    Product.find({ _id: { $in: cart.items.map((item) => item.product) } }),
    cart.shop ? Shop.findById(cart.shop).select("_id name availability") : null,
  ]);
  const productById = new Map(products.map((product) => [product._id.toString(), product]));
  let subtotal = 0;
  let discount = 0;
  const items = cart.items.map((item): CartLineResponse => {
    const product = productById.get(item.product.toString());
    if (!product) {
      return {
        productId: item.product.toString(),
        name: "Unavailable product",
        unit: "",
        quantity: item.quantity,
        unitPrice: 0,
        regularUnitPrice: 0,
        discount: 0,
        available: false,
        stockQuantity: 0,
      };
    }

    const unitPrice = product.discountedPrice ?? product.price;
    const lineSubtotal = product.price * item.quantity;
    const lineDiscount = (product.price - unitPrice) * item.quantity;
    const available =
      product.isAvailable &&
      product.stockQuantity >= item.quantity &&
      shop?.availability === "open";
    subtotal += lineSubtotal;
    discount += lineDiscount;
    return {
      productId: product._id.toString(),
      name: product.name,
      unit: product.unit,
      ...(product.image !== undefined ? { image: product.image } : {}),
      quantity: item.quantity,
      unitPrice,
      regularUnitPrice: product.price,
      discount: lineDiscount,
      available,
      stockQuantity: product.stockQuantity,
    };
  });

  return {
    id: cart._id.toString(),
    revision: cart.revision,
    shop: shop
      ? { id: shop._id.toString(), name: shop.name, availability: shop.availability }
      : null,
    items,
    subtotal,
    discount,
    total: subtotal - discount,
  };
};

export const addCartItem = async (
  userId: Types.ObjectId,
  input: AddCartItemInput,
): Promise<CartResponse> => {
  const productId = new Types.ObjectId(input.productId);
  const { product, shop } = await getAvailableProduct(productId);
  if (product.stockQuantity < input.quantity) {
    throw new AppError("Requested quantity exceeds available stock", HTTP_STATUS.CONFLICT);
  }
  const cart = await getOrCreateCart(userId);
  if (cart.shop && !cart.shop.equals(product.shop)) {
    throw new AppError(
      "A cart can contain products from only one shop. Clear the cart before switching shops.",
      HTTP_STATUS.CONFLICT,
    );
  }

  const existing = cart.items.find((item) => item.product.equals(product._id));
  const quantity = (existing?.quantity ?? 0) + input.quantity;
  if (quantity > product.stockQuantity) {
    throw new AppError("Requested quantity exceeds available stock", HTTP_STATUS.CONFLICT);
  }
  const unitPrice = product.discountedPrice ?? product.price;
  const items: CartItem[] = existing
    ? cart.items.map((item) =>
        item.product.equals(product._id)
          ? { ...copyCartItem(item), quantity, unitPrice }
          : copyCartItem(item),
      )
    : [
        ...cart.items.map(copyCartItem),
        { product: product._id, quantity, unitPrice },
      ];

  await commitCartUpdate(cart, {
    $set: { items, shop: shop._id },
  });
  return getCart(userId);
};

export const updateCartItem = async (
  userId: Types.ObjectId,
  productId: Types.ObjectId,
  quantity: number,
): Promise<CartResponse> => {
  const cart = await Cart.findOne({ user: userId });
  if (!cart) throw new AppError("Cart item not found", HTTP_STATUS.NOT_FOUND);
  const itemExists = cart.items.some((item) => item.product.equals(productId));
  if (!itemExists) throw new AppError("Cart item not found", HTTP_STATUS.NOT_FOUND);

  const { product } = await getAvailableProduct(productId);
  if (quantity > product.stockQuantity) {
    throw new AppError("Requested quantity exceeds available stock", HTTP_STATUS.CONFLICT);
  }
  const items = cart.items.map((item) =>
    item.product.equals(productId)
      ? {
          ...copyCartItem(item),
          quantity,
          unitPrice: product.discountedPrice ?? product.price,
        }
      : copyCartItem(item),
  );
  await commitCartUpdate(cart, { $set: { items } });
  return getCart(userId);
};

export const removeCartItem = async (
  userId: Types.ObjectId,
  productId: Types.ObjectId,
): Promise<CartResponse> => {
  const cart = await Cart.findOne({ user: userId });
  if (!cart || !cart.items.some((item) => item.product.equals(productId))) {
    throw new AppError("Cart item not found", HTTP_STATUS.NOT_FOUND);
  }
  const items = cart.items
    .filter((item) => !item.product.equals(productId))
    .map(copyCartItem);
  const update =
    items.length === 0
      ? { $set: { items }, $unset: { shop: 1 } }
      : { $set: { items } };
  await commitCartUpdate(cart, update);
  return getCart(userId);
};

export const clearCart = async (userId: Types.ObjectId): Promise<CartResponse> => {
  const cart = await Cart.findOne({ user: userId });
  if (!cart) return emptyCart();
  await commitCartUpdate(cart, {
    $set: { items: [] },
    $unset: { shop: 1 },
  });
  return getCart(userId);
};
