import { Schema, model } from "mongoose";
import type { IUser } from "./user.interface.js";

const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 100 },
    username: {
      type: String,
      required: true,
      default: function () {
        return defaultUsernameForId(this._id.toString());
      },
      lowercase: true,
      trim: true,
      minlength: 3,
      maxlength: 30,
      match: /^[a-z0-9](?:[a-z0-9_-]{1,28}[a-z0-9])$/,
    },
    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
      match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    },
    phoneNumber: { type: String, trim: true, maxlength: 32 },
    address: { type: String, trim: true, maxlength: 500 },
    profilePicture: { type: String, select: false, maxlength: 700_000 },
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
  { username: 1 },
  {
    unique: true,
    partialFilterExpression: { username: { $type: "string" } },
  },
);
userSchema.index(
  { authProvider: 1, authProviderId: 1 },
  { unique: true, partialFilterExpression: { authProviderId: { $exists: true } } },
);

export const defaultUsernameForId = (id: string): string =>
  `user-${id.toLowerCase()}`;

export const User = model<IUser>("User", userSchema);
