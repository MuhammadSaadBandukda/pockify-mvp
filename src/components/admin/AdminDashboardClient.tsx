"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

export interface AdminStoreRow {
  id: string;
  name: string;
  slug: string;
  city: string;
  status: "ACTIVE" | "SUSPENDED";
  aiVerified: boolean;
  ratingAvg: number;
  reviewCount: number;
  fulfillmentRate: number;
  ownerEmail: string;
  productsCount: number;
  ordersCount: number;
}

export interface AdminCategoryRow {
  id: string;
  parent_id: string | null;
  name: string;
  slug: string;
  active_ai_product_count: number;
}

export interface AdminReportRow {
  id: string;
  reason: string;
  status: "OPEN" | "RESOLVED" | "DISMISSED";
  resolutionNotes: string | null;
  createdAt: string;
  product: { id: string; title: string; slug: string; status: string };
  store: { id: string; name: string; slug: string };
  reporterEmail: string;
}

interface AdminDashboardClientProps {
  adminRole: string;
  initialStores: AdminStoreRow[];
  initialCategories: AdminCategoryRow[];
  initialReports: AdminReportRow[];
}

export function AdminDashboardClient({
  adminRole,
  initialStores,
  initialCategories,
  initialReports,
}: AdminDashboardClientProps) {
  const router = useRouter();
  const [tab, setTab] = useState<"stores" | "categories" | "reports">("stores");
  const [stores, setStores] = useState<AdminStoreRow[]>(initialStores);
  const [categories, setCategories] = useState<AdminCategoryRow[]>(initialCategories);
  const [reports, setReports] = useState<AdminReportRow[]>(initialReports);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // New Category Form
  const [catName, setCatName] = useState("");
  const [catParentId, setCatParentId] = useState("");
  const [creatingCat, setCreatingCat] = useState(false);

  async function toggleStoreField(
    storeId: string,
    payload: { aiVerified?: boolean; status?: "ACTIVE" | "SUSPENDED" }
  ) {
    setError(null);
    setBusyId(storeId);
    try {
      const res = await fetch(`/api/admin/stores/${storeId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || "Could not update store.");
        return;
      }
      setStores((prev) =>
        prev.map((s) =>
          s.id === storeId
            ? {
                ...s,
                aiVerified: data.store.aiVerified,
                status: data.store.status,
              }
            : s
        )
      );
      router.refresh();
    } catch {
      setError("Network error while updating store.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleCreateCategory(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setCreatingCat(true);
    try {
      const res = await fetch("/api/admin/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: catName,
          parentId: catParentId || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || "Could not create category.");
        return;
      }
      setCategories((prev) => [
        ...prev,
        {
          id: data.category.id,
          parent_id: data.category.parentId,
          name: data.category.name,
          slug: data.category.slug,
          active_ai_product_count: 0,
        },
      ]);
      setCatName("");
      setCatParentId("");
      router.refresh();
    } catch {
      setError("Network error while creating category.");
    } finally {
      setCreatingCat(false);
    }
  }

  async function handleDeleteCategory(categoryId: string) {
    setError(null);
    setBusyId(categoryId);
    try {
      const res = await fetch(`/api/admin/categories/${categoryId}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || "Could not delete category.");
        return;
      }
      setCategories((prev) => prev.filter((c) => c.id !== categoryId));
      router.refresh();
    } catch {
      setError("Network error while deleting category.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleResolveReport(
    reportId: string,
    action: "TAKEDOWN" | "DISMISS"
  ) {
    setError(null);
    setBusyId(reportId);
    try {
      const res = await fetch(`/api/admin/reports/${reportId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          notes:
            action === "TAKEDOWN"
              ? "Removed for policy violation by Pockify Admin."
              : "Reviewed and dismissed.",
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || "Could not resolve report.");
        return;
      }
      setReports((prev) =>
        prev.map((r) =>
          r.id === reportId
            ? {
                ...r,
                status: data.report.status,
                resolutionNotes: data.report.resolutionNotes,
                product:
                  action === "TAKEDOWN"
                    ? { ...r.product, status: "ARCHIVED" }
                    : r.product,
              }
            : r
        )
      );
      router.refresh();
    } catch {
      setError("Network error while resolving report.");
    } finally {
      setBusyId(null);
    }
  }

  const openReportsCount = reports.filter((r) => r.status === "OPEN").length;

  return (
    <main className="mx-auto max-w-6xl px-6 py-10">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-amber-700">
            Pockify Platform Admin • {adminRole}
          </p>
          <h1 className="text-2xl font-bold text-slate-900">
            Trust, AI Verification &amp; Moderation
          </h1>
        </div>
        <div className="flex gap-3">
          <Link
            href="/dashboard"
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Merchant Dashboard
          </Link>
          <Link
            href="/"
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Home
          </Link>
        </div>
      </header>

      <nav className="mt-6 flex gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setTab("stores")}
          className={`border-b-2 px-4 py-2.5 text-sm font-medium ${
            tab === "stores"
              ? "border-amber-600 text-amber-800"
              : "border-transparent text-slate-600 hover:text-slate-900"
          }`}
        >
          Stores &amp; AI Verification ({stores.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("categories")}
          className={`border-b-2 px-4 py-2.5 text-sm font-medium ${
            tab === "categories"
              ? "border-amber-600 text-amber-800"
              : "border-transparent text-slate-600 hover:text-slate-900"
          }`}
        >
          Master Categories ({categories.length})
        </button>
        <button
          type="button"
          onClick={() => setTab("reports")}
          className={`border-b-2 px-4 py-2.5 text-sm font-medium ${
            tab === "reports"
              ? "border-amber-600 text-amber-800"
              : "border-transparent text-slate-600 hover:text-slate-900"
          }`}
        >
          Reported Products ({openReportsCount} open)
        </button>
      </nav>

      {error && (
        <div className="mt-5 rounded-lg bg-red-50 p-3 text-sm text-red-700 ring-1 ring-red-200">
          {error}
        </div>
      )}

      {/* TAB 1: STORES */}
      {tab === "stores" && (
        <section className="mt-6 overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Store</th>
                <th className="px-4 py-3">Owner</th>
                <th className="px-4 py-3">Metrics</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Admin Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {stores.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">{s.name}</div>
                    <div className="text-xs text-slate-500">
                      <Link
                        href={`/store/${s.slug}`}
                        className="font-mono text-teal-700 hover:underline"
                      >
                        /{s.slug}
                      </Link>{" "}
                      • {s.city}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">{s.ownerEmail}</td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    <div>
                      {s.productsCount} products • {s.ordersCount} orders
                    </div>
                    <div>
                      ★ {s.ratingAvg.toFixed(1)} ({s.reviewCount}) •{" "}
                      {s.fulfillmentRate.toFixed(0)}% fulfilled
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1.5">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                          s.status === "ACTIVE"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-red-50 text-red-700"
                        }`}
                      >
                        {s.status}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                          s.aiVerified
                            ? "bg-teal-50 text-teal-700"
                            : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {s.aiVerified ? "AI Verified" : "Unverified"}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        disabled={busyId === s.id}
                        onClick={() =>
                          toggleStoreField(s.id, { aiVerified: !s.aiVerified })
                        }
                        className="rounded-lg border border-teal-600 px-3 py-1 text-xs font-semibold text-teal-700 hover:bg-teal-50 disabled:opacity-50"
                      >
                        {s.aiVerified ? "Revoke AI Verify" : "Approve AI Verify"}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === s.id}
                        onClick={() =>
                          toggleStoreField(s.id, {
                            status: s.status === "ACTIVE" ? "SUSPENDED" : "ACTIVE",
                          })
                        }
                        className={`rounded-lg px-3 py-1 text-xs font-semibold disabled:opacity-50 ${
                          s.status === "ACTIVE"
                            ? "border border-red-300 text-red-700 hover:bg-red-50"
                            : "bg-emerald-700 text-white hover:bg-emerald-800"
                        }`}
                      >
                        {s.status === "ACTIVE" ? "Suspend" : "Reactivate"}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {/* TAB 2: MASTER CATEGORIES */}
      {tab === "categories" && (
        <section className="mt-6 max-w-3xl space-y-6">
          <form
            onSubmit={handleCreateCategory}
            className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-3"
          >
            <input
              type="text"
              required
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="New Master Category Name"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <select
              value={catParentId}
              onChange={(e) => setCatParentId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">Top-Level Category</option>
              {categories
                .filter((c) => !c.parent_id)
                .map((parent) => (
                  <option key={parent.id} value={parent.id}>
                    Under: {parent.name}
                  </option>
                ))}
            </select>
            <button
              type="submit"
              disabled={creatingCat}
              className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
            >
              {creatingCat ? "Adding..." : "+ Add Category"}
            </button>
          </form>

          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-sm">
            {categories.map((cat) => (
              <div
                key={cat.id}
                className="flex items-center justify-between px-5 py-3 text-sm"
              >
                <div>
                  <span className="font-medium text-slate-900">
                    {cat.parent_id ? `↳ ${cat.name}` : cat.name}
                  </span>
                  <span className="ml-2 font-mono text-xs text-slate-400">
                    /{cat.slug}
                  </span>
                  <span className="ml-2 text-xs text-teal-700">
                    ({cat.active_ai_product_count} AI products)
                  </span>
                </div>
                <button
                  type="button"
                  disabled={busyId === cat.id}
                  onClick={() => handleDeleteCategory(cat.id)}
                  className="text-xs font-semibold text-red-600 hover:underline disabled:opacity-50"
                >
                  Delete
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* TAB 3: REPORTED PRODUCTS */}
      {tab === "reports" && (
        <section className="mt-6 space-y-4">
          {reports.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
              No product reports submitted yet.
            </div>
          ) : (
            reports.map((rep) => (
              <div
                key={rep.id}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold text-slate-900">
                      {rep.product.title}
                    </span>{" "}
                    <span className="text-xs text-slate-500">
                      ({rep.store.name} • Product status: {rep.product.status})
                    </span>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      rep.status === "OPEN"
                        ? "bg-red-50 text-red-700"
                        : rep.status === "RESOLVED"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {rep.status}
                  </span>
                </div>
                <p className="mt-2 text-sm text-slate-700">
                  <strong>Reason:</strong> {rep.reason}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Reported by {rep.reporterEmail} on{" "}
                  {new Date(rep.createdAt).toLocaleString("en-PK")}
                </p>
                {rep.status === "OPEN" && (
                  <div className="mt-4 flex gap-2">
                    <button
                      type="button"
                      disabled={busyId === rep.id}
                      onClick={() => handleResolveReport(rep.id, "TAKEDOWN")}
                      className="rounded-lg bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                    >
                      Takedown / Unpublish Product
                    </button>
                    <button
                      type="button"
                      disabled={busyId === rep.id}
                      onClick={() => handleResolveReport(rep.id, "DISMISS")}
                      className="rounded-lg border border-slate-300 px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      Dismiss Report
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </section>
      )}
    </main>
  );
}
