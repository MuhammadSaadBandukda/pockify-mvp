import { prisma } from "@/db";
import { createStoreSchema, type CreateStoreInput } from "@/lib/validators/store";
import {
  createCollectionSchema,
  updateStoreSchema,
  type CreateCollectionInput,
  type UpdateStoreInput,
} from "@/lib/validators/product";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { requireStoreOwner } from "@/services/auth.service";
import { slugify } from "@/lib/moderation";
import { buildStorefrontUrl } from "@/lib/constants";
import { StoreStatus, type Store, type StoreCollection } from "@prisma/client";

/**
 * Public lookup for subdomain storefronts (`<slug>.pockify.aclclouds.online`).
 * Returns the store regardless of status so the storefront can render a clean
 * "This store is currently unavailable" notice when status === SUSPENDED.
 */
export async function getStoreBySlug(slug: string): Promise<Store | null> {
  const normalized = slug.trim().toLowerCase();
  return prisma.store.findUnique({
    where: { slug: normalized },
  });
}

/**
 * Lists all stores owned by the authenticated Merchant User.
 */
export async function listOwnedStores(ownerUserId: string): Promise<Store[]> {
  return prisma.store.findMany({
    where: { ownerUserId },
    orderBy: { createdAt: "desc" },
  });
}

/**
 * Fetches a single store after verifying server-side ownership (`403` on cross-store access).
 */
export async function getOwnedStoreById(
  ownerUserId: string,
  storeId: string
): Promise<Store> {
  return requireStoreOwner(ownerUserId, storeId);
}

/**
 * Creates a new store owned by `ownerUserId`.
 * Enforces reserved subdomain blocklist + uniqueness at the service layer.
 * Every new store starts with `aiVerified = false` until approved by Admin.
 */
export async function createStoreForOwner(
  ownerUserId: string,
  rawInput: CreateStoreInput
): Promise<Store> {
  const parsed = createStoreSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "Invalid store details."
    );
  }

  const existing = await prisma.store.findUnique({
    where: { slug: parsed.data.slug },
    select: { id: true },
  });
  if (existing) {
    throw new ConflictError(
      `Store slug "${parsed.data.slug}" is already taken.`,
      "SLUG_TAKEN"
    );
  }

  return prisma.store.create({
    data: {
      ownerUserId,
      name: parsed.data.name,
      slug: parsed.data.slug,
      city: parsed.data.city,
      flatShippingFeePkr: parsed.data.flatShippingFeePkr,
      primaryColor: parsed.data.primaryColor,
      bio: parsed.data.bio,
      contactInfo: parsed.data.contactInfo,
      returnPolicy: parsed.data.returnPolicy,
      shippingPolicy: parsed.data.shippingPolicy,
      aiVerified: false, // Locked MVP rule: requires Admin approval for MCP AI discovery
    },
  });
}

/**
 * Updates store branding, shipping fee, policies, and guest-checkout preference.
 * Enforces strict store ownership (`requireStoreOwner`).
 */
export async function updateStoreForOwner(
  ownerUserId: string,
  storeId: string,
  rawInput: UpdateStoreInput
): Promise<Store> {
  await requireStoreOwner(ownerUserId, storeId);

  const parsed = updateStoreSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "Invalid store update."
    );
  }

  const data = parsed.data;
  return prisma.store.update({
    where: { id: storeId },
    data: {
      ...(data.name !== undefined ? { name: data.name } : {}),
      ...(data.city !== undefined ? { city: data.city } : {}),
      ...(data.flatShippingFeePkr !== undefined
        ? { flatShippingFeePkr: data.flatShippingFeePkr }
        : {}),
      ...(data.allowGuestCheckout !== undefined
        ? { allowGuestCheckout: data.allowGuestCheckout }
        : {}),
      ...(data.primaryColor !== undefined ? { primaryColor: data.primaryColor } : {}),
      ...(data.logoUrl !== undefined ? { logoUrl: data.logoUrl || null } : {}),
      ...(data.bannerUrl !== undefined ? { bannerUrl: data.bannerUrl || null } : {}),
      ...(data.bio !== undefined ? { bio: data.bio || null } : {}),
      ...(data.contactInfo !== undefined
        ? { contactInfo: data.contactInfo || null }
        : {}),
      ...(data.returnPolicy !== undefined
        ? { returnPolicy: data.returnPolicy || null }
        : {}),
      ...(data.shippingPolicy !== undefined
        ? { shippingPolicy: data.shippingPolicy || null }
        : {}),
    },
  });
}

