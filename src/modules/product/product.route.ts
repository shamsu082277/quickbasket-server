import { Router } from "express";
import { authenticate } from "../../middlewares/authenticate.js";
import { requireShopAccess } from "../../middlewares/authorize-resource.js";
import { requireProductShopAccess } from "../../middlewares/authorize-resource.js";
import { requireRoles } from "../../middlewares/authorize.js";
import {
  createProductController,
  deleteProductController,
  getManagedProductsController,
  getProductController,
  getProductsController,
  getShopProductsController,
  updateProductController,
  updateStockController,
} from "./product.controller.js";

const productRouter = Router();

productRouter.get("/search", getProductsController);
productRouter.get("/manage/shop/:shopId", authenticate, requireShopAccess, getManagedProductsController);
productRouter.get("/shop/:shopId", getShopProductsController);
productRouter.post(
  "/shop/:shopId",
  authenticate,
  requireRoles("admin", "manager"),
  requireShopAccess,
  createProductController,
);
productRouter.patch(
  "/:productId/stock",
  authenticate,
  requireRoles("admin", "manager"),
  requireProductShopAccess,
  updateStockController,
);
productRouter.patch(
  "/:productId",
  authenticate,
  requireRoles("admin", "manager"),
  requireProductShopAccess,
  updateProductController,
);
productRouter.delete(
  "/:productId",
  authenticate,
  requireRoles("admin", "manager"),
  requireProductShopAccess,
  deleteProductController,
);
productRouter.get("/:productId", getProductController);
productRouter.get("/", getProductsController);

export default productRouter;
