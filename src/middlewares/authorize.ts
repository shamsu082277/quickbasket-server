import type { RequestHandler } from "express";
import type { UserRole } from "../modules/user/user.interface.js";
import { HTTP_STATUS } from "../constants/http-status.js";
import { AppError } from "../utils/app-error.js";

export const requireRoles = (...roles: UserRole[]): RequestHandler => (req, _res, next) => {
  if (!req.authUser) {
    throw new AppError("Authentication required", HTTP_STATUS.UNAUTHORIZED);
  }
  if (!roles.includes(req.authUser.role)) {
    throw new AppError("Insufficient permissions", HTTP_STATUS.FORBIDDEN);
  }
  next();
};

export const requireAdmin = requireRoles("admin");