// ============================================================================
// Store Collections (Merchant Custom Collections — Scoped by store_id)
// ============================================================================

export async function listStoreCollections(
  ownerUserId: string,
  storeId: string
): Promise<Array<StoreCollection & { _count: { products: number } }>> {
  await requireStoreOwner(ownerUserId, storeId);
  return prisma.storeCollection.findMany({
    where: { storeId },
    orderBy: { name: "asc" },
    include: {
      _count: { select: { products: true } },
    },
  });
}

export async function createStoreCollection(
  ownerUserId: string,
  storeId: string,
  rawInput: CreateCollectionInput
): Promise<StoreCollection> {
  await requireStoreOwner(ownerUserId, storeId);

  const parsed = createCollectionSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "Invalid collection details."
    );
  }

  const slug = parsed.data.slug || slugify(parsed.data.name);
  if (slug.length < 2) {
    throw new ValidationError("Collection name must produce a valid slug.");
  }

  const existing = await prisma.storeCollection.findUnique({
    where: { storeId_slug: { storeId, slug } },
    select: { id: true },
  });
  if (existing) {
    throw new ConflictError(
      `Collection "${slug}" already exists in this store.`,
      "COLLECTION_EXISTS"
    );
  }

  return prisma.storeCollection.create({
    data: {
      storeId,
      name: parsed.data.name,
      slug,
    },
  });
}

export async function deleteStoreCollection(
  ownerUserId: string,
  storeId: string,
  collectionId: string
): Promise<void> {
  await requireStoreOwner(ownerUserId, storeId);

  const deleted = await prisma.storeCollection.deleteMany({
    where: { id: collectionId, storeId },
  });

  if (deleted.count === 0) {
    throw new NotFoundError("Collection not found in this store.", "COLLECTION_NOT_FOUND");
  }
}

// ============================================================================
// Public Merchant Profile (MCP Tool #6 — Strict Never-Expose Privacy Wall)
// ============================================================================

export interface PublicMerchantProfile {
  store_id: string;
  store_slug: string;
  merchant_name: string;
  ai_verified: boolean;
  city: string;
  verified_rating_avg: number;
  verified_review_count: number;
  merchant_fulfillment_rate: number;
  flat_shipping_fee_pkr: number;
  return_policy_summary: string;
  shipping_policy_summary: string;
  bio: string | null;
  storefront_url: string;
}

/**
 * Returns ONLY public, privacy-safe merchant evidence for MCP `get_merchant_profile`.
 * Enforces Privacy Wall:
 * - Excludes SUSPENDED or unverified (`ai_verified = false`) stores.
 * - Never returns ownerUserId, private sales, contact emails, or internal notes.
 */
export async function getPublicAiMerchantProfile(identifier: {
  storeId?: string;
  storeSlug?: string;
}): Promise<PublicMerchantProfile> {
  if (!identifier.storeId && !identifier.storeSlug) {
    throw new ValidationError("Provide either store_id or store_slug.");
  }

  const store = await prisma.store.findFirst({
    where: {
      ...(identifier.storeId ? { id: identifier.storeId } : {}),
      ...(identifier.storeSlug
        ? { slug: identifier.storeSlug.trim().toLowerCase() }
        : {}),
      status: StoreStatus.ACTIVE,
      aiVerified: true,
    },
    select: {
      id: true,
      slug: true,
      name: true,
      aiVerified: true,
      city: true,
      ratingAvg: true,
      reviewCount: true,
      fulfillmentRate: true,
      flatShippingFeePkr: true,
      returnPolicy: true,
      shippingPolicy: true,
      bio: true,
    },
  });

  if (!store) {
    throw new NotFoundError(
      "Verified merchant store not found or unavailable.",
      "STORE_UNAVAILABLE"
    );
  }

  return {
    store_id: store.id,
    store_slug: store.slug,
    merchant_name: store.name,
    ai_verified: store.aiVerified,
    city: store.city,
    verified_rating_avg: Number(store.ratingAvg),
    verified_review_count: store.reviewCount,
    merchant_fulfillment_rate: Number(store.fulfillmentRate),
    flat_shipping_fee_pkr: store.flatShippingFeePkr,
    return_policy_summary:
      store.returnPolicy || "Merchant return policy not specified.",
    shipping_policy_summary:
      store.shippingPolicy ||
      `Cash on Delivery (flat shipping PKR ${store.flatShippingFeePkr}).`,
    bio: store.bio,
    storefront_url: buildStorefrontUrl(store.slug),
  };
}
