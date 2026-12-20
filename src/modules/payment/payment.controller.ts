import type { RequestHandler } from "express";
import { Types } from "mongoose";
import { HTTP_STATUS } from "../../constants/http-status.js";
import type { ApiResponse } from "../../interfaces/api-response.interface.js";
import type { AuthenticatedUser } from "../../interfaces/authenticated-user.interface.js";
import { AppError } from "../../utils/app-error.js";
import { env } from "../../config/env.js";
import {
  getAdminPaymentHistory,
  getCustomerPaymentHistory,
  getShopPaymentHistory,
  initiatePayment,
  isSslCommerzConfigured,
  processPaymentCallback,
  verifyPayment,
  type PaymentPagination,
  type PaymentPage,
  type PaymentResponse,
} from "./payment.service.js";
import {
  paymentCallbackOutcomeSchema,
  paymentCallbackSchema,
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
  const response: ApiResponse<{ cashOnDelivery: true; sslCommerz: boolean }> = {
    status: "success",
    message: "Payment methods loaded",
    data: { cashOnDelivery: true, sslCommerz: isSslCommerzConfigured() },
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

export const paymentCallbackController: RequestHandler = async (req, res) => {
  const outcome = paymentCallbackOutcomeSchema.parse(req.params.outcome);
  const { val_id: valId, tran_id: transactionId } = paymentCallbackSchema.parse(req.body);
  const payment = await processPaymentCallback(transactionId, valId);
  if (outcome !== "ipn" && env.FRONTEND_URL) {
    const resultUrl = new URL("/checkout/payment-result", env.FRONTEND_URL);
    resultUrl.searchParams.set("orderId", payment.orderId);
    res.redirect(HTTP_STATUS.SEE_OTHER, resultUrl.toString());
    return;
  }
  const response: ApiResponse<{ accepted: true; verified: boolean }> = {
    status: "success",
    message: valId
      ? "Payment callback verified with the provider"
      : "Callback received; payment remains pending until provider verification",
    data: { accepted: true, verified: payment.status !== "pending" },
  };
  res.status(payment.status === "pending" ? HTTP_STATUS.ACCEPTED : HTTP_STATUS.OK).json(response);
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
