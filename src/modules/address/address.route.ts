import { Router } from "express";
import { authenticate } from "../../middlewares/authenticate.js";
import { requireRoles } from "../../middlewares/authorize.js";
import {
  createAddressController,
  deleteAddressController,
  getAddressesController,
  updateAddressController,
} from "./address.controller.js";

const addressRouter = Router();

addressRouter.use(authenticate, requireRoles("customer"));
addressRouter.post("/", createAddressController);
addressRouter.get("/", getAddressesController);
addressRouter.patch("/:addressId", updateAddressController);
addressRouter.delete("/:addressId", deleteAddressController);

export default addressRouter;
