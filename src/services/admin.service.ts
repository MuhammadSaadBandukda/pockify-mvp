import { prisma } from "@/db";
import { assertAdminRole } from "@/lib/auth/guards";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { slugify } from "@/lib/moderation";
import { masterCategoryInputSchema } from "@/lib/validators/commerce";
import { StoreStatus, type User } from "@prisma/client";

export async function listAllStoresForAdmin(
  adminUser: Pick<User, "platformRole">
) {
  assertAdminRole(adminUser);

  const stores = await prisma.store.findMany({
    orderBy: { createdAt: "desc" },
    include: {
      owner: { select: { id: true, email: true, fullName: true } },
      _count: { select: { products: true, orders: true } },
    },
  });

  return stores.map((s) => ({
    ...s,
    ratingAvg: Number(s.ratingAvg),
    fulfillmentRate: Number(s.fulfillmentRate),
  }));
}

/**
 * Admin "AI Discovery Verified" toggle per store (FR-MVP-04).
 * Setting `aiVerified = false` removes the store from MCP search immediately
 * while keeping its standalone storefront online.
 */
export async function setStoreAiVerifiedByAdmin(
  adminUser: Pick<User, "platformRole">,
  storeId: string,
  aiVerified: boolean
) {
  assertAdminRole(adminUser);

  const existing = await prisma.store.findUnique({
    where: { id: storeId },
    select: { id: true },
  });
  if (!existing) {
    throw new NotFoundError("Store not found.", "STORE_NOT_FOUND");
  }

  return prisma.store.update({
    where: { id: storeId },
    data: { aiVerified },
  });
}

/**
 * Admin Suspend / Reactivate store toggle (FR-MVP-04).
 * Suspended stores disappear from MCP immediately and show the unavailable notice
 * on their subdomain, while the Merchant Owner can still finish existing orders.
 */
export async function setStoreStatusByAdmin(
  adminUser: Pick<User, "platformRole">,
  storeId: string,
  status: StoreStatus
) {
  assertAdminRole(adminUser);

  const existing = await prisma.store.findUnique({
    where: { id: storeId },
    select: { id: true },
  });
  if (!existing) {
    throw new NotFoundError("Store not found.", "STORE_NOT_FOUND");
  }

  return prisma.store.update({
    where: { id: storeId },
    data: { status },
  });
}

export async function createMasterCategoryByAdmin(
  adminUser: Pick<User, "platformRole">,
  rawInput: unknown
) {
  assertAdminRole(adminUser);

  const parsed = masterCategoryInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "Invalid category input."
    );
  }

  const slug = parsed.data.slug || slugify(parsed.data.name);
  if (slug.length < 2) {
    throw new ValidationError("Category name must produce a valid slug.");
  }

  const existing = await prisma.masterCategory.findUnique({
    where: { slug },
    select: { id: true },
  });
  if (existing) {
    throw new ConflictError(`Category slug "${slug}" already exists.`, "SLUG_TAKEN");
  }

  return prisma.masterCategory.create({
    data: {
      name: parsed.data.name,
      slug,
      parentId: parsed.data.parentId ?? null,
      sortOrder: parsed.data.sortOrder ?? 100,
    },
  });
}

export async function deleteMasterCategoryByAdmin(
  adminUser: Pick<User, "platformRole">,
  categoryId: string
) {
  assertAdminRole(adminUser);

  const productCount = await prisma.product.count({
    where: { masterCategoryId: categoryId },
  });
  if (productCount > 0) {
    throw new ConflictError(
      `Cannot delete category because ${productCount} product(s) currently use it.`,
      "CATEGORY_IN_USE"
    );
  }

  const deleted = await prisma.masterCategory.deleteMany({
    where: { id: categoryId },
  });
  if (deleted.count === 0) {
    throw new NotFoundError("Master category not found.", "CATEGORY_NOT_FOUND");
  }
}
