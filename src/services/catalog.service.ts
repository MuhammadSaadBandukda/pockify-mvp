import { prisma } from "@/db";
import { buildPublicAiEligibilityWhere } from "@/lib/catalog-eligibility";
import { buildStorefrontUrl } from "@/lib/constants";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { findBannedKeyword, slugify } from "@/lib/moderation";
import { getEffectivePricePkr } from "@/lib/money";
import {
  upsertProductSchema,
  type UpsertProductInput,
} from "@/lib/validators/product";
import { requireStoreOwner } from "@/services/auth.service";
import { Prisma, ProductStatus, StoreStatus } from "@prisma/client";

export { buildPublicAiEligibilityWhere };

export interface MasterCategorySummary {
  id: string;
  parent_id: string | null;
  name: string;
  slug: string;
  active_ai_product_count: number;
}

/**
 * Shared commerce service function for Pockify Master Categories.
 * Called by BOTH Web UI (Storefront/Dashboard/Admin) AND MCP `list_categories`.
 */
export async function listMasterCategories(options?: {
  parentId?: string | null;
}): Promise<MasterCategorySummary[]> {
  const where =
    options && options.parentId !== undefined
      ? { parentId: options.parentId }
      : {};

  const categories = await prisma.masterCategory.findMany({
    where,
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: {
      _count: {
        select: {
          products: {
            where: {
              status: ProductStatus.PUBLISHED,
              aiEnabled: true,
              store: {
                status: StoreStatus.ACTIVE,
                aiVerified: true,
              },
            },
          },
        },
      },
    },
  });

  return categories.map((cat) => ({
    id: cat.id,
    parent_id: cat.parentId,
    name: cat.name,
    slug: cat.slug,
    active_ai_product_count: cat._count.products,
  }));
}

// ============================================================================
// Merchant Product CRUD (Strict store_id Isolation + Banned Keyword Check)
// ============================================================================

export async function listStoreProductsForMerchant(
  ownerUserId: string,
  storeId: string
) {
  await requireStoreOwner(ownerUserId, storeId);

  const products = await prisma.product.findMany({
    where: { storeId },
    orderBy: { updatedAt: "desc" },
    include: {
      masterCategory: { select: { id: true, name: true } },
      images: { orderBy: [{ isCover: "desc" }, { sortOrder: "asc" }] },
      variants: { orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }] },
      collections: { select: { collectionId: true } },
    },
  });

  return products.map((product) => {
    const totalStock = product.variants.reduce(
      (sum, v) => sum + v.stockQuantity,
      0
    );
    const hasLowStockVariant = product.variants.some(
      (v) => v.stockQuantity > 0 && v.stockQuantity <= product.lowStockThreshold
    );
    return {
      ...product,
      ratingAvg: Number(product.ratingAvg),
      totalStock,
      isOutOfStock: totalStock === 0,
      isLowStock: totalStock > 0 && (totalStock <= product.lowStockThreshold || hasLowStockVariant),
    };
  });
}

export async function getStoreProductForMerchant(
  ownerUserId: string,
  storeId: string,
  productId: string
) {
  await requireStoreOwner(ownerUserId, storeId);

  const product = await prisma.product.findFirst({
    where: { id: productId, storeId },
    include: {
      masterCategory: { select: { id: true, name: true } },
      images: { orderBy: [{ isCover: "desc" }, { sortOrder: "asc" }] },
      variants: { orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }] },
      collections: { select: { collectionId: true } },
    },
  });

  if (!product) {
    throw new NotFoundError("Product not found in this store.", "PRODUCT_NOT_FOUND");
  }

  return {
    ...product,
    ratingAvg: Number(product.ratingAvg),
  };
}

