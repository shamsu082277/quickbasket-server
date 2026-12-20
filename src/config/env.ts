import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const envSchema = z
  .object({
    NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
    PORT: z.coerce.number().int().positive().default(5000),
    MONGODB_URI: z.string().min(1, "MONGODB_URI is required"),
    JWT_SECRET: z.string().min(32, "JWT_SECRET must be at least 32 characters"),
    JWT_EXPIRES_IN_SECONDS: z.coerce.number().int().positive().default(900),
    DEFAULT_SHOP_SEARCH_RADIUS_KM: z.coerce.number().positive().default(10),
    MAX_SHOP_SEARCH_RADIUS_KM: z.coerce.number().positive().default(50),
    DELIVERY_TARGET_MINUTES: z.coerce.number().int().positive().default(10),
    DELIVERY_AVERAGE_SPEED_KMH: z.coerce.number().positive().default(15),
    DELIVERY_ROUTE_DISTANCE_FACTOR: z.coerce.number().min(1).default(1.4),
    DEFAULT_SHOP_PREPARATION_MINUTES: z.coerce.number().int().nonnegative().default(5),
    DELIVERY_PREPARATION_BUFFER_MINUTES: z.coerce.number().int().nonnegative().default(2),
    DELIVERY_BASE_FEE: z.coerce.number().nonnegative().default(30),
    DELIVERY_FEE_PER_KM: z.coerce.number().nonnegative().default(5),
    PAYMENT_CURRENCY: z.string().regex(/^[A-Z]{3}$/).default("BDT"),
    SSLCOMMERZ_STORE_ID: z.string().min(1).optional(),
    SSLCOMMERZ_STORE_PASSWORD: z.string().min(1).optional(),
    SSLCOMMERZ_BASE_URL: z
      .string()
      .url()
      .default("https://sandbox.sslcommerz.com"),
    SSLCOMMERZ_SUCCESS_URL: z.string().url().optional(),
    SSLCOMMERZ_FAIL_URL: z.string().url().optional(),
    SSLCOMMERZ_CANCEL_URL: z.string().url().optional(),
    SSLCOMMERZ_IPN_URL: z.string().url().optional(),
    LOW_STOCK_THRESHOLD: z.coerce.number().int().nonnegative().default(5),
    CORS_ORIGIN: z.string().default("*"),
  })
  .refine(
    (settings) =>
      settings.DEFAULT_SHOP_SEARCH_RADIUS_KM <= settings.MAX_SHOP_SEARCH_RADIUS_KM,
    {
      message: "DEFAULT_SHOP_SEARCH_RADIUS_KM cannot exceed MAX_SHOP_SEARCH_RADIUS_KM",
    },
  );

export const env = envSchema.parse(process.env);
