import type { RequestHandler } from "express";
import type { ApiResponse } from "../interfaces/api-response.interface.js";

export const notFoundHandler: RequestHandler = (req, res) => {
  const response: ApiResponse<never> = {
    status: "error",
    message: `Route ${req.method} ${req.originalUrl} not found`,
  };
  res.status(404).json(response);
};
