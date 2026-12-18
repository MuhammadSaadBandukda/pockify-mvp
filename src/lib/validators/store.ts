import { z } from "zod";
import { validateStoreSlug } from "@/lib/subdomains";

export const storeSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .superRefine((val, ctx) => {
    const result = validateStoreSlug(val);
    if (!result.valid) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: result.error ?? "Invalid store slug.",
      });
    }
  });

export const createStoreSchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: storeSlugSchema,
  city: z.string().trim().min(2).max(60),
  flatShippingFeePkr: z.number().int().min(0).max(50000).default(0),
  primaryColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "Primary color must be a valid hex color.")
    .default("#111827"),
  bio: z.string().trim().max(500).optional(),
  contactInfo: z.string().trim().max(300).optional(),
  returnPolicy: z.string().trim().max(1000).optional(),
  shippingPolicy: z.string().trim().max(1000).optional(),
});

export type CreateStoreInput = z.infer<typeof createStoreSchema>;
