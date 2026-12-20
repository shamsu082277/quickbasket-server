import { Router } from "express";
import { authenticate } from "../../middlewares/authenticate.js";
import { requireRoles } from "../../middlewares/authorize.js";
import {
  addCartItemController,
  clearCartController,
  getCartController,
  removeCartItemController,
  updateCartItemController,
} from "./cart.controller.js";

const cartRouter = Router();

cartRouter.use(authenticate, requireRoles("customer"));
cartRouter.get("/", getCartController);
cartRouter.post("/items", addCartItemController);
cartRouter.patch("/items/:productId", updateCartItemController);
cartRouter.delete("/items/:productId", removeCartItemController);
cartRouter.delete("/", clearCartController);

export default cartRouter;
