import { z } from "zod";

/**
 * Pakistani mobile number regex: accepts 03XXXXXXXXX, +923XXXXXXXXX, or 923XXXXXXXXX
 * (spaces and dashes stripped before validation).
 */
export const pakistaniPhoneSchema = z
  .string()
  .trim()
  .transform((val) => val.replace(/[\s-]/g, ""))
  .refine(
    (val) => /^(?:\+92|92|0)3\d{9}$/.test(val),
    "Please enter a valid Pakistani mobile number (e.g., 03001234567 or +923001234567)."
  );

/**
 * Zero-trust Cart Item inputs: NEVER accepts price_pkr, discount, or total_pkr.
 * Zod strips any unknown fields automatically.
 */
export const addToCartSchema = z.object({
  productId: z.string().trim().min(1, "product_id is required."),
  variantId: z.string().trim().min(1).optional(),
  quantity: z.number().int().min(1, "Quantity must be at least 1.").max(50),
});

export const updateCartItemSchema = z.object({
  variantId: z.string().trim().min(1, "variant_id is required."),
  quantity: z.number().int().min(0, "Quantity cannot be negative.").max(50),
});

export const checkoutDeliverySchema = z.object({
  customerName: z.string().trim().min(2, "Full name is required.").max(100),
  phone: pakistaniPhoneSchema,
  email: z.string().trim().email().or(z.literal("")).optional(),
  city: z.string().trim().min(2, "City is required.").max(60),
  address: z
    .string()
    .trim()
    .min(8, "Please provide a complete Pakistani delivery address.")
    .max(500),
});

export const placeCodOrderSchema = checkoutDeliverySchema.extend({
  storeSlug: z.string().trim().toLowerCase().min(2),
  sessionToken: z.string().trim().min(16).optional(),
  items: z
    .array(
      z.object({
        variantId: z.string().trim().min(1),
        quantity: z.number().int().min(1).max(50),
      })
    )
    .min(1)
    .max(50)
    .optional(),
});

export const createReviewSchema = z.object({
  orderItemId: z.string().trim().min(1),
  rating: z.number().int().min(1).max(5),
  comment: z
    .string()
    .trim()
    .min(3, "Review comment must be at least 3 characters.")
    .max(500, "Review comment must be 500 characters or fewer."),
});

export const createProductReportSchema = z.object({
  productId: z.string().trim().min(1),
  reason: z
    .string()
    .trim()
    .min(5, "Please explain why you are reporting this product.")
    .max(500),
});

export const masterCategoryInputSchema = z.object({
  name: z.string().trim().min(2).max(80),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]+$/, "Slug must contain lowercase letters, numbers, and hyphens only.")
    .min(2)
    .max(80)
    .optional(),
  parentId: z.string().trim().min(1).nullable().optional(),
  sortOrder: z.number().int().min(0).max(10000).optional(),
});
