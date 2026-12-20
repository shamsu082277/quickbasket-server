import type { Types } from "mongoose";
import type { UserRole, UserStatus } from "../modules/user/user.interface.js";

export interface AuthenticatedUser {
  _id: Types.ObjectId;
  role: UserRole;
  accountStatus: UserStatus;
  tokenVersion: number;
}
