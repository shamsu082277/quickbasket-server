import type { ErrorRequestHandler } from "express";
import mongoose from "mongoose";
import { env } from "../config/env.js";
import { HTTP_STATUS } from "../constants/http-status.js";
import type { ApiResponse } from "../interfaces/api-response.interface.js";
import { AppError } from "../utils/app-error.js";

export const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, _next) => {
  const statusCode =
    error instanceof AppError
      ? error.statusCode
      : error instanceof mongoose.Error.ValidationError ||
          error instanceof mongoose.Error.CastError
        ? HTTP_STATUS.BAD_REQUEST
        : HTTP_STATUS.INTERNAL_SERVER_ERROR;
  const message =
    error instanceof Error && statusCode < 500
      ? error.message
      : statusCode === 500
        ? "Internal server error"
        : "Request failed";

  if (statusCode >= 500) {
    console.error(error);
  }

  const response: ApiResponse<never> = {
    status: "error",
    message,
    ...(env.NODE_ENV === "development" && error instanceof Error
      ? { stack: error.stack }
      : {}),
  };

  res.status(statusCode).json(response);
};