export async function createProductForStore(
  ownerUserId: string,
  storeId: string,
  rawInput: UpsertProductInput
) {
  await requireStoreOwner(ownerUserId, storeId);

  const parsed = upsertProductSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "Invalid product details."
    );
  }

  const input = parsed.data;

  // FR-MVP-04: Automated banned-keyword moderation check
  const banned = findBannedKeyword({
    title: input.title,
    description: input.description,
    searchTags: input.searchTags,
  });
  if (banned) {
    throw new ValidationError(
      `Product blocked by safety policy: prohibited keyword "${banned}" detected.`,
      "BANNED_KEYWORD_DETECTED"
    );
  }

  const category = await prisma.masterCategory.findUnique({
    where: { id: input.masterCategoryId },
    select: { id: true },
  });
  if (!category) {
    throw new ValidationError("Selected Master Category does not exist.");
  }

  const slug = input.slug || slugify(input.title);
  if (slug.length < 2) {
    throw new ValidationError("Product title must produce a valid URL slug.");
  }

  const slugExists = await prisma.product.findUnique({
    where: { storeId_slug: { storeId, slug } },
    select: { id: true },
  });
  if (slugExists) {
    throw new ConflictError(
      `A product with slug "${slug}" already exists in this store.`,
      "PRODUCT_SLUG_TAKEN"
    );
  }

  // Ensure any selected collections belong strictly to THIS store
  if (input.collectionIds.length > 0) {
    const validCollections = await prisma.storeCollection.count({
      where: { storeId, id: { in: input.collectionIds } },
    });
    if (validCollections !== input.collectionIds.length) {
      throw new ValidationError(
        "One or more selected collections do not belong to this store."
      );
    }
  }

  const normalizedImages = normalizeImages(input.images);
  const normalizedVariants = normalizeVariants(input.variants);

  return prisma.$transaction(async (tx) => {
    const product = await tx.product.create({
      data: {
        storeId,
        masterCategoryId: input.masterCategoryId,
        title: input.title,
        slug,
        description: input.description,
        searchTags: input.searchTags.map((t) => t.toLowerCase()),
        basePricePkr: input.basePricePkr,
        compareAtPricePkr: input.compareAtPricePkr ?? null,
        status: input.status as ProductStatus,
        aiEnabled: input.aiEnabled,
        lowStockThreshold: input.lowStockThreshold,
      },
    });

    await tx.productVariant.createMany({
      data: normalizedVariants.map((v) => ({
        productId: product.id,
        storeId,
        optionName: v.optionName,
        optionValue: v.optionValue,
        sku: v.sku,
        pricePkr: v.pricePkr,
        stockQuantity: v.stockQuantity,
        isDefault: v.isDefault,
      })),
    });

    if (normalizedImages.length > 0) {
      await tx.productImage.createMany({
        data: normalizedImages.map((img) => ({
          productId: product.id,
          storeId,
          url: img.url,
          isCover: img.isCover,
          sortOrder: img.sortOrder,
        })),
      });
    }

    if (input.collectionIds.length > 0) {
      await tx.productCollection.createMany({
        data: input.collectionIds.map((collectionId) => ({
          productId: product.id,
          collectionId,
          storeId,
        })),
      });
    }

    return tx.product.findUniqueOrThrow({
      where: { id: product.id },
      include: {
        masterCategory: { select: { id: true, name: true } },
        images: { orderBy: [{ isCover: "desc" }, { sortOrder: "asc" }] },
        variants: { orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }] },
        collections: { select: { collectionId: true } },
      },
    });
  });
}

