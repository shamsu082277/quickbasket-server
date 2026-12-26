import { z } from "zod";

const normalizedUsernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3)
  .max(30)
  .regex(/^[a-z0-9](?:[a-z0-9_-]{1,28}[a-z0-9])$/);

const usernameSchema = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  normalizedUsernameSchema.optional(),
);

export const publicProfileParamsSchema = z
  .object({ username: normalizedUsernameSchema })
  .strict();

const profilePictureSchema = z
  .string()
  .max(700_000)
  .refine((dataUrl) => {
    const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl);
    if (!match) return false;

    const [, mimeType, base64] = match;
    if (!mimeType || !base64) return false;
    const bytes = Buffer.from(base64, "base64");
    if (
      bytes.length === 0 ||
      bytes.length > 512 * 1024 ||
      bytes.toString("base64") !== base64
    ) {
      return false;
    }

    if (mimeType === "jpeg") {
      return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    }
    if (mimeType === "png") {
      return bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    }
    return (
      bytes.length >= 12 &&
      bytes.toString("ascii", 0, 4) === "RIFF" &&
      bytes.toString("ascii", 8, 12) === "WEBP"
    );
  }, "Profile picture must be a PNG, JPEG, or WebP image no larger than 512 KB");

const passwordSchema = z
  .string()
  .min(12, "Password must be at least 12 characters")
  .max(72, "Password must not exceed 72 characters")
  .refine((password) => Buffer.byteLength(password, "utf8") <= 72, {
    message: "Password must not exceed 72 UTF-8 bytes",
  });

export const registerSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    username: usernameSchema,
    profilePicture: profilePictureSchema.optional(),
    email: z.string().trim().email().toLowerCase(),
    password: passwordSchema,
    role: z.enum(["customer", "manager"]).default("customer"),
  })
  .strict();

export const loginSchema = z
  .object({
    email: z.string().trim().email().toLowerCase(),
    password: z
      .string()
      .min(1, "Password is required")
      .max(72, "Password must not exceed 72 characters")
      .refine((password) => Buffer.byteLength(password, "utf8") <= 72, {
        message: "Password must not exceed 72 UTF-8 bytes",
      }),
  })
  .strict();

export const updateProfileSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    username: usernameSchema,
    email: z.string().trim().email().toLowerCase().optional(),
    phoneNumber: z.string().trim().max(32).optional(),
    address: z.string().trim().max(500).optional(),
  })
  .strict()
  .refine(
    (profile) =>
      profile.name !== undefined ||
      profile.username !== undefined ||
      profile.email !== undefined ||
      profile.phoneNumber !== undefined ||
      profile.address !== undefined,
    {
      message: "Provide at least one profile field to update",
    },
  );

export const googleLoginSchema = z
  .object({
    credential: z.string().trim().min(1).max(5000),
  })
  .strict();

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
