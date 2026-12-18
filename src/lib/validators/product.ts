import { z } from "zod";
import { MAX_PRODUCT_IMAGES } from "@/lib/constants";

export const updateStoreSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  city: z.string().trim().min(2).max(60).optional(),
  flatShippingFeePkr: z.number().int().min(0).max(50000).optional(),
  allowGuestCheckout: z.boolean().optional(),
  primaryColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "Primary color must be a valid hex color.")
    .optional(),
  logoUrl: z.string().trim().url().or(z.literal("")).nullable().optional(),
  bannerUrl: z.string().trim().url().or(z.literal("")).nullable().optional(),
  bio: z.string().trim().max(500).nullable().optional(),
  contactInfo: z.string().trim().max(300).nullable().optional(),
  returnPolicy: z.string().trim().max(1000).nullable().optional(),
  shippingPolicy: z.string().trim().max(1000).nullable().optional(),
});

export type UpdateStoreInput = z.infer<typeof updateStoreSchema>;

export const createCollectionSchema = z.object({
  name: z.string().trim().min(2).max(60),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9-]+$/, "Collection slug can only contain lowercase letters, numbers, and hyphens.")
    .min(2)
    .max(60)
    .optional(),
});

export type CreateCollectionInput = z.infer<typeof createCollectionSchema>;

export const productVariantInputSchema = z.object({
  id: z.string().trim().min(1).optional(),
  optionName: z.string().trim().max(40).nullable().optional(),
  optionValue: z.string().trim().max(60).nullable().optional(),
  sku: z.string().trim().max(60).nullable().optional(),
  pricePkr: z.number().int().min(1, "Variant price must be at least PKR 1.").max(10_000_000),
  stockQuantity: z.number().int().min(0, "Stock cannot be negative.").max(1_000_000),
  isDefault: z.boolean().optional(),
});

export const productImageInputSchema = z.object({
  url: z.string().trim().url("Image must be a valid URL."),
  isCover: z.boolean().default(false),
  sortOrder: z.number().int().min(0).default(0),
});

export const upsertProductSchema = z
  .object({
    title: z.string().trim().min(2, "Title must be at least 2 characters.").max(140),
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9-]+$/, "Product slug must be lowercase letters, numbers, and hyphens.")
      .min(2)
      .max(80)
      .optional(),
    description: z.string().trim().min(10, "Description must be at least 10 characters.").max(4000),
    masterCategoryId: z.string().trim().min(1, "Please select a Pockify Master Category."),
    collectionIds: z.array(z.string().trim().min(1)).max(10).default([]),
    searchTags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
    basePricePkr: z.number().int().min(1, "Price must be at least PKR 1.").max(10_000_000),
    compareAtPricePkr: z
      .number()
      .int()
      .min(1)
      .max(10_000_000)
      .nullable()
      .optional(),
    status: z.enum(["DRAFT", "PUBLISHED", "ARCHIVED"]).default("DRAFT"),
    aiEnabled: z.boolean().default(false),
    lowStockThreshold: z.number().int().min(0).max(1000).default(5),
    images: z.array(productImageInputSchema).max(MAX_PRODUCT_IMAGES).default([]),
    /**
     * Single-level variations (MVP locked scope):
     * - Either 1 default variant (no optionName/optionValue)
     * - Or 1..N variants sharing a single optionName (e.g., "Size" or "Color").
     */
    variants: z.array(productVariantInputSchema).min(1, "At least 1 variant/SKU is required.").max(30),
  })
  .superRefine((data, ctx) => {
    if (
      typeof data.compareAtPricePkr === "number" &&
      data.compareAtPricePkr >= data.basePricePkr
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["compareAtPricePkr"],
        message: "Sale price (compare-at price) must be strictly less than regular price.",
      });
    }

    // Enforce single-level variation axis (no Size x Color matrices in 14-day MVP)
    const optionNames = new Set(
      data.variants
        .map((v) => v.optionName?.trim().toLowerCase())
        .filter((n): n is string => Boolean(n))
    );
    if (optionNames.size > 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["variants"],
        message:
          "MVP supports single-level variations only (e.g., Size OR Color, not multiple axes).",
      });
    }

    // When publishing, require at least 1 image (1..8 images per FR-MVP-03)
    if (data.status === "PUBLISHED" && data.images.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["images"],
        message: "Published products must have at least 1 image (up to 8).",
      });
    }
  });

export type UpsertProductInput = z.infer<typeof upsertProductSchema>;
