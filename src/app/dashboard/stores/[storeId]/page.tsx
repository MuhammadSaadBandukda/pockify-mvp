import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/services/auth.service";
import {
  getOwnedStoreById,
  listOwnedStores,
  listStoreCollections,
} from "@/services/store.service";
import {
  listMasterCategories,
  listStoreProductsForMerchant,
} from "@/services/catalog.service";
import { listStoreOrdersForMerchant } from "@/services/order.service";
import { getRootDomain } from "@/lib/constants";
import { AppError } from "@/lib/errors";
import {
  StoreWorkspaceClient,
  type DashboardOrder,
  type DashboardProduct,
} from "@/components/dashboard/StoreWorkspaceClient";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ storeId: string }>;
};

export default async function StoreManagePage({ params }: PageProps) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/auth/sign-in");
  }

  const { storeId } = await params;

  try {
    const [store, allOwnedStores, products, collections, orders, categories] =
      await Promise.all([
        getOwnedStoreById(user.id, storeId),
        listOwnedStores(user.id),
        listStoreProductsForMerchant(user.id, storeId),
        listStoreCollections(user.id, storeId),
        listStoreOrdersForMerchant(user.id, storeId),
        listMasterCategories(),
      ]);

    const serializedOrders: DashboardOrder[] = orders.map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      orderSource: o.orderSource,
      status: o.status,
      subtotalPkr: o.subtotalPkr,
      shippingFeePkr: o.shippingFeePkr,
      totalPkr: o.totalPkr,
      createdAt: o.createdAt.toISOString(),
      customer: {
        name: o.storeCustomer.name,
        phone: o.storeCustomer.phone,
        city: o.storeCustomer.city,
        address: o.storeCustomer.defaultAddress,
      },
      items: o.items.map((item) => ({
        id: item.id,
        productTitleSnapshot: item.productTitleSnapshot,
        variantLabelSnapshot: item.variantLabelSnapshot,
        quantity: item.quantity,
        lineTotalPkr: item.lineTotalPkr,
      })),
    }));

    const serializedProducts: DashboardProduct[] = products.map((p) => ({
      id: p.id,
      title: p.title,
      slug: p.slug,
      description: p.description,
      masterCategoryId: p.masterCategoryId,
      masterCategory: p.masterCategory,
      searchTags: p.searchTags,
      basePricePkr: p.basePricePkr,
      compareAtPricePkr: p.compareAtPricePkr,
      status: p.status,
      aiEnabled: p.aiEnabled,
      lowStockThreshold: p.lowStockThreshold,
      totalStock: p.totalStock,
      isOutOfStock: p.isOutOfStock,
      isLowStock: p.isLowStock,
      images: p.images.map((img) => ({
        id: img.id,
        url: img.url,
        isCover: img.isCover,
        sortOrder: img.sortOrder,
      })),
      variants: p.variants.map((v) => ({
        id: v.id,
        optionName: v.optionName,
        optionValue: v.optionValue,
        sku: v.sku,
        pricePkr: v.pricePkr,
        stockQuantity: v.stockQuantity,
        isDefault: v.isDefault,
      })),
      collections: p.collections,
    }));

    return (
      <StoreWorkspaceClient
        store={{
          id: store.id,
          name: store.name,
          slug: store.slug,
          status: store.status,
          aiVerified: store.aiVerified,
          allowGuestCheckout: store.allowGuestCheckout,
          flatShippingFeePkr: store.flatShippingFeePkr,
          city: store.city,
          logoUrl: store.logoUrl,
          bannerUrl: store.bannerUrl,
          primaryColor: store.primaryColor,
          bio: store.bio,
          contactInfo: store.contactInfo,
          returnPolicy: store.returnPolicy,
          shippingPolicy: store.shippingPolicy,
        }}
        allOwnedStores={allOwnedStores.map((s) => ({
          id: s.id,
          name: s.name,
          slug: s.slug,
        }))}
        initialProducts={serializedProducts}
        initialCollections={collections.map((c) => ({
          id: c.id,
          name: c.name,
          slug: c.slug,
          _count: c._count,
        }))}
        initialOrders={serializedOrders}
        categories={categories}
        rootDomain={getRootDomain()}
      />
    );
  } catch (err) {
    const status = err instanceof AppError ? err.statusCode : 500;
    const message =
      err instanceof AppError
        ? err.message
        : "Unable to load this store workspace.";

    return (
      <main className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center px-6 text-center">
        <div className="rounded-2xl border border-red-200 bg-white p-8 shadow-sm">
          <h1 className="text-xl font-bold text-slate-900">
            {status === 403 ? "403 — Access Denied" : "Store Unavailable"}
          </h1>
          <p className="mt-2 text-sm text-slate-600">{message}</p>
          <Link
            href="/dashboard"
            className="mt-6 inline-block rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white"
          >
            Back to Your Stores
          </Link>
        </div>
      </main>
    );
  }
}
