import { Router } from "express";
import { authenticate } from "../../middlewares/authenticate.js";
import { requireOrderAccess } from "../../middlewares/authorize-resource.js";
import { requireShopAccess } from "../../middlewares/authorize-resource.js";
import { requireAdmin, requireRoles } from "../../middlewares/authorize.js";
import {
  cancelOrderController,
  checkoutController,
  getAdminOrdersController,
  getCustomerOrdersController,
  getOrderController,
  getShopOrdersController,
  updateOrderStatusController,
} from "./order.controller.js";

const orderRouter = Router();

orderRouter.post("/", authenticate, requireRoles("customer"), checkoutController);
orderRouter.get(
  "/admin",
  authenticate,
  requireAdmin,
  getAdminOrdersController,
);
orderRouter.get(
  "/shop/:shopId",
  authenticate,
  requireRoles("manager", "admin"),
  requireShopAccess,
  getShopOrdersController,
);
orderRouter.get(
  "/me",
  authenticate,
  requireRoles("customer"),
  getCustomerOrdersController,
);
orderRouter.get(
  "/history",
  authenticate,
  requireRoles("customer"),
  getCustomerOrdersController,
);
orderRouter.patch(
  "/:orderId/cancel",
  authenticate,
  requireRoles("customer"),
  cancelOrderController,
);
orderRouter.patch(
  "/:orderId/status",
  authenticate,
  requireRoles("manager", "admin"),
  requireOrderAccess,
  updateOrderStatusController,
);
orderRouter.get(
  "/:orderId",
  authenticate,
  requireOrderAccess,
  getOrderController,
);

export default orderRouter;
