import type { RequestHandler } from "express";
import { Types } from "mongoose";
import { HTTP_STATUS } from "../../constants/http-status.js";
import type { ApiResponse } from "../../interfaces/api-response.interface.js";
import type { AuthenticatedUser } from "../../interfaces/authenticated-user.interface.js";
import { AppError } from "../../utils/app-error.js";
import {
  approveManager,
  getCustomers,
  getManagers,
  getProfile,
  getPublicProfile,
  login,
  logout,
  register,
  googleLogin,
  updateProfile,
  type AuthResult,
  type PublicProfile,
  type PublicUser,
  type UserProfile,
} from "./auth.service.js";
import {
  loginSchema,
  registerSchema,
  googleLoginSchema,
  publicProfileParamsSchema,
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

export const googleLoginController: RequestHandler = async (req, res) => {
  const { credential } = googleLoginSchema.parse(req.body);
  const result = await googleLogin(credential);
  res.status(HTTP_STATUS.OK).json(authResponse("Google login successful", result));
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
  const response: ApiResponse<UserProfile> = {
    status: "success",
    message: "Profile loaded",
    data: profile,
  };
  res.status(HTTP_STATUS.OK).json(response);
};

export const getPublicProfileController: RequestHandler = async (req, res) => {
  const { username } = publicProfileParamsSchema.parse(req.params);
  const profile = await getPublicProfile(username);
  const response: ApiResponse<PublicProfile> = {
    status: "success",
    message: "Public profile loaded",
    data: profile,
  };
  res.status(HTTP_STATUS.OK).json(response);
};

export const updateCurrentUserController: RequestHandler = async (req, res) => {
  const user = authenticatedUser(req);
  const input = updateProfileSchema.parse(req.body);
  const profile = await updateProfile(user._id, input);
  const response: ApiResponse<UserProfile> = {
    status: "success",
    message: "Profile updated",
    data: profile,
  };
  res.status(HTTP_STATUS.OK).json(response);
};

export const getManagersController: RequestHandler = async (_req, res) => {
  const managers = await getManagers();
  const response: ApiResponse<PublicUser[]> = {
    status: "success",
    message: "Store managers loaded",
    data: managers,
  };
  res.status(HTTP_STATUS.OK).json(response);
};

export const getCustomersController: RequestHandler = async (_req, res) => {
  const customers = await getCustomers();
  const response: ApiResponse<PublicUser[]> = {
    status: "success",
    message: "Customers loaded",
    data: customers,
  };
  res.status(HTTP_STATUS.OK).json(response);
};

export const approveManagerController: RequestHandler = async (req, res) => {
  const managerId = req.params.managerId;
  if (typeof managerId !== "string" || !/^[a-f\d]{24}$/i.test(managerId)) {
    throw new AppError("Invalid managerId", HTTP_STATUS.BAD_REQUEST);
  }
  const manager = await approveManager(new Types.ObjectId(managerId));
  const response: ApiResponse<PublicUser> = {
    status: "success",
    message: "Store manager approved",
    data: manager,
  };
  res.status(HTTP_STATUS.OK).json(response);
};
