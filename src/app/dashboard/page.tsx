import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/services/auth.service";
import { listOwnedStores } from "@/services/store.service";
import { buildStorefrontUrl, getRootDomain } from "@/lib/constants";
import { formatPkr } from "@/lib/money";
import { CreateStoreForm } from "@/components/dashboard/CreateStoreForm";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/auth/sign-in");
  }

  const stores = await listOwnedStores(user.id);
  const rootDomain = getRootDomain();

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-teal-700">
            Merchant Dashboard
          </p>
          <h1 className="text-2xl font-bold text-slate-900">
            Welcome, {user.fullName || user.email}
          </h1>
        </div>
        <div className="flex items-center gap-3">
          {(user.platformRole === "OPS_ADMIN" || user.platformRole === "SUPER_ADMIN") && (
            <Link
              href="/admin"
              className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-800 hover:bg-amber-100"
            >
              Admin Panel
            </Link>
          )}
          <Link
            href="/"
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Pockify Home
          </Link>
        </div>
      </header>

      <section className="mt-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-lg font-semibold text-slate-900">
            Your Stores ({stores.length})
          </h2>
        </div>

        <div className="mt-4">
          <CreateStoreForm rootDomain={rootDomain} />
        </div>

        {stores.length === 0 ? (
          <div className="mt-6 rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
            <p className="text-sm text-slate-600">
              You haven&apos;t created a store yet. Click{" "}
              <strong>+ Create New Store</strong> above to launch your first COD storefront.
            </p>
          </div>
        ) : (
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            {stores.map((store) => (
              <div
                key={store.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <span
                        className="inline-block h-8 w-8 shrink-0 rounded-lg"
                        style={{ backgroundColor: store.primaryColor || "#111827" }}
                      />
                      <div>
                        <h3 className="font-semibold text-slate-900">{store.name}</h3>
                        <p className="text-xs text-slate-500">
                          {store.city} • Flat Shipping:{" "}
                          {store.flatShippingFeePkr === 0
                            ? "Free"
                            : formatPkr(store.flatShippingFeePkr)}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap justify-end gap-1.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          store.status === "ACTIVE"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-red-50 text-red-700"
                        }`}
                      >
                        {store.status}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          store.aiVerified
                            ? "bg-teal-50 text-teal-700"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {store.aiVerified ? "AI Verified" : "Pending AI Verify"}
                      </span>
                    </div>
                  </div>
                  <p className="mt-3 text-xs text-slate-600">
                    Subdomain:{" "}
                    <a
                      href={buildStorefrontUrl(store.slug)}
                      className="font-mono text-teal-700 hover:underline"
                      target="_blank"
                      rel="noreferrer"
                    >
                      {store.slug}.{rootDomain}
                    </a>
                  </p>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
                  <Link
                    href={`/store/${store.slug}`}
                    className="text-xs font-medium text-slate-600 hover:text-slate-900"
                  >
                    Preview Storefront ↗
                  </Link>
                  <Link
                    href={`/dashboard/stores/${store.id}`}
                    className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    Manage Store →
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
