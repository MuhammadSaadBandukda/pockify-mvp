import { notFound } from "next/navigation";
import { StoreStatus } from "@prisma/client";
import { getStoreBySlug } from "@/services/store.service";
import { formatPkr } from "@/lib/money";
import { StorefrontShell } from "@/components/storefront/StorefrontShell";

export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ slug: string }> };

export default async function StorefrontAboutPage({ params }: PageProps) {
  const { slug } = await params;
  const store = await getStoreBySlug(slug);

  if (!store || store.status !== StoreStatus.ACTIVE) {
    notFound();
  }

  return (
    <StorefrontShell store={store}>
      <main className="mx-auto max-w-4xl space-y-6 px-5 py-10">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h1 className="text-2xl font-bold text-slate-900">About {store.name}</h1>
          <p className="mt-2 text-sm text-slate-600">
            {store.bio || `Trusted Pakistani merchant based in ${store.city}.`}
          </p>
          <div className="mt-4 flex flex-wrap gap-4 text-xs text-slate-600">
            <span>
              <strong>City:</strong> {store.city}
            </span>
            <span>
              <strong>Fulfillment Rate:</strong> {Number(store.fulfillmentRate).toFixed(1)}%
            </span>
            <span>
              <strong>Rating:</strong> ★ {Number(store.ratingAvg).toFixed(1)} (
              {store.reviewCount} reviews)
            </span>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="font-semibold text-slate-900">Shipping Policy (COD)</h2>
            <p className="mt-2 text-sm text-slate-600">
              {store.shippingPolicy ||
                `Cash on Delivery across Pakistan. Flat shipping fee: ${formatPkr(store.flatShippingFeePkr)}.`}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="font-semibold text-slate-900">Return &amp; Exchange Policy</h2>
            <p className="mt-2 text-sm text-slate-600">
              {store.returnPolicy ||
                "Please contact the merchant directly for return or exchange assistance."}
            </p>
          </div>
        </div>

        {store.contactInfo && (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="font-semibold text-slate-900">Contact Merchant</h2>
            <p className="mt-2 text-sm text-slate-600">{store.contactInfo}</p>
          </div>
        )}
      </main>
    </StorefrontShell>
  );
}
