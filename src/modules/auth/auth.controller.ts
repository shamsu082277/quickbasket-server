import type { RequestHandler } from "express";
import { HTTP_STATUS } from "../../constants/http-status.js";
import type { ApiResponse } from "../../interfaces/api-response.interface.js";
import type { AuthenticatedUser } from "../../interfaces/authenticated-user.interface.js";
import { AppError } from "../../utils/app-error.js";
import {
  getProfile,
  login,
  logout,
  register,
  updateProfile,
  type AuthResult,
  type PublicUser,
} from "./auth.service.js";
import {
  loginSchema,
  registerSchema,
  updateProfileSchema,
} from "./auth.validation.js";

const authenticatedUser = (req: Express.Request): AuthenticatedUser => {
  if (!req.authUser) {
    throw new AppError("Authentication required", HTTP_STATUS.UNAUTHORIZED);
  }
  return req.authUser;
};

const authResponse = (message: string, data: AuthResult): ApiResponse<AuthResult> => ({
  status: "success",
  message,
  data,
});

export const registerController: RequestHandler = async (req, res) => {
  const input = registerSchema.parse(req.body);
  const result = await register(input);
  res.status(HTTP_STATUS.CREATED).json(authResponse("Account registered", result));
};

export const loginController: RequestHandler = async (req, res) => {
  const input = loginSchema.parse(req.body);
  const result = await login(input);
  res.status(HTTP_STATUS.OK).json(authResponse("Login successful", result));
};

export const logoutController: RequestHandler = async (req, res) => {
  const user = authenticatedUser(req);
  await logout(user._id, user.tokenVersion);
  const response: ApiResponse<never> = { status: "success", message: "Logged out" };
  res.status(HTTP_STATUS.OK).json(response);
};

export const getCurrentUserController: RequestHandler = async (req, res) => {
  const user = authenticatedUser(req);
  const profile = await getProfile(user._id);
  const response: ApiResponse<PublicUser> = {
    status: "success",
    message: "Profile loaded",
    data: profile,
  };
  res.status(HTTP_STATUS.OK).json(response);
};

export const updateCurrentUserController: RequestHandler = async (req, res) => {
  const user = authenticatedUser(req);
  const input = updateProfileSchema.parse(req.body);
  const profile = await updateProfile(user._id, input);
  const response: ApiResponse<PublicUser> = {
    status: "success",
    message: "Profile updated",
    data: profile,
  };
  res.status(HTTP_STATUS.OK).json(response);
};
