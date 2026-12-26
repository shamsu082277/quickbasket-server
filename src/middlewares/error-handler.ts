import type { ErrorRequestHandler } from "express";
import mongoose from "mongoose";
import { ZodError } from "zod";
import { env } from "../config/env.js";
import { HTTP_STATUS } from "../constants/http-status.js";
import type { ApiResponse } from "../interfaces/api-response.interface.js";
import { AppError } from "../utils/app-error.js";

export const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, _next) => {
  const isDuplicateKey =
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000;
  const isPayloadTooLarge =
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    error.status === HTTP_STATUS.PAYLOAD_TOO_LARGE;
  let statusCode: number = HTTP_STATUS.INTERNAL_SERVER_ERROR;
  if (error instanceof AppError) {
    statusCode = error.statusCode;
  } else if (isPayloadTooLarge) {
    statusCode = HTTP_STATUS.PAYLOAD_TOO_LARGE;
  } else if (isDuplicateKey) {
    statusCode = HTTP_STATUS.CONFLICT;
  } else if (
    error instanceof ZodError ||
    error instanceof mongoose.Error.ValidationError ||
    error instanceof mongoose.Error.CastError
  ) {
    statusCode = HTTP_STATUS.BAD_REQUEST;
  }
  const message =
    error instanceof ZodError
      ? error.issues.map((issue) => issue.message).join("; ")
      : isPayloadTooLarge
        ? "Request payload is too large"
        : isDuplicateKey
          ? "A record with these details already exists"
          : error instanceof Error && statusCode < HTTP_STATUS.INTERNAL_SERVER_ERROR
            ? error.message
            : statusCode === HTTP_STATUS.INTERNAL_SERVER_ERROR
              ? "Internal server error"
              : "Request failed";

  if (statusCode >= HTTP_STATUS.INTERNAL_SERVER_ERROR) {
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
