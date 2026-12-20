import express, { Router } from "express";
import { authenticate } from "../../middlewares/authenticate.js";
import { requireShopAccess } from "../../middlewares/authorize-resource.js";
import { requireAdmin, requireRoles } from "../../middlewares/authorize.js";
import {
  getAdminPaymentHistoryController,
  getCustomerPaymentHistoryController,
  getShopPaymentHistoryController,
  initiatePaymentController,
  getPaymentMethodsController,
  paymentCallbackController,
  verifyPaymentController,
} from "./payment.controller.js";

const paymentRouter = Router();

paymentRouter.get("/methods", getPaymentMethodsController);
paymentRouter.post(
  "/callback/:outcome",
  express.urlencoded({ extended: false, limit: "10kb" }),
  paymentCallbackController,
);
paymentRouter.post(
  "/orders/:orderId/initiate",
  authenticate,
  requireRoles("customer"),
  initiatePaymentController,
);
paymentRouter.post(
  "/:paymentId/verify",
  authenticate,
  requireRoles("customer"),
  verifyPaymentController,
);
paymentRouter.get(
  "/admin",
  authenticate,
  requireAdmin,
  getAdminPaymentHistoryController,
);
paymentRouter.get(
  "/shop/:shopId",
  authenticate,
  requireRoles("manager", "admin"),
  requireShopAccess,
  getShopPaymentHistoryController,
);
paymentRouter.get(
  "/me",
  authenticate,
  requireRoles("customer"),
  getCustomerPaymentHistoryController,
);

export default paymentRouter;
