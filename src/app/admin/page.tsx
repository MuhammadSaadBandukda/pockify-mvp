import Link from "next/link";
import { redirect } from "next/navigation";
import { PlatformRole } from "@prisma/client";
import { getCurrentUser } from "@/services/auth.service";
import { listAllStoresForAdmin } from "@/services/admin.service";
import { listMasterCategories } from "@/services/catalog.service";
import { listProductReportsForAdmin } from "@/services/moderation.service";
import { AdminDashboardClient } from "@/components/admin/AdminDashboardClient";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/auth/sign-in");
  }

  const isAdmin =
    user.platformRole === PlatformRole.OPS_ADMIN ||
    user.platformRole === PlatformRole.SUPER_ADMIN;

  if (!isAdmin) {
    return (
      <main className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center px-6 text-center">
        <div className="rounded-2xl border border-red-200 bg-white p-8 shadow-sm">
          <h1 className="text-xl font-bold text-slate-900">403 — Access Denied</h1>
          <p className="mt-2 text-sm text-slate-600">
            This area is restricted to Pockify Super Admin and Operations/Support Admin
            accounts.
          </p>
          <Link
            href="/dashboard"
            className="mt-6 inline-block rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white"
          >
            Go to Merchant Dashboard
          </Link>
        </div>
      </main>
    );
  }

  const [stores, categories, reports] = await Promise.all([
    listAllStoresForAdmin(user),
    listMasterCategories(),
    listProductReportsForAdmin(user),
  ]);

  return (
    <AdminDashboardClient
      adminRole={user.platformRole}
      initialStores={stores.map((s) => ({
        id: s.id,
        name: s.name,
        slug: s.slug,
        city: s.city,
        status: s.status,
        aiVerified: s.aiVerified,
        ratingAvg: s.ratingAvg,
        reviewCount: s.reviewCount,
        fulfillmentRate: s.fulfillmentRate,
        ownerEmail: s.owner.email,
        productsCount: s._count.products,
        ordersCount: s._count.orders,
      }))}
      initialCategories={categories}
      initialReports={reports.map((r) => ({
        id: r.id,
        reason: r.reason,
        status: r.status,
        resolutionNotes: r.resolutionNotes,
        createdAt: r.createdAt.toISOString(),
        product: {
          id: r.product.id,
          title: r.product.title,
          slug: r.product.slug,
          status: r.product.status,
        },
        store: {
          id: r.store.id,
          name: r.store.name,
          slug: r.store.slug,
        },
        reporterEmail: r.reporter.email,
      }))}
    />
  );
}
