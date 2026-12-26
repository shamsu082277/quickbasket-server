import { Router } from "express";
import { authenticate } from "../../middlewares/authenticate.js";
import { requireAdmin } from "../../middlewares/authorize.js";
import {
  getCurrentUserController,
  getPublicProfileController,
  getCustomersController,
  getManagersController,
  loginController,
  logoutController,
  approveManagerController,
  registerController,
  googleLoginController,
  updateCurrentUserController,
} from "./auth.controller.js";

const authRouter = Router();

authRouter.post("/register", registerController);
authRouter.post("/login", loginController);
authRouter.post("/google", googleLoginController);
authRouter.get("/profiles/:username", getPublicProfileController);
authRouter.post("/logout", authenticate, logoutController);
authRouter.get("/me", authenticate, getCurrentUserController);
authRouter.patch("/me", authenticate, updateCurrentUserController);
authRouter.get("/managers", authenticate, requireAdmin, getManagersController);
authRouter.get("/customers", authenticate, requireAdmin, getCustomersController);
authRouter.patch(
  "/managers/:managerId/approve",
  authenticate,
  requireAdmin,
  approveManagerController,
);

export default authRouter;
