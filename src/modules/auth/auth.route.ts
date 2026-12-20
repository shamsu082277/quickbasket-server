import { Router } from "express";
import { authenticate } from "../../middlewares/authenticate.js";
import {
  getCurrentUserController,
  loginController,
  logoutController,
  registerController,
  updateCurrentUserController,
} from "./auth.controller.js";

const authRouter = Router();

authRouter.post("/register", registerController);
authRouter.post("/login", loginController);
authRouter.post("/logout", authenticate, logoutController);
authRouter.get("/me", authenticate, getCurrentUserController);
authRouter.patch("/me", authenticate, updateCurrentUserController);

export default authRouter;
