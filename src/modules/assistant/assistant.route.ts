import { Router } from "express";
import { authenticate } from "../../middlewares/authenticate.js";
import { requireRoles } from "../../middlewares/authorize.js";
import { groceryAssistantController } from "./assistant.controller.js";
import { rateLimitAssistant } from "./assistant.middleware.js";

const assistantRouter = Router();

assistantRouter.post(
  "/grocery-recommendations",
  authenticate,
  requireRoles("customer"),
  rateLimitAssistant,
  groceryAssistantController,
);

export default assistantRouter;