export async function updateProductForStore(
  ownerUserId: string,
  storeId: string,
  productId: string,
  rawInput: UpsertProductInput
) {
  await requireStoreOwner(ownerUserId, storeId);

  const existing = await prisma.product.findFirst({
    where: { id: productId, storeId },
    include: { variants: true },
  });
  if (!existing) {
    throw new NotFoundError("Product not found in this store.", "PRODUCT_NOT_FOUND");
  }

  const parsed = upsertProductSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "Invalid product update."
    );
  }

  const input = parsed.data;

  const banned = findBannedKeyword({
    title: input.title,
    description: input.description,
    searchTags: input.searchTags,
  });
  if (banned) {
    throw new ValidationError(
      `Product blocked by safety policy: prohibited keyword "${banned}" detected.`,
      "BANNED_KEYWORD_DETECTED"
    );
  }

  const slug = input.slug || existing.slug;
  if (slug !== existing.slug) {
    const conflict = await prisma.product.findUnique({
      where: { storeId_slug: { storeId, slug } },
      select: { id: true },
    });
    if (conflict) {
      throw new ConflictError(
        `A product with slug "${slug}" already exists in this store.`,
        "PRODUCT_SLUG_TAKEN"
      );
    }
  }

  if (input.collectionIds.length > 0) {
    const validCollections = await prisma.storeCollection.count({
      where: { storeId, id: { in: input.collectionIds } },
    });
    if (validCollections !== input.collectionIds.length) {
      throw new ValidationError(
        "One or more selected collections do not belong to this store."
      );
    }
  }

  const normalizedImages = normalizeImages(input.images);
  const normalizedVariants = normalizeVariants(input.variants);

  return prisma.$transaction(async (tx) => {
    await tx.product.update({
      where: { id: productId },
      data: {
        masterCategoryId: input.masterCategoryId,
        title: input.title,
        slug,
        description: input.description,
        searchTags: input.searchTags.map((t) => t.toLowerCase()),
        basePricePkr: input.basePricePkr,
        compareAtPricePkr: input.compareAtPricePkr ?? null,
        status: input.status as ProductStatus,
        aiEnabled: input.aiEnabled,
        lowStockThreshold: input.lowStockThreshold,
      },
    });

    // Update existing variants in-place when IDs match (preserves order_item FK references),
    // create new ones, and delete removed variants that have no historical orders.
    const existingVariantIds = new Set(existing.variants.map((v) => v.id));
    const keptIds = new Set<string>();

    for (const v of normalizedVariants) {
      if (v.id && existingVariantIds.has(v.id)) {
        keptIds.add(v.id);
        await tx.productVariant.update({
          where: { id: v.id },
          data: {
            optionName: v.optionName,
            optionValue: v.optionValue,
            sku: v.sku,
            pricePkr: v.pricePkr,
            stockQuantity: v.stockQuantity,
            isDefault: v.isDefault,
          },
        });
      } else {
        const created = await tx.productVariant.create({
          data: {
            productId,
            storeId,
            optionName: v.optionName,
            optionValue: v.optionValue,
            sku: v.sku,
            pricePkr: v.pricePkr,
            stockQuantity: v.stockQuantity,
            isDefault: v.isDefault,
          },
        });
        keptIds.add(created.id);
      }
    }

    const removedIds = existing.variants
      .map((v) => v.id)
      .filter((id) => !keptIds.has(id));

    if (removedIds.length > 0) {
      const referenced = await tx.orderItem.count({
        where: { variantId: { in: removedIds } },
      });
      if (referenced > 0) {
        // Never break historical order references: set stock to 0 instead of hard-deleting
        await tx.productVariant.updateMany({
          where: { id: { in: removedIds }, storeId },
          data: { stockQuantity: 0, isDefault: false },
        });
      } else {
        await tx.productVariant.deleteMany({
          where: { id: { in: removedIds }, storeId },
        });
      }
    }

    // Replace images
    await tx.productImage.deleteMany({ where: { productId, storeId } });
    if (normalizedImages.length > 0) {
      await tx.productImage.createMany({
        data: normalizedImages.map((img) => ({
          productId,
          storeId,
          url: img.url,
          isCover: img.isCover,
          sortOrder: img.sortOrder,
        })),
      });
    }

    // Replace collection links
    await tx.productCollection.deleteMany({ where: { productId, storeId } });
    if (input.collectionIds.length > 0) {
      await tx.productCollection.createMany({
        data: input.collectionIds.map((collectionId) => ({
          productId,
          collectionId,
          storeId,
        })),
      });
    }

    return tx.product.findUniqueOrThrow({
      where: { id: productId },
      include: {
        masterCategory: { select: { id: true, name: true } },
        images: { orderBy: [{ isCover: "desc" }, { sortOrder: "asc" }] },
        variants: { orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }] },
        collections: { select: { collectionId: true } },
      },
    });
  });
}

export async function archiveOrDeleteProductForStore(
  ownerUserId: string,
  storeId: string,
  productId: string
): Promise<{ archived: boolean }> {
  await requireStoreOwner(ownerUserId, storeId);

  const product = await prisma.product.findFirst({
    where: { id: productId, storeId },
    select: { id: true },
  });
  if (!product) {
    throw new NotFoundError("Product not found in this store.", "PRODUCT_NOT_FOUND");
  }

  const orderRefs = await prisma.orderItem.count({ where: { productId } });
  if (orderRefs > 0) {
    await prisma.product.update({
      where: { id: productId },
      data: { status: ProductStatus.ARCHIVED, aiEnabled: false },
    });
    return { archived: true };
  }

  await prisma.product.delete({ where: { id: productId } });
  return { archived: false };
}

