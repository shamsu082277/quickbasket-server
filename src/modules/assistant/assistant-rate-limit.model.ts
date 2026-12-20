import { Schema, model } from "mongoose";
import type { Types } from "mongoose";

interface IAssistantRateLimit {
  user: Types.ObjectId;
  windowStart: Date;
  count: number;
  expiresAt: Date;
}

const assistantRateLimitSchema = new Schema<IAssistantRateLimit>(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    windowStart: { type: Date, required: true },
    count: { type: Number, required: true, min: 0 },
    expiresAt: { type: Date, required: true },
  },
  { versionKey: false },
);

assistantRateLimitSchema.index({ user: 1, windowStart: 1 }, { unique: true });
assistantRateLimitSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const AssistantRateLimit = model<IAssistantRateLimit>(
  "AssistantRateLimit",
  assistantRateLimitSchema,
);
