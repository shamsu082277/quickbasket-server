import { Router } from "express";
import { authenticate } from "../../middlewares/authenticate.js";
import { requireShopAccess } from "../../middlewares/authorize-resource.js";
import { requireAdmin, requireRoles } from "../../middlewares/authorize.js";
import {
  cancelPaymentAttemptController,
  getAdminPaymentHistoryController,
  getCustomerPaymentHistoryController,
  getShopPaymentHistoryController,
  initiatePaymentController,
  getPaymentMethodsController,
  verifyPaymentController,
  getPaymentStatusForOrderController,
} from "./payment.controller.js";

const paymentRouter = Router();

paymentRouter.get("/methods", getPaymentMethodsController);
paymentRouter.get(
  "/orders/:orderId/status",
  authenticate,
  requireRoles("customer"),
  getPaymentStatusForOrderController,
);
paymentRouter.post(
  "/orders/:orderId/initiate",
  authenticate,
  requireRoles("customer"),
  initiatePaymentController,
);
paymentRouter.post(
  "/orders/:orderId/cancel",
  authenticate,
  requireRoles("customer"),
  cancelPaymentAttemptController,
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
