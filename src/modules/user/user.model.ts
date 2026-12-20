import { Schema, model } from "mongoose";
import type { IUser } from "./user.interface.js";

const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    email: {
      type: String,
      required: true,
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
    accountStatus: {
      type: String,
      enum: ["active", "suspended", "pending_verification"],
      default: "active",
    },
    tokenVersion: { type: Number, default: 0, min: 0, validate: Number.isInteger },
  },
  { timestamps: true },
);

userSchema.pre("validate", function () {
  const credentialsChanged =
    this.isNew || this.isModified("passwordHash") || this.isModified("authProvider");

  if (this.authProvider === "local" && !this.passwordHash && credentialsChanged) {
    this.invalidate("passwordHash", "A password hash is required for local accounts");
  }
  if (
    this.authProvider !== "local" &&
    !this.authProviderId &&
    (this.isNew || this.isModified("authProviderId") || this.isModified("authProvider"))
  ) {
    this.invalidate("authProviderId", "An authentication reference is required");
  }
});

userSchema.index({ email: 1 }, { unique: true });
userSchema.index(
  { authProvider: 1, authProviderId: 1 },
  { unique: true, partialFilterExpression: { authProviderId: { $exists: true } } },
);

export const User = model<IUser>("User", userSchema);
