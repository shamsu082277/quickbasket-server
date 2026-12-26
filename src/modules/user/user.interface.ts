export type UserRole = "admin" | "manager" | "customer";
export type UserStatus = "active" | "suspended" | "pending_verification";
export type AuthProvider = "local" | "google" | "apple";

export interface IUser {
  name: string;
  username: string;
  email: string;
  phoneNumber?: string;
  address?: string;
  profilePicture?: string;
  passwordHash?: string;
  authProvider: AuthProvider;
  authProviderId?: string;
  role: UserRole;
  accountStatus: UserStatus;
  tokenVersion: number;
}
