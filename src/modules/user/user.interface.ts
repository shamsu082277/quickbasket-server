import type { Types } from "mongoose";

export type UserRole = "admin" | "manager" | "customer";
export type UserStatus = "active" | "suspended" | "pending_verification";
export type AuthProvider = "local" | "google" | "apple";

export interface IUser {
  name: string;
  email: string;
  passwordHash?: string;
  authProvider: AuthProvider;
  authProviderId?: string;
  role: UserRole;
  status: UserStatus;
}

export interface IUserReferences {
  _id: Types.ObjectId;
}
