import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { StoreStatus } from "@prisma/client";
import { getStoreBySlug } from "@/services/store.service";
import { getStorefrontCatalog } from "@/services/storefront.service";
import { formatPkr, getEffectivePricePkr } from "@/lib/money";
import { StorefrontShell } from "@/components/storefront/StorefrontShell";

export const dynamic = "force-dynamic";

type StorePageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ collection?: string; q?: string }>;
};

export async function generateMetadata({
  params,
}: StorePageProps): Promise<Metadata> {
  const { slug } = await params;

  try {
    const store = await getStoreBySlug(slug);
    if (!store) {
      return { title: "Store Not Found — Pockify" };
    }

    if (store.status === StoreStatus.SUSPENDED) {
      return { title: `${store.name} — Currently Unavailable` };
    }

    const description =
      store.bio ||
      `Shop Cash on Delivery from ${store.name} (${store.city}) on Pockify.`;

    return {
      title: `${store.name} — Shop Online in Pakistan`,
      description,
      openGraph: {
        title: store.name,
        description,
        ...(store.bannerUrl ? { images: [{ url: store.bannerUrl }] } : {}),
      },
    };
  } catch {
    return { title: `${slug} — Pockify Storefront` };
  }
}

export default async function StorefrontHomePage({
  params,
  searchParams,
}: StorePageProps) {
  const { slug } = await params;
  const { collection, q } = await searchParams;

  const catalog = await getStorefrontCatalog(slug, {
    collectionSlug: collection,
    query: q,
  });

  if (!catalog) {
    notFound();
  }

  const { store, collections, products } = catalog;

  // Locked FR-MVP-02: Suspended stores render a clean unavailable notice
  if (store.status === StoreStatus.SUSPENDED) {
    return (
      <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center px-6 text-center">
        <div className="w-full rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wide text-amber-700">
            Store Notice
          </p>
          <h1 className="mt-2 text-2xl font-bold text-slate-900">{store.name}</h1>
          <p className="mt-3 text-sm text-slate-600">
            This store is currently unavailable. New orders and checkout are temporarily
            paused.
          </p>
        </div>
        <footer className="mt-8 text-xs text-slate-400">Powered by Pockify</footer>
      </main>
    );
  }

  return (
    <StorefrontShell store={store}>
      {/* Hero Banner */}
      {store.bannerUrl && (
        <div className="relative h-48 w-full overflow-hidden bg-slate-900 sm:h-64">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={store.bannerUrl}
            alt={store.name}
            className="h-full w-full object-cover opacity-85"
          />
        </div>
      )}

      <main className="mx-auto max-w-6xl px-5 py-8">
        {store.bio && (
          <p className="max-w-2xl text-sm text-slate-600 sm:text-base">{store.bio}</p>
        )}

        {/* Search & Collection Filters */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/store/${store.slug}`}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                !collection
                  ? "bg-slate-900 text-white"
                  : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
              }`}
            >
              All Products
            </Link>
            {collections.map((col) => (
              <Link
                key={col.id}
                href={`/store/${store.slug}?collection=${encodeURIComponent(col.slug)}`}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                  collection === col.slug
                    ? "bg-slate-900 text-white"
                    : "border border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                }`}
              >
                {col.name}
              </Link>
            ))}
          </div>

          <form
            action={`/store/${store.slug}`}
            method="GET"
            className="flex w-full gap-2 sm:w-auto"
          >
            {collection && <input type="hidden" name="collection" value={collection} />}
            <input
              type="search"
              name="q"
              defaultValue={q ?? ""}
              placeholder="Search products..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm sm:w-60"
            />
            <button
              type="submit"
              className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
            >
              Search
            </button>
          </form>
        </div>

        {/* Product Grid */}
        {products.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center text-sm text-slate-500">
            No published products found matching your filter.
          </div>
        ) : (
          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {products.map((product) => {
              const effectivePrice = getEffectivePricePkr(
                product.basePricePkr,
                product.compareAtPricePkr
              );
              const isOnSale = effectivePrice < product.basePricePkr;

              return (
                <Link
                  key={product.id}
                  href={`/store/${store.slug}/products/${product.slug}`}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:shadow-md"
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100">
                    {product.images[0]?.url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={product.images[0].url}
                        alt={product.title}
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex h-full items-center justify-center text-xs text-slate-400">
                        No Image
                      </div>
                    )}
                    {!product.inStock && (
                      <span className="absolute left-3 top-3 rounded-full bg-red-600 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                        Out of Stock
                      </span>
                    )}
                    {product.inStock && isOnSale && (
                      <span className="absolute left-3 top-3 rounded-full bg-teal-700 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                        Sale
                      </span>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <p className="text-[11px] font-medium text-slate-500">
                        {product.masterCategory.name}
                      </p>
                      <h2 className="mt-1 line-clamp-2 text-base font-semibold text-slate-900 group-hover:text-teal-700">
                        {product.title}
                      </h2>
                    </div>

                    <div className="mt-4 flex items-end justify-between">
                      <div>
                        <span className="text-base font-bold text-slate-900">
                          {formatPkr(effectivePrice)}
                        </span>
                        {isOnSale && (
                          <span className="ml-2 text-xs text-slate-400 line-through">
                            {formatPkr(product.basePricePkr)}
                          </span>
                        )}
                      </div>
                      {product.reviewCount > 0 && (
                        <span className="text-xs font-medium text-amber-600">
                          ★ {product.ratingAvg.toFixed(1)} ({product.reviewCount})
                        </span>
                      )}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </main>
    </StorefrontShell>
  );
}
