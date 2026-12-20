import { randomUUID } from "node:crypto";
import { Types, type HydratedDocument } from "mongoose";
import { z } from "zod";
import { env } from "../../config/env.js";
import { HTTP_STATUS } from "../../constants/http-status.js";
import type { AuthenticatedUser } from "../../interfaces/authenticated-user.interface.js";
import { Order } from "../order/order.model.js";
import { Payment } from "./payment.model.js";
import type { IPayment, PaymentStatus } from "./payment.interface.js";
import type { PaymentHistoryQuery } from "./payment.validation.js";
import { Shop } from "../shop/shop.model.js";
import { User } from "../user/user.model.js";
import { AppError } from "../../utils/app-error.js";

type PaymentDocument = HydratedDocument<IPayment>;

export interface PaymentResponse {
  id: string;
  orderId: string;
  method: IPayment["method"];
  status: PaymentStatus;
  amount: number;
  currency: string;
  transactionId?: string;
}

export interface PaymentPage {
  payment: PaymentResponse;
  checkoutUrl: string;
}

export interface PaymentPagination {
  payments: PaymentResponse[];
  pagination: {
    currentPage: number;
    totalPages: number;
    totalPayments: number;
    pageSize: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
}

const validationResponseSchema = z
  .object({
    status: z.string(),
    tran_id: z.string(),
    currency: z.string(),
    amount: z.union([z.string(), z.number().finite()]),
    val_id: z.string().optional(),
  })
  .passthrough();

const initResponseSchema = z
  .object({
    status: z.string(),
    GatewayPageURL: z.string().url().optional(),
  })
  .passthrough();

const serializePayment = (payment: PaymentDocument): PaymentResponse => ({
  id: payment._id.toString(),
  orderId: payment.order.toString(),
  method: payment.method,
  status: payment.status,
  amount: payment.amount,
  currency: payment.currency,
  ...(payment.providerReference ? { transactionId: payment.providerReference } : {}),
});

const getSslCommerzConfig = () => {
  const { SSLCOMMERZ_STORE_ID, SSLCOMMERZ_STORE_PASSWORD } = env;
  const callbackUrls = [
    env.SSLCOMMERZ_SUCCESS_URL,
    env.SSLCOMMERZ_FAIL_URL,
    env.SSLCOMMERZ_CANCEL_URL,
    env.SSLCOMMERZ_IPN_URL,
  ];
  if (!SSLCOMMERZ_STORE_ID || !SSLCOMMERZ_STORE_PASSWORD || callbackUrls.some((url) => !url)) {
    throw new AppError("SSLCommerz is not configured", HTTP_STATUS.SERVICE_UNAVAILABLE);
  }
  return {
    storeId: SSLCOMMERZ_STORE_ID,
    storePassword: SSLCOMMERZ_STORE_PASSWORD,
    successUrl: env.SSLCOMMERZ_SUCCESS_URL!,
    failUrl: env.SSLCOMMERZ_FAIL_URL!,
    cancelUrl: env.SSLCOMMERZ_CANCEL_URL!,
    ipnUrl: env.SSLCOMMERZ_IPN_URL!,
    baseUrl: env.SSLCOMMERZ_BASE_URL.replace(/\/+$/, ""),
  };
};

export const isSslCommerzConfigured = (): boolean =>
  Boolean(
    env.SSLCOMMERZ_STORE_ID &&
      env.SSLCOMMERZ_STORE_PASSWORD &&
      env.SSLCOMMERZ_SUCCESS_URL &&
      env.SSLCOMMERZ_FAIL_URL &&
      env.SSLCOMMERZ_CANCEL_URL &&
      env.SSLCOMMERZ_IPN_URL,
  );

const parseProviderResponse = async (response: Response): Promise<unknown> => {
  if (!response.ok) {
    throw new AppError("Payment provider request failed", HTTP_STATUS.BAD_GATEWAY);
  }
  try {
    return await response.json();
  } catch {
    throw new AppError("Payment provider returned an invalid response", HTTP_STATUS.BAD_GATEWAY);
  }
};

const requestProvider = async (url: string, init: RequestInit): Promise<unknown> => {
  let response: Response;
  try {
    response = await fetch(url, { ...init, signal: AbortSignal.timeout(10_000) });
  } catch (error) {
    console.error("SSLCommerz request failed", error);
    throw new AppError("Payment provider is unavailable", HTTP_STATUS.BAD_GATEWAY);
  }
  return parseProviderResponse(response);
};

const validateWithProvider = async (
  valId: string,
): Promise<z.infer<typeof validationResponseSchema>> => {
  const config = getSslCommerzConfig();
  const url = new URL(`${config.baseUrl}/validator/api/validationserverAPI.php`);
  url.search = new URLSearchParams({
    val_id: valId,
    store_id: config.storeId,
    store_passwd: config.storePassword,
    format: "json",
  }).toString();
  const body = await requestProvider(url.toString(), { method: "GET" });
  const parsed = validationResponseSchema.safeParse(body);
  if (!parsed.success) {
    throw new AppError("Payment provider returned an invalid validation response", HTTP_STATUS.BAD_GATEWAY);
  }
  return parsed.data;
};

const applyVerifiedStatus = async (
  payment: PaymentDocument,
  orderTotal: number,
  valId: string,
  transactionId: string,
): Promise<PaymentResponse> => {
  const verified = await validateWithProvider(valId);
  if (
    verified.val_id !== undefined && verified.val_id !== valId ||
    verified.tran_id !== transactionId ||
    payment.providerReference !== transactionId ||
    verified.currency.toUpperCase() !== payment.currency ||
    Math.abs(Number(verified.amount) - payment.amount) >= 0.01 ||
    Math.abs(payment.amount - orderTotal) >= 0.01
  ) {
    throw new AppError("Payment verification details do not match the order", HTTP_STATUS.CONFLICT);
  }

  const statusValue = verified.status.toUpperCase();
  const status: PaymentStatus =
    statusValue === "VALID" || statusValue === "VALIDATED"
      ? "paid"
      : statusValue === "CANCELLED" || statusValue === "CANCELED"
        ? "cancelled"
        : statusValue === "FAILED" || statusValue === "FAIL"
          ? "failed"
          : (() => {
              throw new AppError("Payment has not been verified", HTTP_STATUS.CONFLICT);
            })();

  const order = await Order.findById(payment.order).select("status");
  if (!order) throw new AppError("Order not found", HTTP_STATUS.NOT_FOUND);
  if (status === "paid" && order.status === "cancelled") {
    throw new AppError("Cancelled orders cannot be paid", HTTP_STATUS.CONFLICT);
  }
  const updated = await Payment.findOneAndUpdate(
    { _id: payment._id, providerReference: transactionId, status: "pending" },
    {
      $set: {
        status,
        providerValidationId: valId,
        ...(status === "paid" ? { paidAt: new Date() } : {}),
      },
    },
    { new: true },
  );
  if (updated) return serializePayment(updated);

  const latest = await Payment.findById(payment._id);
  if (latest?.status === status && latest.providerReference === transactionId) {
    return serializePayment(latest);
  }
  throw new AppError("Payment status changed before verification completed", HTTP_STATUS.CONFLICT);
};

export const initiatePayment = async (
  orderId: Types.ObjectId,
  customerId: Types.ObjectId,
): Promise<PaymentPage> => {
  const order = await Order.findOne({ _id: orderId, customer: customerId });
  if (!order) throw new AppError("Order not found", HTTP_STATUS.NOT_FOUND);
  if (order.status === "cancelled") {
    throw new AppError("Cancelled orders cannot be paid", HTTP_STATUS.CONFLICT);
  }

  const payment = await Payment.findOne({ order: order._id, customer: customerId });
  if (!payment) throw new AppError("Payment record not found", HTTP_STATUS.NOT_FOUND);
  if (payment.method === "cash_on_delivery") {
    throw new AppError("Cash on delivery does not require online payment", HTTP_STATUS.BAD_REQUEST);
  }
  if (payment.status === "paid") {
    throw new AppError("Order is already paid", HTTP_STATUS.CONFLICT);
  }
  if (payment.status === "pending" && payment.redirectUrl) {
    return { payment: serializePayment(payment), checkoutUrl: payment.redirectUrl };
  }
  if (payment.status === "pending" && payment.providerReference) {
    throw new AppError("Payment initiation is already in progress", HTTP_STATUS.CONFLICT);
  }

  const config = getSslCommerzConfig();
  const customer = await User.findById(customerId).select("name email");
  if (!customer) throw new AppError("User not found", HTTP_STATUS.NOT_FOUND);
  const transactionId = `QB${randomUUID().replace(/-/g, "")}`;
  const previousReference = payment.providerReference;
  const reservationFilter: Record<string, unknown> = {
    _id: payment._id,
    status: payment.status,
  };
  if (previousReference) reservationFilter.providerReference = previousReference;
  else reservationFilter.providerReference = { $exists: false };

  const reservedPayment = await Payment.findOneAndUpdate(
    reservationFilter,
    {
      $set: {
        status: "pending",
        provider: "sslcommerz",
        providerReference: transactionId,
      },
      $unset: { redirectUrl: 1, paidAt: 1 },
    },
    { new: true },
  );
  if (!reservedPayment) {
    throw new AppError("Payment changed during initiation; please retry", HTTP_STATUS.CONFLICT);
  }

  const form = new URLSearchParams({
    store_id: config.storeId,
    store_passwd: config.storePassword,
    total_amount: payment.amount.toFixed(2),
    currency: payment.currency,
    tran_id: transactionId,
    success_url: config.successUrl,
    fail_url: config.failUrl,
    cancel_url: config.cancelUrl,
    ipn_url: config.ipnUrl,
    shipping_method: "NO",
    product_name: order.items.map((item) => item.name).join(", ").slice(0, 255),
    product_category: "Grocery",
    product_profile: "general",
    cus_name: order.deliveryAddress.recipientName,
    cus_email: customer.email,
    cus_add1: order.deliveryAddress.streetAddress,
    cus_city: order.deliveryAddress.city ?? order.deliveryAddress.locality,
    cus_country: "Bangladesh",
    cus_phone: order.contactNumber,
  });

  let responseBody: unknown;
  try {
    responseBody = await requestProvider(`${config.baseUrl}/gwprocess/v4/api.php`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: form,
    });
  } catch (error) {
    await Payment.updateOne(
      { _id: payment._id, providerReference: transactionId, status: "pending" },
      { $set: { status: "failed" } },
    );
    throw error;
  }
  const providerResponse = initResponseSchema.safeParse(responseBody);
  const checkoutUrl = providerResponse.data?.GatewayPageURL;
  const validGatewayUrl =
    checkoutUrl !== undefined &&
    (() => {
      const url = new URL(checkoutUrl);
      return (
        url.protocol === "https:" &&
        (url.hostname === "sslcommerz.com" || url.hostname.endsWith(".sslcommerz.com"))
      );
    })();

