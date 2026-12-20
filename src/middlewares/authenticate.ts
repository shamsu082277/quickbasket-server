import type { RequestHandler } from "express";
import jwt, { type JwtPayload } from "jsonwebtoken";
import { JWT_ALGORITHM, JWT_AUDIENCE, JWT_ISSUER } from "../constants/auth.js";
import { HTTP_STATUS } from "../constants/http-status.js";
import { env } from "../config/env.js";
import type { AuthenticatedUser } from "../interfaces/authenticated-user.interface.js";
import { User } from "../modules/user/user.model.js";
import { AppError } from "../utils/app-error.js";

export const authenticate: RequestHandler = async (req, _res, next) => {
  const authorization = req.get("authorization");
  const [scheme, token, ...extra] = authorization?.split(" ") ?? [];

  if (scheme !== "Bearer" || !token || extra.length > 0) {
    throw new AppError("Authentication required", HTTP_STATUS.UNAUTHORIZED);
  }

  let payload: JwtPayload;
  try {
    const verified = jwt.verify(token, env.JWT_SECRET, {
      algorithms: [JWT_ALGORITHM],
      audience: JWT_AUDIENCE,
      issuer: JWT_ISSUER,
    });
    if (typeof verified === "string" || typeof verified.sub !== "string") {
      throw new AppError("Invalid authentication token", HTTP_STATUS.UNAUTHORIZED);
    }
    payload = verified;
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    if (error instanceof jwt.JsonWebTokenError) {
      throw new AppError("Invalid or expired authentication token", HTTP_STATUS.UNAUTHORIZED);
    }
    throw error;
  }

  if (!Number.isInteger(payload.tokenVersion)) {
    throw new AppError("Invalid authentication token", HTTP_STATUS.UNAUTHORIZED);
  }

  const user = await User.findById(payload.sub).select("_id role accountStatus tokenVersion");
  const tokenVersion = user?.tokenVersion ?? 0;
  if (
    !user ||
    user.accountStatus !== "active" ||
    tokenVersion !== payload.tokenVersion
  ) {
    throw new AppError("Authentication is no longer valid", HTTP_STATUS.UNAUTHORIZED);
  }

  const authenticatedUser: AuthenticatedUser = {
    _id: user._id,
    role: user.role,
    accountStatus: user.accountStatus,
    tokenVersion,
  };
  req.authUser = authenticatedUser;
  next();
};
