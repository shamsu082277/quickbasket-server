import { z } from "zod";
import { env } from "../../config/env.js";

const coordinateSchema = z
  .object({
    type: z.literal("Point").default("Point"),
    coordinates: z.tuple([
      z.number().min(-180).max(180),
      z.number().min(-90).max(90),
    ]),
  })
  .strict();

const queryLatitudeSchema = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.coerce.number().finite().min(-90).max(90),
);
const queryLongitudeSchema = z.preprocess(
  (value) => (value === "" ? undefined : value),
  z.coerce.number().finite().min(-180).max(180),
);

const openingHoursSchema = z
  .object({
    day: z.enum([
      "monday",
      "tuesday",
      "wednesday",
      "thursday",
      "friday",
      "saturday",
      "sunday",
    ]),
    openTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/).optional(),
    closeTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/).optional(),
    isClosed: z.boolean(),
  })
  .strict()
  .refine((hours) => hours.isClosed || (hours.openTime !== undefined && hours.closeTime !== undefined), {
    message: "Open days must include opening and closing times",
  });

const shopFields = {
  name: z.string().trim().min(2).max(150),
  image: z.string().url().max(2048).optional(),
  description: z.string().trim().max(2000).optional(),
  address: z.string().trim().min(1).max(500),
  city: z.string().trim().max(100).optional(),
  area: z.string().trim().max(100).optional(),
  locality: z.string().trim().min(1).max(100),
  localityType: z.enum(["city", "town", "village", "rural"]),
  openingHours: z.array(openingHoursSchema).default([]),
  estimatedPreparationMinutes: z.coerce.number().int().nonnegative(),
  minimumOrder: z.coerce.number().nonnegative().optional(),
};

export const createShopSchema = z
  .object({
    ...shopFields,
    location: coordinateSchema,
    managerId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
  })
  .strict();

export const updateShopSchema = z
  .object({
    name: shopFields.name.optional(),
    description: shopFields.description,
    address: shopFields.address.optional(),
    city: shopFields.city,
    area: shopFields.area,
    locality: shopFields.locality.optional(),
    localityType: shopFields.localityType.optional(),
    openingHours: z.array(openingHoursSchema).optional(),
    estimatedPreparationMinutes: z.coerce.number().int().nonnegative().optional(),
    minimumOrder: z.coerce.number().nonnegative().optional(),
  })
  .strict()
  .refine((update) => Object.values(update).some((value) => value !== undefined), {
    message: "Provide at least one shop field to update",
  });

export const updateShopLocationSchema = z
  .object({ location: coordinateSchema })
  .strict();

export const updateShopAvailabilitySchema = z
  .object({
    availability: z.enum(["open", "closed", "temporarily_unavailable"]),
  })
  .strict();

export const assignShopManagerSchema = z
  .object({ managerId: z.string().regex(/^[a-f\d]{24}$/i) })
  .strict();

export const nearbyShopsSchema = z
  .object({
    latitude: queryLatitudeSchema,
    longitude: queryLongitudeSchema,
    radiusKm: z.coerce
      .number()
      .positive()
      .max(env.MAX_SHOP_SEARCH_RADIUS_KM)
      .default(env.DEFAULT_SHOP_SEARCH_RADIUS_KM),
    categoryId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
    availability: z
      .enum(["open", "closed", "temporarily_unavailable"])
      .default("open"),
  })
  .strict();

export const shopIdSchema = z.string().regex(/^[a-f\d]{24}$/i);

export type CreateShopInput = z.infer<typeof createShopSchema>;
export type UpdateShopInput = z.infer<typeof updateShopSchema>;
export type NearbyShopsInput = z.infer<typeof nearbyShopsSchema>;
