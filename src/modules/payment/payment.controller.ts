import type { RequestHandler } from "express";
import { Types } from "mongoose";
import { HTTP_STATUS } from "../../constants/http-status.js";
import type { ApiResponse } from "../../interfaces/api-response.interface.js";
import type { AuthenticatedUser } from "../../interfaces/authenticated-user.interface.js";
import { AppError } from "../../utils/app-error.js";
import {
  cancelPaymentAttempt,
  getAdminPaymentHistory,
  getCustomerPaymentHistory,
  getShopPaymentHistory,
  initiatePayment,
  isStripeConfigured,
  processStripeWebhook,
  getPaymentStatusForOrder,
  verifyPayment,
  type PaymentPagination,
  type PaymentPage,
  type PaymentResponse,
} from "./payment.service.js";
import {
  paymentHistoryQuerySchema,
  initiatePaymentSchema,
  paymentIdSchema,
  verifyPaymentSchema,
} from "./payment.validation.js";

const authenticatedUser = (req: Express.Request): AuthenticatedUser => {
  if (!req.authUser) {
    throw new AppError("Authentication required", HTTP_STATUS.UNAUTHORIZED);
  }
  return req.authUser;
};

const parseId = (id: unknown): Types.ObjectId =>
  new Types.ObjectId(paymentIdSchema.parse(id));

export const getPaymentMethodsController: RequestHandler = async (_req, res) => {
  const response: ApiResponse<{ cashOnDelivery: true; stripe: boolean }> = {
    status: "success",
    message: "Payment methods loaded",
    data: { cashOnDelivery: true, stripe: isStripeConfigured() },
  };
  res.status(HTTP_STATUS.OK).json(response);
};

export const initiatePaymentController: RequestHandler = async (req, res) => {
  initiatePaymentSchema.parse(req.body ?? {});
  const result = await initiatePayment(
    parseId(req.params.orderId),
    authenticatedUser(req)._id,
  );
  const response: ApiResponse<PaymentPage> = {
    status: "success",
    message: "Payment checkout initialized",
    data: result,
  };
  res.status(HTTP_STATUS.OK).json(response);
};


export const stripeWebhookController: RequestHandler = async (req, res) => {
  const signature = req.header("stripe-signature");
  if (!signature) {
    throw new AppError("Missing Stripe signature", HTTP_STATUS.BAD_REQUEST);
  }
  if (!Buffer.isBuffer(req.body)) {
    throw new AppError("Stripe webhook requires the raw request body", HTTP_STATUS.BAD_REQUEST);
  }
  await processStripeWebhook(req.body, signature);
  res.status(HTTP_STATUS.OK).json({ received: true });
};

export const verifyPaymentController: RequestHandler = async (req, res) => {
  const { val_id: valId } = verifyPaymentSchema.parse(req.body);
  const payment = await verifyPayment(
    parseId(req.params.paymentId),
    authenticatedUser(req)._id,
    valId,
  );
  const response: ApiResponse<PaymentResponse> = {
    status: "success",
    message: "Payment verification complete",
    data: payment,
  };
  res.status(HTTP_STATUS.OK).json(response);
};

export const getPaymentStatusForOrderController: RequestHandler = async (req, res) => {
  const orderId = new Types.ObjectId(paymentIdSchema.parse(req.params.orderId));
  const payment = await getPaymentStatusForOrder(orderId, authenticatedUser(req)._id);
  const response: ApiResponse<PaymentResponse> = {
    status: "success",
    message: "Payment status loaded",
    data: payment,
  };
  res.status(HTTP_STATUS.OK).json(response);
};

export const cancelPaymentAttemptController: RequestHandler = async (req, res) => {
  const orderId = new Types.ObjectId(paymentIdSchema.parse(req.params.orderId));
  const payment = await cancelPaymentAttempt(orderId, authenticatedUser(req)._id);
  const response: ApiResponse<PaymentResponse> = {
    status: "success",
    message: "Payment attempt cancelled",
    data: payment,
  };
  res.status(HTTP_STATUS.OK).json(response);
};

export const getCustomerPaymentHistoryController: RequestHandler = async (req, res) => {
  const payments = await getCustomerPaymentHistory(
    authenticatedUser(req)._id,
    paymentHistoryQuerySchema.parse(req.query),
  );
  const response: ApiResponse<PaymentPagination> = {
    status: "success",
    message: "Payment history loaded",
    data: payments,
  };
  res.status(HTTP_STATUS.OK).json(response);
};

export const getShopPaymentHistoryController: RequestHandler = async (req, res) => {
  const payments = await getShopPaymentHistory(
    parseId(req.params.shopId),
    authenticatedUser(req),
    paymentHistoryQuerySchema.parse(req.query),
  );
  const response: ApiResponse<PaymentPagination> = {
    status: "success",
    message: "Shop payment history loaded",
    data: payments,
  };
  res.status(HTTP_STATUS.OK).json(response);
};

export const getAdminPaymentHistoryController: RequestHandler = async (req, res) => {
  const payments = await getAdminPaymentHistory(paymentHistoryQuerySchema.parse(req.query));
  const response: ApiResponse<PaymentPagination> = {
    status: "success",
    message: "Payment history loaded",
    data: payments,
  };
  res.status(HTTP_STATUS.OK).json(response);
};