  if (!providerResponse.success || providerResponse.data.status !== "SUCCESS" || !validGatewayUrl) {
    await Payment.updateOne(
      { _id: payment._id, providerReference: transactionId, status: "pending" },
      { $set: { status: "failed" } },
    );
    throw new AppError("Payment provider could not start checkout", HTTP_STATUS.BAD_GATEWAY);
  }

  const updatedPayment = await Payment.findOneAndUpdate(
    { _id: payment._id, providerReference: transactionId, status: "pending" },
    { $set: { redirectUrl: checkoutUrl } },
    { new: true },
  );
  if (!updatedPayment) {
    const latest = await Payment.findById(payment._id);
    if (latest?.status === "paid") {
      return { payment: serializePayment(latest), checkoutUrl };
    }
    throw new AppError("Payment status changed during initiation", HTTP_STATUS.CONFLICT);
  }
  return { payment: serializePayment(updatedPayment), checkoutUrl };
};

export const processPaymentCallback = async (
  transactionId: string,
  valId?: string,
): Promise<PaymentResponse> => {
  const payment = await Payment.findOne({
    provider: "sslcommerz",
    providerReference: transactionId,
  });
  if (!payment) throw new AppError("Payment transaction not found", HTTP_STATUS.NOT_FOUND);
  const order = await Order.findById(payment.order);
  if (!order) throw new AppError("Order not found", HTTP_STATUS.NOT_FOUND);
  return valId
    ? applyVerifiedStatus(payment, order.total, valId, transactionId)
    : serializePayment(payment);
};

