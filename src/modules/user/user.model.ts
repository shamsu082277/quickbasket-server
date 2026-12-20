import { Schema, model } from "mongoose";
import type { IUser } from "./user.interface.js";

const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
      match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    },
    passwordHash: { type: String, select: false, minlength: 8 },
    authProvider: {
      type: String,
      enum: ["local", "google", "apple"],
      default: "local",
      required: true,
    },
    authProviderId: { type: String, trim: true },
    role: { type: String, enum: ["admin", "manager", "customer"], default: "customer" },
    status: {
      type: String,
      enum: ["active", "suspended", "pending_verification"],
      default: "active",
    },
  },
  { timestamps: true },
);

userSchema.pre("validate", function () {
  if (this.authProvider === "local" && !this.passwordHash) {
    this.invalidate("passwordHash", "A password hash is required for local accounts");
  }
  if (this.authProvider !== "local" && !this.authProviderId) {
    this.invalidate("authProviderId", "An authentication reference is required");
  }
});

userSchema.index({ email: 1 }, { unique: true });
userSchema.index(
  { authProvider: 1, authProviderId: 1 },
  { unique: true, partialFilterExpression: { authProviderId: { $exists: true } } },
);

export const User = model<IUser>("User", userSchema);