function normalizeImages(images: UpsertProductInput["images"]) {
  if (images.length === 0) return [];
  const hasCover = images.some((i) => i.isCover);
  return images.map((img, index) => ({
    url: img.url,
    isCover: hasCover ? img.isCover : index === 0,
    sortOrder: index,
  }));
}

function normalizeVariants(variants: UpsertProductInput["variants"]) {
  const hasDefault = variants.some((v) => v.isDefault);
  return variants.map((v, index) => ({
    id: v.id,
    optionName: v.optionName?.trim() || null,
    optionValue: v.optionValue?.trim() || null,
    sku: v.sku?.trim() || null,
    pricePkr: v.pricePkr,
    stockQuantity: v.stockQuantity,
    isDefault: hasDefault ? Boolean(v.isDefault) : index === 0,
  }));
}

// ============================================================================
// Public MCP Discovery Queries (Strict Privacy Wall + Evidence Neutrality)
// ============================================================================

export interface SearchPublicAiProductsInput {
  query?: string;
  categoryId?: string;
  minPricePkr?: number;
  maxPricePkr?: number;
  merchantCity?: string;
  minRating?: number;
  inStockOnly?: boolean;
  sortBy?: "price_asc" | "price_desc" | "rating_desc" | "newest";
  limit?: number;
  page?: number;
}

export interface PublicAiProductEvidence {
  product_id: string;
  title: string;
  slug: string;
  category_id: string;
  category_name: string;
  price_pkr: number;
  regular_price_pkr: number;
  compare_at_price_pkr: number | null;
  in_stock: boolean;
  stock_quantity: number;
  verified_rating_avg: number;
  verified_review_count: number;
  cover_image_url: string | null;
  merchant_id: string;
  merchant_name: string;
  merchant_slug: string;
  merchant_city: string;
  merchant_rating_avg: number;
  merchant_fulfillment_rate: number;
  flat_shipping_fee_pkr: number;
  return_policy_summary: string;
  storefront_product_url: string;
}

export async function searchPublicAiProducts(
  input: SearchPublicAiProductsInput
): Promise<{
  items: PublicAiProductEvidence[];
  total: number;
  page: number;
  limit: number;
}> {
  const limit = Math.min(Math.max(input.limit ?? 10, 1), 20);
  const page = Math.max(input.page ?? 1, 1);
  const skip = (page - 1) * limit;

  const queryTerm = input.query?.trim();
  const where: Prisma.ProductWhereInput = {
    ...buildPublicAiEligibilityWhere(),
    ...(input.categoryId ? { masterCategoryId: input.categoryId } : {}),
    ...(input.minRating !== undefined ? { ratingAvg: { gte: input.minRating } } : {}),
    ...(input.merchantCity?.trim()
      ? {
          store: {
            status: StoreStatus.ACTIVE,
            aiVerified: true,
            city: { contains: input.merchantCity.trim(), mode: "insensitive" },
          },
        }
      : {}),
    ...(input.inStockOnly
      ? { variants: { some: { stockQuantity: { gt: 0 } } } }
      : {}),
    ...(queryTerm
      ? {
          OR: [
            { title: { contains: queryTerm, mode: "insensitive" } },
            { description: { contains: queryTerm, mode: "insensitive" } },
            { searchTags: { has: queryTerm.toLowerCase() } },
          ],
        }
      : {}),
    ...(input.minPricePkr !== undefined || input.maxPricePkr !== undefined
      ? {
          variants: {
            some: {
              ...(input.inStockOnly ? { stockQuantity: { gt: 0 } } : {}),
              pricePkr: {
                ...(input.minPricePkr !== undefined ? { gte: input.minPricePkr } : {}),
                ...(input.maxPricePkr !== undefined ? { lte: input.maxPricePkr } : {}),
              },
            },
          },
        }
      : {}),
  };

  const orderBy: Prisma.ProductOrderByWithRelationInput =
    input.sortBy === "price_asc"
      ? { basePricePkr: "asc" }
      : input.sortBy === "price_desc"
        ? { basePricePkr: "desc" }
        : input.sortBy === "rating_desc"
          ? { ratingAvg: "desc" }
          : { createdAt: "desc" };

  const [total, products] = await Promise.all([
    prisma.product.count({ where }),
    prisma.product.findMany({
      where,
      orderBy,
      skip,
      take: limit,
      include: {
        masterCategory: { select: { id: true, name: true } },
        store: {
          select: {
            id: true,
            name: true,
            slug: true,
            city: true,
            ratingAvg: true,
            fulfillmentRate: true,
            flatShippingFeePkr: true,
            returnPolicy: true,
          },
        },
        variants: { select: { pricePkr: true, stockQuantity: true } },
        images: {
          orderBy: [{ isCover: "desc" }, { sortOrder: "asc" }],
          take: 1,
          select: { url: true },
        },
      },
    }),
  ]);

  const items: PublicAiProductEvidence[] = products.map((p) => {
    const totalStock = p.variants.reduce((sum, v) => sum + v.stockQuantity, 0);
    const effectivePrice = getEffectivePricePkr(p.basePricePkr, p.compareAtPricePkr);

    return {
      product_id: p.id,
      title: p.title,
      slug: p.slug,
      category_id: p.masterCategory.id,
      category_name: p.masterCategory.name,
      price_pkr: effectivePrice,
      regular_price_pkr: p.basePricePkr,
      compare_at_price_pkr: p.compareAtPricePkr,
      in_stock: totalStock > 0,
      stock_quantity: totalStock,
      verified_rating_avg: Number(p.ratingAvg),
      verified_review_count: p.reviewCount,
      cover_image_url: p.images[0]?.url ?? null,
      merchant_id: p.store.id,
      merchant_name: p.store.name,
      merchant_slug: p.store.slug,
      merchant_city: p.store.city,
      merchant_rating_avg: Number(p.store.ratingAvg),
      merchant_fulfillment_rate: Number(p.store.fulfillmentRate),
      flat_shipping_fee_pkr: p.store.flatShippingFeePkr,
      return_policy_summary:
        p.store.returnPolicy || "Merchant return policy not specified.",
      storefront_product_url: buildStorefrontUrl(p.store.slug, `/products/${p.slug}`),
    };
  });

  return { items, total, page, limit };
}

