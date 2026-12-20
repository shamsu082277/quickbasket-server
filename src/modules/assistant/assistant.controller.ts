import type { RequestHandler } from "express";
import { HTTP_STATUS } from "../../constants/http-status.js";
import type { ApiResponse } from "../../interfaces/api-response.interface.js";
import { getGroceryRecommendation, type AssistantReply } from "./assistant.service.js";
import { assistantRequestSchema } from "./assistant.validation.js";

export const groceryAssistantController: RequestHandler = async (req, res) => {
  const { message } = assistantRequestSchema.parse(req.body);
  const result = await getGroceryRecommendation(message);
  const response: ApiResponse<AssistantReply> = {
    status: "success",
    message: "Grocery recommendations generated",
    data: result,
  };
  res.status(HTTP_STATUS.OK).json(response);
};
