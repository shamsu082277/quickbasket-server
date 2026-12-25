import { randomUUID } from "node:crypto";
import mongoose, { Types, type ClientSession, type HydratedDocument } from "mongoose";
import { env } from "../../config/env.js";
import { HTTP_STATUS } from "../../constants/http-status.js";
import type { AddressSnapshot } from "../address/address.interface.js";
import { Address } from "../address/address.model.js";
import type { ICart } from "../cart/cart.interface.js";
import { Cart } from "../cart/cart.model.js";
import type { AuthenticatedUser } from "../../interfaces/authenticated-user.interface.js";
import { Payment } from "../payment/payment.model.js";
import type { IPayment, PaymentMethod, PaymentStatus } from "../payment/payment.interface.js";
import { Product } from "../product/product.model.js";
import { Shop } from "../shop/shop.model.js";
import { Order } from "./order.model.js";
import type { IOrder, OrderResponse, OrderStatus } from "./order.interface.js";
import type { CheckoutInput, OrderListQuery } from "./order.validation.js";
import { AppError } from "../../utils/app-error.js";

type OrderDocument = HydratedDocument<IOrder>;
type PaymentDocument = HydratedDocument<IPayment>;

interface CheckoutResult {
  order: OrderResponse;
  payment: {
    id: string;
    status: PaymentStatus;
    method: PaymentMethod;
    amount: number;
    currency: string;
  };
}

interface InventoryChange {
  productId: Types.ObjectId;
  quantity: number;
}

interface CheckoutJournal {
  reserved: InventoryChange[];
  counted: InventoryChange[];
  orderId?: Types.ObjectId;
  paymentId?: Types.ObjectId;
}