export const verifyPayment = async (
  paymentId: Types.ObjectId,
  customerId: Types.ObjectId,
  valId: string,
): Promise<PaymentResponse> => {
  const payment = await Payment.findOne({ _id: paymentId, customer: customerId });
  if (!payment) throw new AppError("Payment not found", HTTP_STATUS.NOT_FOUND);
  if (!payment.providerReference || payment.provider !== "sslcommerz") {
    throw new AppError("This payment cannot be verified online", HTTP_STATUS.BAD_REQUEST);
  }
  const order = await Order.findById(payment.order);
  if (!order) throw new AppError("Order not found", HTTP_STATUS.NOT_FOUND);
  return applyVerifiedStatus(
    payment,
    order.total,
    valId,
    payment.providerReference,
  );
};

const getPaymentPage = async (
  filter: Record<string, unknown>,
  query: PaymentHistoryQuery,
): Promise<PaymentPagination> => {
  const [payments, totalPayments] = await Promise.all([
    Payment.find(filter)
      .sort({ createdAt: -1 })
      .skip((query.page - 1) * query.pageSize)
      .limit(query.pageSize),
    Payment.countDocuments(filter),
  ]);
  const totalPages = Math.ceil(totalPayments / query.pageSize);
  return {
    payments: payments.map(serializePayment),
    pagination: {
      currentPage: query.page,
      totalPages,
      totalPayments,
      pageSize: query.pageSize,
      hasNextPage: query.page < totalPages,
      hasPreviousPage: query.page > 1 && totalPayments > 0,
    },
  };
};

export const getCustomerPaymentHistory = (
  customerId: Types.ObjectId,
  query: PaymentHistoryQuery,
): Promise<PaymentPagination> => getPaymentPage({ customer: customerId }, query);

export const getShopPaymentHistory = async (
  shopId: Types.ObjectId,
  user: AuthenticatedUser,
  query: PaymentHistoryQuery,
): Promise<PaymentPagination> => {
  const filter =
    user.role === "admin"
      ? { _id: shopId }
      : { _id: shopId, manager: user._id };
  if (!(await Shop.exists(filter))) throw new AppError("Shop not found", HTTP_STATUS.NOT_FOUND);
  return getPaymentPage({ shop: shopId }, query);
};

export const getAdminPaymentHistory = (query: PaymentHistoryQuery): Promise<PaymentPagination> =>
  getPaymentPage({}, query);
