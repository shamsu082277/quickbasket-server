import { Router } from "express";
import { authenticate } from "../../middlewares/authenticate.js";
import { requireShopAccess } from "../../middlewares/authorize-resource.js";
import { requireAdmin, requireRoles } from "../../middlewares/authorize.js";
import {
  getAdminDashboardController,
  getCustomerDashboardController,
  getManagerDashboardController,
} from "./analytics.controller.js";

const analyticsRouter = Router();

analyticsRouter.get(
  "/admin",
  authenticate,
  requireAdmin,
  getAdminDashboardController,
);
analyticsRouter.get(
  "/shops/:shopId",
  authenticate,
  requireRoles("manager", "admin"),
  requireShopAccess,
  getManagerDashboardController,
);
analyticsRouter.get(
  "/me",
  authenticate,
  requireRoles("customer"),
  getCustomerDashboardController,
);

export default analyticsRouter;
