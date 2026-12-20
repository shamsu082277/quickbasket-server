import { Router } from "express";
import { authenticate } from "../../middlewares/authenticate.js";
import { requireAdmin } from "../../middlewares/authorize.js";
import {
  createCategoryController,
  deactivateCategoryController,
  getCategoriesController,
  updateCategoryController,
} from "./category.controller.js";

const categoryRouter = Router();

categoryRouter.get("/", getCategoriesController);
categoryRouter.post("/", authenticate, requireAdmin, createCategoryController);
categoryRouter.patch("/:categoryId", authenticate, requireAdmin, updateCategoryController);
categoryRouter.delete("/:categoryId", authenticate, requireAdmin, deactivateCategoryController);

export default categoryRouter;
