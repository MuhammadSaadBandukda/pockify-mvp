import { notFound } from "next/navigation";
import { StoreStatus } from "@prisma/client";
import { getStoreBySlug } from "@/services/store.service";
import { StorefrontShell } from "@/components/storefront/StorefrontShell";
import { StorefrontCartClient } from "@/components/storefront/StorefrontCartClient";

export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ slug: string }> };

export default async function StorefrontCartPage({ params }: PageProps) {
  const { slug } = await params;
  const store = await getStoreBySlug(slug);
  if (!store || store.status !== StoreStatus.ACTIVE) {
    notFound();
  }

  return (
    <StorefrontShell store={store}>
      <StorefrontCartClient
        storeSlug={store.slug}
        flatShippingFeePkr={store.flatShippingFeePkr}
      />
    </StorefrontShell>
  );
}
