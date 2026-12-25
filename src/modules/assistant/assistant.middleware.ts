import type { RequestHandler } from "express";
import { Types } from "mongoose";
import { env } from "../../config/env.js";
import { HTTP_STATUS } from "../../constants/http-status.js";
import { AppError } from "../../utils/app-error.js";
import { AssistantRateLimit } from "./assistant-rate-limit.model.js";

const isDuplicateKeyError = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  error.code === 11000;

export const rateLimitAssistant: RequestHandler = async (req, _res, next) => {
  if (!req.authUser) {
    throw new AppError("Authentication required", HTTP_STATUS.UNAUTHORIZED);
  }

  const now = new Date();
  const windowStart = new Date(Math.floor(now.getTime() / 60_000) * 60_000);
  const filter = { user: req.authUser._id, windowStart };
  const incrementRequest = () =>
    AssistantRateLimit.findOneAndUpdate(
      filter,
      {
        $inc: { count: 1 },
        $setOnInsert: {
          expiresAt: new Date(windowStart.getTime() + 2 * 60_000),
        },
      },
      { returnDocument: "after", upsert: true },
    ).select("count");

  let requestCount: number;
  try {
    const counter = await incrementRequest();
    if (!counter) throw new AppError("Assistant rate limit could not be checked", HTTP_STATUS.INTERNAL_SERVER_ERROR);
    requestCount = counter.count;
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;
    const counter = await incrementRequest();
    if (!counter) throw new AppError("Assistant rate limit could not be checked", HTTP_STATUS.INTERNAL_SERVER_ERROR);
    requestCount = counter.count;
  }

  if (requestCount > env.GEMINI_REQUESTS_PER_MINUTE) {
    throw new AppError("Assistant request limit exceeded", HTTP_STATUS.TOO_MANY_REQUESTS);
  }
  next();
};
