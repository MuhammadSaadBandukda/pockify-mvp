import { notFound } from "next/navigation";
import { StoreStatus } from "@prisma/client";
import { getStoreBySlug } from "@/services/store.service";
import { StorefrontShell } from "@/components/storefront/StorefrontShell";
import { StorefrontCheckoutClient } from "@/components/storefront/StorefrontCheckoutClient";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ session?: string }>;
};

export default async function StorefrontCheckoutPage({
  params,
  searchParams,
}: PageProps) {
  const { slug } = await params;
  const { session } = await searchParams;
  const store = await getStoreBySlug(slug);

  if (!store || store.status !== StoreStatus.ACTIVE) {
    notFound();
  }

  return (
    <StorefrontShell store={store}>
      <StorefrontCheckoutClient
        storeSlug={store.slug}
        storeName={store.name}
        flatShippingFeePkr={store.flatShippingFeePkr}
        sessionToken={session}
      />
    </StorefrontShell>
  );
}
