import { prisma } from "@/db";
import { ProductStatus, StoreStatus } from "@prisma/client";

/**
 * Loads a public storefront's catalog, collections, and published products.
 * Note: Standalone storefronts show ALL `PUBLISHED` products of that store
 * (even `Storefront Only` or before Admin `aiVerified`), as required by FR-MVP-03/04.
 */
export async function getStorefrontCatalog(
  storeSlug: string,
  options?: { collectionSlug?: string; query?: string }
) {
  const store = await prisma.store.findUnique({
    where: { slug: storeSlug.trim().toLowerCase() },
    include: {
      collections: { orderBy: { name: "asc" } },
    },
  });

  if (!store) return null;

  if (store.status === StoreStatus.SUSPENDED) {
    return {
      store: {
        ...store,
        ratingAvg: Number(store.ratingAvg),
        fulfillmentRate: Number(store.fulfillmentRate),
      },
      collections: [],
      products: [],
    };
  }

  const search = options?.query?.trim();
  const products = await prisma.product.findMany({
    where: {
      storeId: store.id,
      status: ProductStatus.PUBLISHED,
      ...(options?.collectionSlug
        ? {
            collections: {
              some: {
                collection: { slug: options.collectionSlug.toLowerCase() },
              },
            },
          }
        : {}),
      ...(search
        ? {
            OR: [
              { title: { contains: search, mode: "insensitive" } },
              { description: { contains: search, mode: "insensitive" } },
              { searchTags: { has: search.toLowerCase() } },
            ],
          }
        : {}),
    },
    orderBy: { createdAt: "desc" },
    include: {
      masterCategory: { select: { name: true } },
      images: {
        orderBy: [{ isCover: "desc" }, { sortOrder: "asc" }],
        take: 1,
      },
      variants: {
        orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }],
      },
    },
  });

  return {
    store: {
      ...store,
      ratingAvg: Number(store.ratingAvg),
      fulfillmentRate: Number(store.fulfillmentRate),
    },
    collections: store.collections,
    products: products.map((p) => {
      const totalStock = p.variants.reduce((sum, v) => sum + v.stockQuantity, 0);
      return {
        ...p,
        ratingAvg: Number(p.ratingAvg),
        totalStock,
        inStock: totalStock > 0,
      };
    }),
  };
}

export async function getStorefrontProductDetail(
  storeSlug: string,
  productSlug: string
) {
  const store = await prisma.store.findUnique({
    where: { slug: storeSlug.trim().toLowerCase() },
  });

  if (!store || store.status !== StoreStatus.ACTIVE) {
    return null;
  }

  const product = await prisma.product.findUnique({
    where: {
      storeId_slug: {
        storeId: store.id,
        slug: productSlug.trim().toLowerCase(),
      },
    },
    include: {
      masterCategory: { select: { id: true, name: true } },
      images: { orderBy: [{ isCover: "desc" }, { sortOrder: "asc" }] },
      variants: { orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }] },
      reviews: {
        orderBy: { createdAt: "desc" },
        take: 25,
        include: {
          user: { select: { fullName: true } },
        },
      },
    },
  });

  if (!product || product.status !== ProductStatus.PUBLISHED) {
    return null;
  }

  return {
    store: {
      ...store,
      ratingAvg: Number(store.ratingAvg),
      fulfillmentRate: Number(store.fulfillmentRate),
    },
    product: {
      ...product,
      ratingAvg: Number(product.ratingAvg),
    },
  };
}
