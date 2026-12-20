import type { RequestHandler } from "express";
import { HTTP_STATUS } from "../constants/http-status.js";
import type { ApiResponse } from "../interfaces/api-response.interface.js";

export const notFoundHandler: RequestHandler = (req, res) => {
  const response: ApiResponse<never> = {
    status: "error",
    message: `Route ${req.method} ${req.originalUrl} not found`,
  };
  res.status(HTTP_STATUS.NOT_FOUND).json(response);
};
