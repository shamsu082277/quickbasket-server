import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const optionalNonEmptyString = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.string().min(1).optional(),
);

const optionalUrl = z.preprocess(
  (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
  z.string().url().optional(),
);

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
    PORT: z.coerce.number().int().positive().default(5000),
    MONGODB_URI: z.string().min(1, "MONGODB_URI is required"),
    JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
    JWT_EXPIRES_IN_SECONDS: z.coerce.number().int().positive().default(900),
    DEFAULT_SHOP_SEARCH_RADIUS_KM: z.coerce.number().positive().default(10),
    MAX_SHOP_SEARCH_RADIUS_KM: z.coerce.number().positive().default(50),
    DELIVERY_TARGET_MINUTES: z.coerce.number().int().positive().max(30).default(30),
    DELIVERY_AVERAGE_SPEED_KMH: z.coerce.number().positive().default(15),
    DELIVERY_ROUTE_DISTANCE_FACTOR: z.coerce.number().min(1).default(1.4),
    DEFAULT_SHOP_PREPARATION_MINUTES: z.coerce.number().int().nonnegative().default(5),
    DELIVERY_PREPARATION_BUFFER_MINUTES: z.coerce.number().int().nonnegative().default(2),
    DELIVERY_BASE_FEE: z.coerce.number().nonnegative().default(30),
    DELIVERY_FEE_PER_KM: z.coerce.number().nonnegative().default(5),
    DELIVERY_FIXED_FEE: z.coerce.number().nonnegative().default(100),
    PAYMENT_CURRENCY: z.string().regex(/^[A-Z]{3}$/).default("BDT"),
    FRONTEND_URL: optionalUrl,
    LOW_STOCK_THRESHOLD: z.coerce.number().int().nonnegative().default(5),
    GEMINI_API_KEY: optionalNonEmptyString,
    GEMINI_MODEL: z.string().min(1).default("gemini-2.5-flash"),
    GEMINI_REQUESTS_PER_MINUTE: z.coerce.number().int().positive().default(10),
    CORS_ORIGIN: z.string().default("*"),
    GOOGLE_CLIENT_ID: optionalNonEmptyString,
    GOOGLE_CLIENT_SECRET: optionalNonEmptyString,
    STRIPE_SECRET_KEY: optionalNonEmptyString,
    STRIPE_PUBLISHABLE_KEY: optionalNonEmptyString,
    STRIPE_WEBHOOK_SECRET: optionalNonEmptyString,
    STRIPE_CURRENCY: z.string().regex(/^[a-z]{3}$/).default("usd"),
  })
  .refine(
    (settings) =>
      settings.DEFAULT_SHOP_SEARCH_RADIUS_KM <= settings.MAX_SHOP_SEARCH_RADIUS_KM,
    {
      message: "DEFAULT_SHOP_SEARCH_RADIUS_KM cannot exceed MAX_SHOP_SEARCH_RADIUS_KM",
    },
  );

export const env = envSchema.parse(process.env);
