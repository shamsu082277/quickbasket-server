import { Router } from "express";
import { authenticate } from "../../middlewares/authenticate.js";
import { requireShopAccess } from "../../middlewares/authorize-resource.js";
import { requireAdmin, requireRoles } from "../../middlewares/authorize.js";
import {
  assignShopManagerController,
  createShopController,
  discoverShopsController,
  getAllShopsController,
  getManagedShopsController,
  getShopController,
  updateShopAvailabilityController,
  updateShopController,
  updateShopLocationController,
} from "./shop.controller.js";

const shopRouter = Router();

shopRouter.get("/nearby", discoverShopsController);
shopRouter.get("/mine", authenticate, requireRoles("manager"), getManagedShopsController);
shopRouter.get("/admin", authenticate, requireAdmin, getAllShopsController);
shopRouter.post("/", authenticate, requireRoles("admin", "manager"), createShopController);
shopRouter.patch(
  "/:shopId/manager",
  authenticate,
  requireAdmin,
  assignShopManagerController,
);
shopRouter.patch(
  "/:shopId/location",
  authenticate,
  requireRoles("admin", "manager"),
  requireShopAccess,
  updateShopLocationController,
);
shopRouter.patch(
  "/:shopId/availability",
  authenticate,
  requireRoles("admin", "manager"),
  requireShopAccess,
  updateShopAvailabilityController,
);
shopRouter.patch(
  "/:shopId",
  authenticate,
  requireRoles("admin", "manager"),
  requireShopAccess,
  updateShopController,
);
shopRouter.get("/:shopId", getShopController);

export default shopRouter;