export async function getPublicAiProductDetails(productId: string) {
  const p = await prisma.product.findFirst({
    where: {
      id: productId,
      ...buildPublicAiEligibilityWhere(),
    },
    include: {
      masterCategory: { select: { id: true, name: true, slug: true } },
      store: {
        select: {
          id: true,
          name: true,
          slug: true,
          city: true,
          ratingAvg: true,
          reviewCount: true,
          fulfillmentRate: true,
          flatShippingFeePkr: true,
          returnPolicy: true,
          shippingPolicy: true,
        },
      },
      images: {
        orderBy: [{ isCover: "desc" }, { sortOrder: "asc" }],
        select: { url: true, isCover: true },
      },
      variants: {
        orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
        select: {
          id: true,
          optionName: true,
          optionValue: true,
          sku: true,
          pricePkr: true,
          stockQuantity: true,
          isDefault: true,
        },
      },
    },
  });

  if (!p) {
    throw new NotFoundError(
      "Product not found or not available for AI discovery.",
      "PRODUCT_NOT_FOUND"
    );
  }

  const totalStock = p.variants.reduce((sum, v) => sum + v.stockQuantity, 0);

  return {
    product_id: p.id,
    title: p.title,
    slug: p.slug,
    description: p.description,
    search_tags: p.searchTags,
    category: p.masterCategory,
    price_pkr: getEffectivePricePkr(p.basePricePkr, p.compareAtPricePkr),
    regular_price_pkr: p.basePricePkr,
    compare_at_price_pkr: p.compareAtPricePkr,
    in_stock: totalStock > 0,
    stock_quantity: totalStock,
    verified_rating_avg: Number(p.ratingAvg),
    verified_review_count: p.reviewCount,
    images: p.images.map((img) => ({ url: img.url, is_cover: img.isCover })),
    variants: p.variants.map((v) => ({
      variant_id: v.id,
      option_name: v.optionName,
      option_value: v.optionValue,
      sku: v.sku,
      price_pkr: v.pricePkr,
      stock_quantity: v.stockQuantity,
      in_stock: v.stockQuantity > 0,
      is_default: v.isDefault,
    })),
    merchant: {
      merchant_id: p.store.id,
      merchant_name: p.store.name,
      merchant_slug: p.store.slug,
      merchant_city: p.store.city,
      merchant_rating_avg: Number(p.store.ratingAvg),
      merchant_review_count: p.store.reviewCount,
      merchant_fulfillment_rate: Number(p.store.fulfillmentRate),
      flat_shipping_fee_pkr: p.store.flatShippingFeePkr,
      return_policy_summary:
        p.store.returnPolicy || "Merchant return policy not specified.",
      shipping_policy_summary:
        p.store.shippingPolicy ||
        `Cash on Delivery (flat shipping PKR ${p.store.flatShippingFeePkr}).`,
    },
    storefront_product_url: buildStorefrontUrl(p.store.slug, `/products/${p.slug}`),
  };
}

