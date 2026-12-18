"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { formatPkr } from "@/lib/money";
import { formatReviewOutcomeBadge, resolveReviewOutcomeTag } from "@/lib/review-rules";
import type { OrderSource, OrderStatus, ReviewOutcomeTag } from "@prisma/client";

export interface AccountOrderView {
  id: string;
  orderNumber: string;
  storeName: string;
  storeSlug: string;
  orderSource: OrderSource;
  status: OrderStatus;
  subtotalPkr: number;
  shippingFeePkr: number;
  totalPkr: number;
  createdAt: string;
  items: Array<{
    id: string;
    productTitleSnapshot: string;
    variantLabelSnapshot: string | null;
    unitPricePkrSnapshot: number;
    quantity: number;
    lineTotalPkr: number;
    review: {
      id: string;
      rating: number;
      comment: string;
      orderOutcomeTag: ReviewOutcomeTag;
    } | null;
  }>;
}

interface AccountClientProps {
  userEmail: string;
  userName: string | null;
  initialOrders: AccountOrderView[];
}

export function AccountClient({
  userEmail,
  userName,
  initialOrders,
}: AccountClientProps) {
  const router = useRouter();
  const [orders, setOrders] = useState<AccountOrderView[]>(initialOrders);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);

  // Review draft keyed by orderItemId
  const [reviewingItemId, setReviewingItemId] = useState<string | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);

  // MCP Token state
  const [mcpToken, setMcpToken] = useState<string | null>(null);
  const [mcpTokenExpires, setMcpTokenExpires] = useState<string | null>(null);
  const [mintingToken, setMintingToken] = useState(false);

  async function handleOrderAction(orderId: string, action: "CANCEL" | "DISPUTE") {
    setActionError(null);
    setBusyOrderId(orderId);
    try {
      const res = await fetch(`/api/account/orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.message || "Could not update order.");
        return;
      }
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, status: data.order.status } : o))
      );
      router.refresh();
    } catch {
      setActionError("Network error while updating order.");
    } finally {
      setBusyOrderId(null);
    }
  }

  async function handleSubmitReview(e: React.FormEvent, orderItemId: string) {
    e.preventDefault();
    setActionError(null);
    setSubmittingReview(true);
    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderItemId,
          rating: reviewRating,
          comment: reviewComment,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.message || "Could not submit review.");
        return;
      }
      setOrders((prev) =>
        prev.map((o) => ({
          ...o,
          items: o.items.map((item) =>
            item.id === orderItemId
              ? {
                  ...item,
                  review: {
                    id: data.review.id,
                    rating: data.review.rating,
                    comment: data.review.comment,
                    orderOutcomeTag: data.review.orderOutcomeTag,
                  },
                }
              : item
          ),
        }))
      );
      setReviewingItemId(null);
      setReviewComment("");
      setReviewRating(5);
      router.refresh();
    } catch {
      setActionError("Network error while submitting review.");
    } finally {
      setSubmittingReview(false);
    }
  }

  async function handleMintMcpToken() {
    setMintingToken(true);
    try {
      const res = await fetch("/api/account/mcp-token", { method: "POST" });
      if (res.ok) {
        const data = await res.json();
        setMcpToken(data.token);
        setMcpTokenExpires(data.expiresAt);
      }
    } finally {
      setMintingToken(false);
    }
  }

  return (
    <main className="mx-auto max-w-5xl px-6 py-10">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-teal-700">
            Customer Account
          </p>
          <h1 className="text-2xl font-bold text-slate-900">
            {userName || userEmail}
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

      {/* MCP Personal Token Generator for Claude / ChatGPT / MCP Inspector */}
      <section className="mt-8 rounded-2xl border border-teal-200 bg-teal-50/50 p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-bold text-teal-900">
              AI Shopping Assistant Token (MCP `/mcp/v1`)
            </h2>
            <p className="mt-1 text-xs text-teal-800">
              Use this 24-hour Bearer token in Claude, ChatGPT, or MCP Inspector to enable
              personal cart, `initiate_checkout`, and `get_order_status` tools.
            </p>
          </div>
          <button
            type="button"
            onClick={handleMintMcpToken}
            disabled={mintingToken}
            className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
          >
            {mintingToken ? "Generating..." : "Generate MCP Token"}
          </button>
        </div>

        {mcpToken && (
          <div className="mt-4 rounded-xl border border-teal-200 bg-white p-3">
            <p className="text-[11px] font-semibold text-slate-500">
              Authorization Header (expires{" "}
              {mcpTokenExpires ? new Date(mcpTokenExpires).toLocaleString() : "in 24h"}):
            </p>
            <code className="mt-1 block break-all font-mono text-xs text-slate-900">
              Bearer {mcpToken}
            </code>
          </div>
        )}
      </section>

      {actionError && (
        <div className="mt-6 rounded-lg bg-red-50 p-3 text-sm text-red-700 ring-1 ring-red-200">
          {actionError}
        </div>
      )}

      {/* Orders & Verified Reviews */}
      <section className="mt-8 space-y-4">
        <h2 className="text-lg font-semibold text-slate-900">
          Your COD Orders ({orders.length})
        </h2>

        {orders.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
            You have not placed any orders yet while signed in.
          </div>
        ) : (
          orders.map((order) => {
            const canReview = resolveReviewOutcomeTag(order.status) !== null;
            return (
              <div
                key={order.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                  <div>
                    <span className="font-mono text-sm font-bold text-slate-900">
                      #{order.orderNumber}
                    </span>
                    <span className="ml-2 text-xs text-slate-500">
                      from{" "}
                      <Link
                        href={`/store/${order.storeSlug}`}
                        className="font-semibold text-teal-700 hover:underline"
                      >
                        {order.storeName}
                      </Link>{" "}
                      • {new Date(order.createdAt).toLocaleDateString("en-PK")}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        order.orderSource === "AI_PLUGIN"
                          ? "bg-purple-50 text-purple-700"
                          : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {order.orderSource === "AI_PLUGIN" ? "AI Plugin" : "Storefront"}
                    </span>
                    <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800">
                      {order.status.replaceAll("_", " ")}
                    </span>
                    <span className="text-sm font-bold text-slate-900">
                      {formatPkr(order.totalPkr)}
                    </span>
                  </div>
                </div>

                <div className="mt-3 divide-y divide-slate-100">
                  {order.items.map((item) => (
                    <div key={item.id} className="py-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                        <div>
                          <span className="font-medium text-slate-900">
                            {item.productTitleSnapshot}
                          </span>
                          {item.variantLabelSnapshot && (
                            <span className="ml-1.5 text-xs text-slate-500">
                              ({item.variantLabelSnapshot})
                            </span>
                          )}
                          <span className="ml-2 text-xs text-slate-500">
                            × {item.quantity} ({formatPkr(item.lineTotalPkr)})
                          </span>
                        </div>

                        {item.review ? (
                          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                            Reviewed ({"★".repeat(item.review.rating)}) •{" "}
                            {formatReviewOutcomeBadge(item.review.orderOutcomeTag)}
                          </span>
                        ) : canReview ? (
                          <button
                            type="button"
                            onClick={() =>
                              setReviewingItemId(
                                reviewingItemId === item.id ? null : item.id
                              )
                            }
                            className="text-xs font-semibold text-teal-700 hover:underline"
                          >
                            {reviewingItemId === item.id
                              ? "Cancel Review"
                              : "Write Verified Review"}
                          </button>
                        ) : null}
                      </div>

                      {reviewingItemId === item.id && (
                        <form
                          onSubmit={(e) => handleSubmitReview(e, item.id)}
                          className="mt-3 space-y-2 rounded-xl bg-slate-50 p-3.5"
                        >
                          <div className="flex items-center gap-3">
                            <label className="text-xs font-semibold text-slate-700">
                              Rating:
                            </label>
                            <select
                              value={reviewRating}
                              onChange={(e) =>
                                setReviewRating(Number.parseInt(e.target.value, 10))
                              }
                              className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                            >
                              {[5, 4, 3, 2, 1].map((n) => (
                                <option key={n} value={n}>
                                  {n} Star{n > 1 ? "s" : ""}
                                </option>
                              ))}
                            </select>
                          </div>
                          <textarea
                            rows={2}
                            required
                            minLength={3}
                            maxLength={500}
                            value={reviewComment}
                            onChange={(e) => setReviewComment(e.target.value)}
                            placeholder="Share your honest experience (quality, delivery, accuracy)..."
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
                          />
                          <button
                            type="submit"
                            disabled={submittingReview}
                            className="rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
                          >
                            {submittingReview ? "Posting..." : "Post Verified Review"}
                          </button>
                        </form>
                      )}
                    </div>
                  ))}
                </div>

                {/* Customer Order Actions */}
                <div className="mt-3 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3">
                  {order.status === "PENDING" && (
                    <button
                      type="button"
                      disabled={busyOrderId === order.id}
                      onClick={() => handleOrderAction(order.id, "CANCEL")}
                      className="rounded-lg border border-red-300 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                    >
                      Cancel Order
                    </button>
                  )}
                  {(order.status === "CONFIRMED" || order.status === "DISPATCHED") && (
                    <button
                      type="button"
                      disabled={busyOrderId === order.id}
                      onClick={() => handleOrderAction(order.id, "DISPUTE")}
                      className="rounded-lg border border-amber-300 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-50 disabled:opacity-50"
                    >
                      Report Not Delivered / Disputed
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </section>
    </main>
  );
}
