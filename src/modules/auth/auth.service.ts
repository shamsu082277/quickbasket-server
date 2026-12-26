import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import type { Types, HydratedDocument } from "mongoose";
import { BCRYPT_ROUNDS, JWT_ALGORITHM, JWT_AUDIENCE, JWT_ISSUER } from "../../constants/auth.js";
import { env } from "../../config/env.js";
import { HTTP_STATUS } from "../../constants/http-status.js";
import { AppError } from "../../utils/app-error.js";
import { User } from "../user/user.model.js";
import type { IUser, UserRole, UserStatus } from "../user/user.interface.js";
import type { LoginInput, RegisterInput, UpdateProfileInput } from "./auth.validation.js";

interface GoogleTokenPayload {
  aud: string;
  sub: string;
  email?: string;
  email_verified?: string | boolean;
  name?: string;
  exp: string;
  iss: string;
}

const verifyGoogleCredential = async (credential: string): Promise<GoogleTokenPayload> => {
  if (!env.GOOGLE_CLIENT_ID) {
    throw new AppError("Google login is not configured", HTTP_STATUS.SERVICE_UNAVAILABLE);
  }

  let response: Response;
  try {
    response = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`, {
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new AppError("Google authentication is unavailable", HTTP_STATUS.BAD_GATEWAY);
  }
  if (!response.ok) {
    throw new AppError("Invalid Google credential", HTTP_STATUS.UNAUTHORIZED);
  }

  const payload = await response.json() as GoogleTokenPayload;
  const emailVerified =
    payload.email_verified === true || payload.email_verified === "true";
  if (
    payload.aud !== env.GOOGLE_CLIENT_ID ||
    !payload.sub ||
    !payload.email ||
    !emailVerified ||
    !["accounts.google.com", "https://accounts.google.com"].includes(payload.iss) ||
    !Number.isFinite(Number(payload.exp)) ||
    Number(payload.exp) * 1000 <= Date.now()
  ) {
    throw new AppError("Google credential verification failed", HTTP_STATUS.UNAUTHORIZED);
  }
  return payload;
};

export interface PublicUser {
  id: string;
  name: string;
  username: string;
  email: string;
  role: UserRole;
  accountStatus: UserStatus;
}

export interface UserProfile extends PublicUser {
  phoneNumber: string;
  address: string;
}

export interface PublicProfile {
  name: string;
  username: string;
  profilePicture?: string;
}

export interface AuthResult {
  user: PublicUser;
  accessToken?: string;
}

const dummyPasswordHash = bcrypt.hash("invalid-login-placeholder", BCRYPT_ROUNDS);

const toPublicUser = (user: HydratedDocument<IUser>): PublicUser => ({
  id: user._id.toString(),
  name: user.name,
  username: user.username,
  email: user.email,
  role: user.role,
  accountStatus: user.accountStatus,
});

const isUsernameDuplicate = (error: unknown): boolean => {
  if (
    typeof error !== "object" ||
    error === null ||
    !("keyPattern" in error) ||
    typeof error.keyPattern !== "object" ||
    error.keyPattern === null
  ) {
    return false;
  }
  return "username" in error.keyPattern;
};

const usernameConflict = (): AppError =>
  new AppError("That username is already in use", HTTP_STATUS.CONFLICT);

const issueAccessToken = (user: Pick<IUser, "tokenVersion"> & { _id: Types.ObjectId }): string =>
  jwt.sign({ tokenVersion: user.tokenVersion }, env.JWT_SECRET, {
    algorithm: JWT_ALGORITHM,
    audience: JWT_AUDIENCE,
    expiresIn: env.JWT_EXPIRES_IN_SECONDS,
    issuer: JWT_ISSUER,
    subject: user._id.toString(),
  });

export const register = async (input: RegisterInput): Promise<AuthResult> => {
  const isManagerApplication = input.role === "manager";
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  let user: HydratedDocument<IUser>;
  try {
    user = await User.create({
      name: input.name,
      ...(input.username !== undefined ? { username: input.username } : {}),
      ...(input.profilePicture !== undefined
        ? { profilePicture: input.profilePicture }
        : {}),
      email: input.email,
      passwordHash,
      authProvider: "local",
      role: input.role,
      accountStatus: isManagerApplication ? "pending_verification" : "active",
    });
  } catch (error) {
    if (isUsernameDuplicate(error)) throw usernameConflict();
    throw error;
  }

  return {
    user: toPublicUser(user),
    ...(isManagerApplication ? {} : { accessToken: issueAccessToken(user) }),
  };
};

export const login = async (input: LoginInput): Promise<AuthResult> => {
  const user = await User.findOne({ email: input.email }).select("+passwordHash");
  const passwordHash = user?.passwordHash ?? (await dummyPasswordHash);
  const passwordMatches = await bcrypt.compare(input.password, passwordHash);

  if (!user || user.authProvider !== "local" || !user.passwordHash || !passwordMatches) {
    throw new AppError("Invalid email or password", HTTP_STATUS.UNAUTHORIZED);
  }
  if (user.accountStatus !== "active") {
    throw new AppError("Account is not active", HTTP_STATUS.FORBIDDEN);
  }

  return { user: toPublicUser(user), accessToken: issueAccessToken(user) };
};

export const googleLogin = async (credential: string): Promise<AuthResult> => {
  const payload = await verifyGoogleCredential(credential);
  const email = payload.email!.trim().toLowerCase();

  let user = await User.findOne({
    authProvider: "google",
    authProviderId: payload.sub,
  });

  if (!user) {
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      throw new AppError(
        "An account already exists with this email. Sign in with your existing account.",
        HTTP_STATUS.CONFLICT,
      );
    }
    user = await User.create({
      name: payload.name?.trim() || email.split("@")[0] || "Google Customer",
      email,
      authProvider: "google",
      authProviderId: payload.sub,
      role: "customer",
      accountStatus: "active",
    });
  }

  if (user.accountStatus !== "active") {
    throw new AppError("Account is not active", HTTP_STATUS.FORBIDDEN);
  }
  if (user.role !== "customer") {
    throw new AppError("Google sign-in is permitted only for customer accounts", HTTP_STATUS.FORBIDDEN);
  }

  return { user: toPublicUser(user), accessToken: issueAccessToken(user) };
};

export const getProfile = async (userId: Types.ObjectId): Promise<UserProfile> => {
  const user = await User.findById(userId);
  if (!user) {
    throw new AppError("User not found", HTTP_STATUS.NOT_FOUND);
  }
  return {
    ...toPublicUser(user),
    phoneNumber: user.phoneNumber ?? "",
    address: user.address ?? "",
  };
};

export const getPublicProfile = async (username: string): Promise<PublicProfile> => {
  const user = await User.findOne({ username }).select("+profilePicture");
  if (!user) {
    throw new AppError("Public profile not found", HTTP_STATUS.NOT_FOUND);
  }
  return {
    name: user.name,
    username: user.username,
    ...(user.profilePicture !== undefined
      ? { profilePicture: user.profilePicture }
      : {}),
  };
};

export const updateProfile = async (
  userId: Types.ObjectId,
  input: UpdateProfileInput,
): Promise<UserProfile> => {
  let user: HydratedDocument<IUser> | null;
  try {
    user = await User.findByIdAndUpdate(userId, input, {
      new: true,
      runValidators: true,
    });
  } catch (error) {
    if (isUsernameDuplicate(error)) throw usernameConflict();
    throw error;
  }
  if (!user) {
    throw new AppError("User not found", HTTP_STATUS.NOT_FOUND);
  }
  return {
    ...toPublicUser(user),
    phoneNumber: user.phoneNumber ?? "",
    address: user.address ?? "",
  };
};

export const logout = async (
  userId: Types.ObjectId,
  tokenVersion: number,
): Promise<void> => {
  const result = await User.updateOne(
    { _id: userId, tokenVersion },
    { $inc: { tokenVersion: 1 } },
  );
  if (result.matchedCount !== 1) {
    throw new AppError("Authentication is no longer valid", HTTP_STATUS.UNAUTHORIZED);
  }
};

export const getManagers = async (): Promise<PublicUser[]> => {
  const managers = await User.find({ role: "manager" }).sort({ createdAt: -1 });
  return managers.map((manager) => toPublicUser(manager));
};

export const getCustomers = async (): Promise<PublicUser[]> => {
  const customers = await User.find({ role: "customer" }).sort({ createdAt: -1 });
  return customers.map((customer) => toPublicUser(customer));
};

export const approveManager = async (managerId: Types.ObjectId): Promise<PublicUser> => {
  const manager = await User.findOneAndUpdate(
    { _id: managerId, role: "manager", accountStatus: "pending_verification" },
    { $set: { accountStatus: "active" } },
    { new: true, runValidators: true },
  );
  if (!manager) {
    throw new AppError("Pending manager application not found", HTTP_STATUS.NOT_FOUND);
  }
  return toPublicUser(manager);
};
