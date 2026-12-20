import { z } from "zod";

const pointSchema = z
  .object({
    type: z.literal("Point").default("Point"),
    coordinates: z.tuple([
      z.number().min(-180).max(180),
      z.number().min(-90).max(90),
    ]),
  })
  .strict();

const addressFields = {
  label: z.string().trim().min(1).max(50),
  recipientName: z.string().trim().min(1).max(100),
  phone: z.string().trim().min(6).max(30),
  streetAddress: z.string().trim().min(1).max(500),
  locality: z.string().trim().min(1).max(100),
  localityType: z.enum(["city", "town", "village", "rural"]),
  city: z.string().trim().max(100).optional(),
  area: z.string().trim().max(100).optional(),
  postalCode: z.string().trim().max(20).optional(),
};

export const createAddressSchema = z
  .object({
    ...addressFields,
    location: pointSchema,
    isDefault: z.boolean().default(false),
  })
  .strict();

export const updateAddressSchema = z
  .object({
    label: addressFields.label.optional(),
    recipientName: addressFields.recipientName.optional(),
    phone: addressFields.phone.optional(),
    streetAddress: addressFields.streetAddress.optional(),
    locality: addressFields.locality.optional(),
    localityType: addressFields.localityType.optional(),
    city: addressFields.city,
    area: addressFields.area,
    postalCode: addressFields.postalCode,
    location: pointSchema.optional(),
    isDefault: z.boolean().optional(),
  })
  .strict()
  .refine((address) => Object.values(address).some((value) => value !== undefined), {
    message: "Provide at least one address field to update",
  });

export const addressIdSchema = z.string().regex(/^[a-f\d]{24}$/i);

export type CreateAddressInput = z.infer<typeof createAddressSchema>;
export type UpdateAddressInput = z.infer<typeof updateAddressSchema>;
