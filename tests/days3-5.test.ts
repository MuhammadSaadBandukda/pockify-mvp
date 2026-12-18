import { describe, expect, it } from "vitest";
import { findBannedKeyword, slugify } from "@/lib/moderation";
import { upsertProductSchema } from "@/lib/validators/product";
import { buildPublicAiEligibilityWhere } from "@/lib/catalog-eligibility";
import { ProductStatus, StoreStatus } from "@prisma/client";

describe("Automated banned-keyword check & slugify", () => {
  it("flags banned keywords across title, description, and tags", () => {
    expect(
      findBannedKeyword({
        title: "Replica Pistol Toy",
        description: "Plastic item",
      })
    ).toBe("pistol");

    expect(
      findBannedKeyword({
        title: "Normal Item",
        description: "Clean description",
        searchTags: ["sale", "fake cnic"],
      })
    ).toBe("fake cnic");
  });

  it("allows normal Pakistani e-commerce listings", () => {
    expect(
      findBannedKeyword({
        title: "3-Piece Embroidered Summer Lawn Suit",
        description: "Breathable 100% cotton lawn shipped nationwide via COD.",
        searchTags: ["lawn", "garmi", "lahore", "unstitched"],
      })
    ).toBeNull();
  });

  it("generates clean URL slugs", () => {
    expect(slugify("Classic Cotton Polo — Summer 2026!")).toBe(
      "classic-cotton-polo-summer-2026"
    );
  });
});

describe("Product validation rules (FR-MVP-03)", () => {
  const baseValidProduct = {
    title: "Breathable Cotton Kurta",
    description: "100% pure cotton kurta stitched in Lahore for summer comfort.",
    masterCategoryId: "cat_123",
    collectionIds: [],
    searchTags: ["kurta", "cotton", "garmi"],
    basePricePkr: 3500,
    compareAtPricePkr: 2999,
    status: "PUBLISHED" as const,
    aiEnabled: true,
    lowStockThreshold: 5,
    images: [{ url: "https://images.unsplash.com/photo-1", isCover: true, sortOrder: 0 }],
    variants: [
      { optionName: "Size", optionValue: "M", pricePkr: 2999, stockQuantity: 10 },
      { optionName: "Size", optionValue: "L", pricePkr: 2999, stockQuantity: 0 },
    ],
  };

  it("accepts a valid single-level variation product with sale price", () => {
    const parsed = upsertProductSchema.safeParse(baseValidProduct);
    expect(parsed.success).toBe(true);
  });

  it("rejects compareAtPricePkr >= basePricePkr", () => {
    const parsed = upsertProductSchema.safeParse({
      ...baseValidProduct,
      compareAtPricePkr: 3500,
    });
    expect(parsed.success).toBe(false);
  });

  it("rejects multi-attribute variation matrices (Size + Color)", () => {
    const parsed = upsertProductSchema.safeParse({
      ...baseValidProduct,
      variants: [
        { optionName: "Size", optionValue: "M", pricePkr: 2999, stockQuantity: 5 },
        { optionName: "Color", optionValue: "Black", pricePkr: 2999, stockQuantity: 5 },
      ],
    });
    expect(parsed.success).toBe(false);
  });

  it("requires at least 1 image when publishing", () => {
    const parsed = upsertProductSchema.safeParse({
      ...baseValidProduct,
      images: [],
    });
    expect(parsed.success).toBe(false);
  });
});

describe("MCP Public AI Eligibility Privacy Wall", () => {
  it("strictly requires ACTIVE + aiVerified store AND PUBLISHED + aiEnabled product", () => {
    expect(buildPublicAiEligibilityWhere()).toEqual({
      status: ProductStatus.PUBLISHED,
      aiEnabled: true,
      store: {
        status: StoreStatus.ACTIVE,
        aiVerified: true,
      },
    });
  });
});