export interface OrderPagination {
  orders: OrderResponse[];
  pagination: {
    currentPage: number;
    totalPages: number;
    totalOrders: number;
    pageSize: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
}

const isDuplicateKey = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  error.code === 11000;

const serializeOrder = (
  order: OrderDocument,
  paymentStatusOverride?: PaymentStatus,
): OrderResponse => {
  if (!order.createdAt) {
    throw new AppError("Order timestamp is unavailable", HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }
  const resolvedPaymentStatus: PaymentStatus =
    paymentStatusOverride ??
    order.paymentStatus ??
    (order.status === "cancelled" ? "cancelled" : "pending");
  return {
    id: order._id.toString(),
    orderNumber: order.orderNumber,
    customerId: order.customer.toString(),
    shopId: order.shop.toString(),
    addressId: order.address.toString(),
    contactNumber: order.contactNumber,
    deliveryAddress: {
      recipientName: order.deliveryAddress.recipientName,
      phone: order.deliveryAddress.phone,
      streetAddress: order.deliveryAddress.streetAddress,
      locality: order.deliveryAddress.locality,
      localityType: order.deliveryAddress.localityType,
      ...(order.deliveryAddress.city !== undefined
        ? { city: order.deliveryAddress.city }
        : {}),
      ...(order.deliveryAddress.area !== undefined
        ? { area: order.deliveryAddress.area }
        : {}),
      ...(order.deliveryAddress.postalCode !== undefined
        ? { postalCode: order.deliveryAddress.postalCode }
        : {}),
    },
    paymentMethod: order.paymentMethod,
    paymentStatus: resolvedPaymentStatus,
    items: order.items.map((item) => ({
      productId: item.product.toString(),
      name: item.name,
      unit: item.unit,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      regularUnitPrice: item.regularUnitPrice,
    })),
    subtotal: order.subtotal,
    deliveryFee: order.deliveryFee,
    discount: order.discount,
    total: order.total,
    status: order.status,
    createdAt: order.createdAt.toISOString(),
  };
};

const serializePayment = (payment: PaymentDocument): CheckoutResult["payment"] => ({
  id: payment._id.toString(),
  status: payment.status,
  method: payment.method,
  amount: payment.amount,
  currency: payment.currency,
});

const serializeCheckout = (order: OrderDocument, payment: PaymentDocument): CheckoutResult => ({
  order: serializeOrder(order),
  payment: serializePayment(payment),
});

const transactionSupportAvailable = async (): Promise<boolean> => {
  const database = mongoose.connection.db;
  if (!database) {
    throw new AppError("Database connection is unavailable", HTTP_STATUS.SERVICE_UNAVAILABLE);
  }
  const hello = await database.admin().command({ hello: 1 });
  return typeof hello.setName === "string" || hello.msg === "isdbgrid";
};

const withSession = <T>(query: T & { session: (session: ClientSession | null) => T }, session?: ClientSession): T =>
  query.session(session ?? null);

const checkoutInDatabase = async (
  customerId: Types.ObjectId,
  input: CheckoutInput,
  session: ClientSession | undefined,
  journal?: CheckoutJournal,
): Promise<CheckoutResult> => {
  const querySession = session ?? null;
  const existingOrder = await withSession(
    Order.findOne({ customer: customerId, idempotencyKey: input.idempotencyKey }),
    session,
  );
  if (existingOrder) {
    const existingPayment = await withSession(
      Payment.findOne({ order: existingOrder._id }),
      session,
    );
    if (!existingPayment) {
      throw new AppError("Order payment record is unavailable", HTTP_STATUS.INTERNAL_SERVER_ERROR);
    }
    return serializeCheckout(existingOrder, existingPayment);
  }

  const cart = await Cart.findOne({ user: customerId }).session(querySession);
  if (!cart || cart.items.length === 0 || !cart.shop) {
    throw new AppError("Add products to your cart before checkout", HTTP_STATUS.BAD_REQUEST);
  }
  const shop = await Shop.findOne({ _id: cart.shop, availability: "open" }).session(querySession);
  if (!shop) {
    throw new AppError("The selected shop is not accepting orders", HTTP_STATUS.CONFLICT);
  }
  const address = await Address.findOne({ _id: input.addressId, user: customerId }).session(querySession);
  if (!address) {
    throw new AppError("Address not found", HTTP_STATUS.NOT_FOUND);
  }
  if (!address.location) {
    throw new AppError("Delivery address must include coordinates", HTTP_STATUS.BAD_REQUEST);
  }

  const productIds = cart.items.map((item) => item.product);
  const products = await Product.find({
    _id: { $in: productIds },
    shop: shop._id,
  }).session(querySession);
  const productById = new Map(products.map((product) => [product._id.toString(), product]));
  if (products.length !== cart.items.length) {
    throw new AppError("One or more cart products are no longer available", HTTP_STATUS.CONFLICT);
  }

  const orderItems: IOrder["items"] = [];
  let subtotal = 0;
  let discount = 0;

  for (const item of cart.items) {
    const product = productById.get(item.product.toString());
    if (
      !product ||
      !product.isAvailable ||
      product.stockQuantity < item.quantity
    ) {
      throw new AppError(
        "A cart product is unavailable or has insufficient stock",
        HTTP_STATUS.CONFLICT,
      );
    }
    const finalUnitPrice = product.discountedPrice ?? product.price;
    subtotal += product.price * item.quantity;
    discount += (product.price - finalUnitPrice) * item.quantity;
    orderItems.push({
      product: product._id,
      name: product.name,
      unit: product.unit,
      quantity: item.quantity,
      unitPrice: finalUnitPrice,
      regularUnitPrice: product.price,
    });
  }

  const discountedSubtotal = subtotal - discount;
  if (shop.minimumOrder !== undefined && discountedSubtotal < shop.minimumOrder) {
    throw new AppError(
      `The minimum order for this shop is ${shop.minimumOrder}`,
      HTTP_STATUS.BAD_REQUEST,
    );
  }

  const deliveryFee = env.DELIVERY_FIXED_FEE;
  const total = discountedSubtotal + deliveryFee;
  const deliveryAddress: AddressSnapshot = {
    recipientName: address.recipientName,
    phone: input.contactNumber,
    streetAddress: address.streetAddress,
    locality: address.locality,
    localityType: address.localityType,
    ...(address.city !== undefined ? { city: address.city } : {}),
    ...(address.area !== undefined ? { area: address.area } : {}),
    ...(address.postalCode !== undefined ? { postalCode: address.postalCode } : {}),
  };

  for (const item of cart.items) {
    const reserved = await Product.updateOne(
      {
        _id: item.product,
        shop: shop._id,
        isAvailable: true,
        stockQuantity: { $gte: item.quantity },
      },
      { $inc: { stockQuantity: -item.quantity } },
      session ? { session } : {},
    );
    if (reserved.matchedCount !== 1) {
      throw new AppError("Product stock changed during checkout; please retry", HTTP_STATUS.CONFLICT);
    }
    journal?.reserved.push({ productId: item.product, quantity: item.quantity });
  }

  const order = new Order({
    orderNumber: `QB-${Date.now()}-${randomUUID().slice(0, 8).toUpperCase()}`,
    idempotencyKey: input.idempotencyKey,
    customer: customerId,
    shop: shop._id,
    address: address._id,
    contactNumber: input.contactNumber,
    deliveryAddress,
    paymentMethod: input.paymentMethod,
    paymentStatus: "pending",
    items: orderItems,
    subtotal,
    deliveryFee,
    discount,
    total,
    status: "pending",
    inventoryDeducted: true,
    inventoryRestored: false,
  });
  await order.save(session ? { session } : {});
  if (journal) journal.orderId = order._id;

  for (const item of cart.items) {
    const counted = await Product.updateOne(
      { _id: item.product },
      { $inc: { salesCount: item.quantity } },
      session ? { session } : {},
    );
    if (counted.matchedCount !== 1) {
      throw new AppError("Product could not be recorded for this order", HTTP_STATUS.CONFLICT);
    }
    journal?.counted.push({ productId: item.product, quantity: item.quantity });
  }

  const payment = new Payment({
    order: order._id,
    customer: customerId,
    shop: shop._id,
    amount: total,
    currency: env.PAYMENT_CURRENCY,
    method: input.paymentMethod,
    status: "pending",
  });
  await payment.save(session ? { session } : {});
  if (journal) journal.paymentId = payment._id;

  const clearedCart = await Cart.updateOne(
    { _id: cart._id, user: customerId, revision: cart.revision },
    { $set: { items: [] }, $unset: { shop: 1 }, $inc: { revision: 1 } },
    session ? { session } : {},
  );
  if (clearedCart.matchedCount !== 1) {
    throw new AppError("Cart changed during checkout; please retry", HTTP_STATUS.CONFLICT);
  }

  return serializeCheckout(order, payment);
};

const rollbackCheckout = async (journal: CheckoutJournal): Promise<void> => {
  const failures: unknown[] = [];
  if (journal.paymentId) {
    try {
      await Payment.deleteOne({ _id: journal.paymentId });
    } catch (error) {
      failures.push(error);
    }
  }
  if (journal.orderId) {
    try {
      await Order.deleteOne({ _id: journal.orderId });
    } catch (error) {
      failures.push(error);
    }
  }
  for (const change of [...journal.counted].reverse()) {
    try {
      await Product.updateOne(
        { _id: change.productId },
        { $inc: { salesCount: -change.quantity } },
      );
    } catch (error) {
      failures.push(error);
    }
  }
  for (const change of [...journal.reserved].reverse()) {
    try {
      const restored = await Product.updateOne(
        { _id: change.productId },
        { $inc: { stockQuantity: change.quantity } },
      );
      if (restored.matchedCount !== 1) failures.push(new Error("Inventory compensation failed"));
    } catch (error) {
      failures.push(error);
    }
  }
  if (failures.length > 0) {
    failures.forEach((error) => console.error("Checkout compensation failed", error));
    throw new AppError(
      "Checkout failed and inventory compensation was incomplete; contact support",
      HTTP_STATUS.INTERNAL_SERVER_ERROR,
    );
  }
};

const getExistingCheckout = async (
  customerId: Types.ObjectId,
  idempotencyKey: string,
): Promise<CheckoutResult | null> => {
  const order = await Order.findOne({ customer: customerId, idempotencyKey });
  if (!order) return null;
  const payment = await Payment.findOne({ order: order._id });
  if (!payment) {
    throw new AppError("Order payment record is unavailable", HTTP_STATUS.INTERNAL_SERVER_ERROR);
  }
  return serializeCheckout(order, payment);
};

export const checkout = async (
  customerId: Types.ObjectId,
  input: CheckoutInput,
): Promise<CheckoutResult> => {
  const existing = await getExistingCheckout(customerId, input.idempotencyKey);
  if (existing) return existing;

  if (await transactionSupportAvailable()) {
    const session = await mongoose.startSession();
    try {
      const result = await session.withTransaction(() =>
        checkoutInDatabase(customerId, input, session),
      );
      if (!result) {
        throw new AppError("Checkout did not complete", HTTP_STATUS.INTERNAL_SERVER_ERROR);
      }
      return result;
    } catch (error) {
      if (isDuplicateKey(error)) {
        const duplicate = await getExistingCheckout(customerId, input.idempotencyKey);
        if (duplicate) return duplicate;
      }
      throw error;
    } finally {
      await session.endSession();
    }
  }

  const journal: CheckoutJournal = { reserved: [], counted: [] };
  try {
    return await checkoutInDatabase(customerId, input, undefined, journal);
  } catch (error) {
    await rollbackCheckout(journal);
    if (isDuplicateKey(error)) {
      const duplicate = await getExistingCheckout(customerId, input.idempotencyKey);
      if (duplicate) return duplicate;
    }
    throw error;
  }
};

const getPage = async (
  filter: Record<string, unknown>,
  query: OrderListQuery,
): Promise<OrderPagination> => {
  const [orders, totalOrders] = await Promise.all([
    Order.find(filter)
      .sort({ createdAt: -1 })
      .skip((query.page - 1) * query.pageSize)
      .limit(query.pageSize),
    Order.countDocuments(filter),
  ]);
  const orderIds = orders.map((order) => order._id);
  const payments =
    orderIds.length > 0
      ? await Payment.find({ order: { $in: orderIds } }).select("order status").lean()
      : [];
  const paymentStatusByOrderId = new Map(
    payments.map((payment) => [payment.order.toString(), payment.status]),
  );
  const totalPages = Math.ceil(totalOrders / query.pageSize);
  return {
    orders: orders.map((order) =>
      serializeOrder(order, paymentStatusByOrderId.get(order._id.toString())),
    ),
    pagination: {
      currentPage: query.page,
      totalPages,
      totalOrders,
      pageSize: query.pageSize,
      hasNextPage: query.page < totalPages,
      hasPreviousPage: query.page > 1 && totalOrders > 0,
    },
  };
};

export const getCustomerOrders = (
  customerId: Types.ObjectId,
  query: OrderListQuery,
): Promise<OrderPagination> =>
  getPage(
    { customer: customerId, ...(query.status ? { status: query.status } : {}) },
    query,
  );

export const getShopOrders = async (
  shopId: Types.ObjectId,
  user: AuthenticatedUser,
  query: OrderListQuery,
): Promise<OrderPagination> => {
  const shopFilter =
    user.role === "admin"
      ? { _id: shopId }
      : { _id: shopId, manager: user._id };
  if (!(await Shop.exists(shopFilter))) {
    throw new AppError("Shop not found", HTTP_STATUS.NOT_FOUND);
  }
  return getPage(
    { shop: shopId, ...(query.status ? { status: query.status } : {}) },
    query,
  );
};

export const getAdminOrders = (query: OrderListQuery): Promise<OrderPagination> =>
  getPage(query.status ? { status: query.status } : {}, query);

const canAccessOrder = async (
  order: OrderDocument,
  user: AuthenticatedUser,
): Promise<boolean> => {
  if (user.role === "admin") return true;
  if (user.role === "customer") return order.customer.equals(user._id);
  return Boolean(await Shop.exists({ _id: order.shop, manager: user._id }));
};

export const getOrder = async (
  orderId: Types.ObjectId,
  user: AuthenticatedUser,
): Promise<OrderResponse> => {
  const order = await Order.findById(orderId);
  if (!order || !(await canAccessOrder(order, user))) {
    throw new AppError("Order not found", HTTP_STATUS.NOT_FOUND);
  }
  const payment = await Payment.findOne({ order: order._id }).select("status").lean();
  return serializeOrder(order, payment?.status);
};

const validNextStatuses: Record<OrderStatus, OrderStatus[]> = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["processing", "cancelled"],
  processing: ["ready_for_delivery", "cancelled"],
  ready_for_delivery: ["out_for_delivery", "cancelled"],
  out_for_delivery: ["delivered", "cancelled"],
  delivered: [],
  cancelled: [],
};

export const updateOrderStatus = async (
  orderId: Types.ObjectId,
  user: AuthenticatedUser,
  status: OrderStatus,
): Promise<OrderResponse> => {
  const order = await Order.findById(orderId);
  if (!order || !(await canAccessOrder(order, user))) {
    throw new AppError("Order not found", HTTP_STATUS.NOT_FOUND);
  }
  if (status === "cancelled") {
    return cancelOrder(orderId, user);
  }
  if (!validNextStatuses[order.status].includes(status)) {
    throw new AppError(
      `Order cannot transition from ${order.status} to ${status}`,
      HTTP_STATUS.CONFLICT,
    );
  }
  const updated = await Order.findOneAndUpdate(
    { _id: orderId, status: order.status },
    { $set: { status } },
    { new: true, runValidators: true },
  );
  if (!updated) {
    throw new AppError("Order changed during this request; please retry", HTTP_STATUS.CONFLICT);
  }
  return serializeOrder(updated);
};

const validateCancellation = async (
  order: OrderDocument,
  user: AuthenticatedUser,
): Promise<void> => {
  if (!(await canAccessOrder(order, user))) {
    throw new AppError("Order not found", HTTP_STATUS.NOT_FOUND);
  }
  if (user.role === "customer" && order.status !== "pending") {
    throw new AppError("Only pending orders can be cancelled by the customer", HTTP_STATUS.CONFLICT);
  }
  if (order.status === "delivered" || order.status === "cancelled") {
    throw new AppError("This order can no longer be cancelled", HTTP_STATUS.CONFLICT);
  }
  const payment = await Payment.findOne({ order: order._id });
  if (payment?.status === "paid" || order.paymentStatus === "paid") {
    throw new AppError("Paid orders require a completed refund before cancellation", HTTP_STATUS.CONFLICT);
  }
};

const cancelWithTransaction = async (
  orderId: Types.ObjectId,
  user: AuthenticatedUser,
): Promise<OrderResponse> => {
  const session = await mongoose.startSession();
  try {
    const result = await session.withTransaction(async () => {
      const order = await Order.findById(orderId).session(session);
      if (!order) throw new AppError("Order not found", HTTP_STATUS.NOT_FOUND);
      if (!(await canAccessOrder(order, user))) {
        throw new AppError("Order not found", HTTP_STATUS.NOT_FOUND);
      }
      if (user.role === "customer" && order.status !== "pending") {
        throw new AppError("Only pending orders can be cancelled by the customer", HTTP_STATUS.CONFLICT);
      }
      if (order.status === "delivered" || order.status === "cancelled") {
        throw new AppError("This order can no longer be cancelled", HTTP_STATUS.CONFLICT);
      }

      const payment = await Payment.findOne({ order: order._id }).session(session);
      if (payment?.status === "paid" || order.paymentStatus === "paid") {
        throw new AppError("Paid orders require a completed refund before cancellation", HTTP_STATUS.CONFLICT);
      }

      if (order.inventoryDeducted) {
        for (const item of order.items) {
          const restored = await Product.updateOne(
            { _id: item.product },
            { $inc: { stockQuantity: item.quantity, salesCount: -item.quantity } },
            { session },
          );
          if (restored.matchedCount !== 1) {
            throw new AppError("Could not restore product inventory", HTTP_STATUS.CONFLICT);
          }
        }
      }
      order.status = "cancelled";
      order.paymentStatus = "cancelled";
      order.inventoryRestored = order.inventoryDeducted;
      order.inventoryDeducted = false;
      await order.save({ session });
      if (payment && (payment.status === "pending" || payment.status === "failed")) {
        payment.status = "cancelled";
        for (const attempt of payment.attempts ?? []) {
          if (attempt.status === "pending") {
            attempt.status = "cancelled";
            attempt.updatedAt = new Date();
          }
        }
        await payment.save({ session });
      }
      return serializeOrder(order, payment?.status ?? "cancelled");
    });
    if (!result) throw new AppError("Cancellation did not complete", HTTP_STATUS.INTERNAL_SERVER_ERROR);
    return result;
  } finally {
    await session.endSession();
  }
};

const cancelWithoutTransaction = async (
  orderId: Types.ObjectId,
  user: AuthenticatedUser,
): Promise<OrderResponse> => {
  const order = await Order.findById(orderId);
  if (!order) throw new AppError("Order not found", HTTP_STATUS.NOT_FOUND);
  await validateCancellation(order, user);

  const previousStatus = order.status;
  const previousPaymentStatus = order.paymentStatus ?? "pending";
  const inventoryDeducted = order.inventoryDeducted;
  const claimed = await Order.findOneAndUpdate(
    {
      _id: orderId,
      status: previousStatus,
      inventoryDeducted,
    },
    {
      $set: {
        status: "cancelled",
        paymentStatus: "cancelled",
        inventoryDeducted: false,
        inventoryRestored: inventoryDeducted,
      },
    },
    { new: true },
  );
  if (!claimed) {
    throw new AppError("Order changed during cancellation; please retry", HTTP_STATUS.CONFLICT);
  }

  const restoredItems: InventoryChange[] = [];
  let paymentUpdated = false;
  try {
    if (inventoryDeducted) {
      for (const item of order.items) {
        const restored = await Product.updateOne(
          { _id: item.product },
          { $inc: { stockQuantity: item.quantity, salesCount: -item.quantity } },
        );
        if (restored.matchedCount !== 1) {
          throw new AppError("Could not restore product inventory", HTTP_STATUS.CONFLICT);
        }
        restoredItems.push({ productId: item.product, quantity: item.quantity });
      }
    }
    const payment = await Payment.findOne({ order: orderId });
    if (payment?.status === "paid") {
      throw new AppError("Paid orders require a completed refund before cancellation", HTTP_STATUS.CONFLICT);
    }
    if (payment && (payment.status === "pending" || payment.status === "failed")) {
      const paymentResult = await Payment.updateOne(
        { _id: payment._id, status: { $in: ["pending", "failed"] } },
        { $set: { status: "cancelled" } },
      );
      paymentUpdated = paymentResult.modifiedCount === 1;
      if (!paymentUpdated) {
        const latestPayment = await Payment.findById(payment._id).select("status");
        if (latestPayment?.status === "paid") {
          throw new AppError(
            "Paid orders require a completed refund before cancellation",
            HTTP_STATUS.CONFLICT,
          );
        }
      }
    }
    return serializeOrder(claimed, "cancelled");
  } catch (error) {
    const failures: unknown[] = [];
    for (const item of restoredItems.reverse()) {
      try {
        await Product.updateOne(
          { _id: item.productId },
          { $inc: { stockQuantity: -item.quantity, salesCount: item.quantity } },
        );
      } catch (compensationError) {
        failures.push(compensationError);
      }
    }
    try {
      await Order.updateOne(
        { _id: orderId, status: "cancelled", inventoryRestored: inventoryDeducted },
        {
          $set: {
            status: previousStatus,
            paymentStatus: previousPaymentStatus,
            inventoryDeducted,
            inventoryRestored: false,
          },
        },
      );
      if (paymentUpdated) {
        await Payment.updateOne(
          { order: orderId, status: "cancelled" },
          { $set: { status: "pending" } },
        );
      }
    } catch (compensationError) {
      failures.push(compensationError);
    }
    if (failures.length > 0) {
      failures.forEach((compensationError) =>
        console.error("Order cancellation compensation failed", compensationError),
      );
      throw new AppError(
        "Cancellation failed and compensation was incomplete; contact support",
        HTTP_STATUS.INTERNAL_SERVER_ERROR,
      );
    }
    throw error;
  }
};

export const cancelOrder = async (
  orderId: Types.ObjectId,
  user: AuthenticatedUser,
): Promise<OrderResponse> =>
  (await transactionSupportAvailable())
    ? cancelWithTransaction(orderId, user)
    : cancelWithoutTransaction(orderId, user);