export async function comparePublicAiProducts(productIds: string[]) {
  const uniqueIds = Array.from(new Set(productIds));
  if (uniqueIds.length < 2 || uniqueIds.length > 5) {
    throw new ValidationError("Provide between 2 and 5 distinct product_ids to compare.");
  }

  const products = await prisma.product.findMany({
    where: {
      id: { in: uniqueIds },
      ...buildPublicAiEligibilityWhere(),
    },
    include: {
      masterCategory: { select: { name: true } },
      store: {
        select: {
          name: true,
          slug: true,
          city: true,
          ratingAvg: true,
          fulfillmentRate: true,
          flatShippingFeePkr: true,
          returnPolicy: true,
        },
      },
      variants: {
        select: { optionName: true, optionValue: true, pricePkr: true, stockQuantity: true },
      },
    },
  });

  return products.map((p) => {
    const totalStock = p.variants.reduce((sum, v) => sum + v.stockQuantity, 0);
    const effectivePrice = getEffectivePricePkr(p.basePricePkr, p.compareAtPricePkr);

    return {
      product_id: p.id,
      title: p.title,
      category_name: p.masterCategory.name,
      price_pkr: effectivePrice,
      regular_price_pkr: p.basePricePkr,
      compare_at_price_pkr: p.compareAtPricePkr,
      flat_shipping_fee_pkr: p.store.flatShippingFeePkr,
      estimated_cod_total_single_unit_pkr: effectivePrice + p.store.flatShippingFeePkr,
      in_stock: totalStock > 0,
      stock_quantity: totalStock,
      available_options: p.variants
        .filter((v) => v.optionValue)
        .map((v) => `${v.optionName || "Option"}: ${v.optionValue} (${v.stockQuantity > 0 ? "In Stock" : "Out of Stock"})`),
      verified_rating_avg: Number(p.ratingAvg),
      verified_review_count: p.reviewCount,
      merchant_name: p.store.name,
      merchant_city: p.store.city,
      merchant_rating_avg: Number(p.store.ratingAvg),
      merchant_fulfillment_rate: Number(p.store.fulfillmentRate),
      return_policy_summary:
        p.store.returnPolicy || "Merchant return policy not specified.",
      storefront_product_url: buildStorefrontUrl(p.store.slug, `/products/${p.slug}`),
    };
  });
}

export async function listPublicAiProductReviews(
  productId: string,
  options?: { limit?: number; page?: number }
) {
  // Verify product itself passes the public AI eligibility Privacy Wall
  const eligible = await prisma.product.findFirst({
    where: {
      id: productId,
      ...buildPublicAiEligibilityWhere(),
    },
    select: { id: true, title: true, ratingAvg: true, reviewCount: true },
  });

  if (!eligible) {
    throw new NotFoundError(
      "Product not found or not available for AI discovery.",
      "PRODUCT_NOT_FOUND"
    );
  }

  const limit = Math.min(Math.max(options?.limit ?? 10, 1), 20);
  const page = Math.max(options?.page ?? 1, 1);
  const skip = (page - 1) * limit;

  const [total, reviews] = await Promise.all([
    prisma.review.count({ where: { productId } }),
    prisma.review.findMany({
      where: { productId },
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
      select: {
        id: true,
        rating: true,
        comment: true,
        orderOutcomeTag: true,
        createdAt: true,
      },
    }),
  ]);

  return {
    product_id: eligible.id,
    product_title: eligible.title,
    verified_rating_avg: Number(eligible.ratingAvg),
    verified_review_count: eligible.reviewCount,
    total,
    page,
    limit,
    reviews: reviews.map((r) => ({
      review_id: r.id,
      rating: r.rating,
      comment: r.comment,
      order_outcome_tag: r.orderOutcomeTag,
      created_at: r.createdAt.toISOString(),
    })),
  };
}
