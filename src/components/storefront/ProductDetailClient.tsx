"use client";

import { useState } from "react";
import Link from "next/link";
import { addToLocalStoreCart } from "@/lib/storefront-cart";
import { formatPkr } from "@/lib/money";
import { formatReviewOutcomeBadge } from "@/lib/review-rules";
import type { ReviewOutcomeTag } from "@prisma/client";

interface ProductDetailClientProps {
  storeSlug: string;
  storeName: string;
  flatShippingFeePkr: number;
  returnPolicy: string | null;
  product: {
    id: string;
    title: string;
    description: string;
    basePricePkr: number;
    compareAtPricePkr: number | null;
    ratingAvg: number;
    reviewCount: number;
    categoryName: string;
    images: Array<{ id: string; url: string; isCover: boolean }>;
    variants: Array<{
      id: string;
      optionName: string | null;
      optionValue: string | null;
      sku: string | null;
      pricePkr: number;
      stockQuantity: number;
      isDefault: boolean;
    }>;
    reviews: Array<{
      id: string;
      rating: number;
      comment: string;
      orderOutcomeTag: ReviewOutcomeTag;
      reviewerName: string;
      createdAt: string;
    }>;
  };
}

export function ProductDetailClient({
  storeSlug,
  flatShippingFeePkr,
  returnPolicy,
  product,
}: ProductDetailClientProps) {
  const firstInStock =
    product.variants.find((v) => v.stockQuantity > 0) ?? product.variants[0];
  const [selectedVariantId, setSelectedVariantId] = useState(firstInStock?.id ?? "");
  const [activeImageUrl, setActiveImageUrl] = useState(
    product.images[0]?.url ?? null
  );
  const [quantity, setQuantity] = useState(1);
  const [addedMessage, setAddedMessage] = useState<string | null>(null);

  // Report Product modal state
  const [showReport, setShowReport] = useState(false);
  const [reportReason, setReportReason] = useState("");
  const [reportFeedback, setReportFeedback] = useState<string | null>(null);
  const [reporting, setReporting] = useState(false);

  const selectedVariant =
    product.variants.find((v) => v.id === selectedVariantId) ?? product.variants[0];
  const isOutOfStock = !selectedVariant || selectedVariant.stockQuantity <= 0;

  async function handleAddToCart() {
    if (!selectedVariant || isOutOfStock) return;

    const variantLabel =
      selectedVariant.optionName && selectedVariant.optionValue
        ? `${selectedVariant.optionName}: ${selectedVariant.optionValue}`
        : selectedVariant.optionValue || null;

    addToLocalStoreCart(storeSlug, {
      productId: product.id,
      variantId: selectedVariant.id,
      title: product.title,
      variantLabel,
      pricePkr: selectedVariant.pricePkr,
      coverImageUrl: product.images[0]?.url ?? null,
      quantity,
      maxStock: selectedVariant.stockQuantity,
    });

    // Also sync to persistent server cart if customer is signed in (best-effort)
    fetch("/api/cart", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        productId: product.id,
        variantId: selectedVariant.id,
        quantity,
      }),
    }).catch(() => {});

    setAddedMessage("Added to cart!");
    setTimeout(() => setAddedMessage(null), 3000);
  }

  async function handleReportSubmit(e: React.FormEvent) {
    e.preventDefault();
    setReportFeedback(null);
    setReporting(true);

    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: product.id,
          reason: reportReason,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setReportFeedback(
          res.status === 401
            ? "Please sign in first to report a product."
            : data.message || "Could not submit report."
        );
        return;
      }
      setReportReason("");
      setReportFeedback("Report submitted to Pockify Trust & Safety team.");
    } catch {
      setReportFeedback("Network error while submitting report.");
    } finally {
      setReporting(false);
    }
  }

  const hasVariations =
    product.variants.length > 1 || Boolean(product.variants[0]?.optionValue);

  return (
    <main className="mx-auto max-w-6xl px-5 py-8">
      <Link
        href={`/store/${storeSlug}`}
        className="text-xs font-semibold text-slate-500 hover:text-slate-900"
      >
        ← Back to Catalog
      </Link>

      <div className="mt-5 grid gap-8 lg:grid-cols-2">
        {/* Image Gallery */}
        <div className="space-y-3">
          <div className="aspect-square w-full overflow-hidden rounded-2xl border border-slate-200 bg-white">
            {activeImageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={activeImageUrl}
                alt={product.title}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-slate-400">
                No product image
              </div>
            )}
          </div>
          {product.images.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {product.images.map((img) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setActiveImageUrl(img.url)}
                  className={`h-16 w-16 shrink-0 overflow-hidden rounded-lg border-2 ${
                    activeImageUrl === img.url
                      ? "border-teal-700"
                      : "border-transparent"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={img.url}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Product Info & Purchase Controls */}
        <div className="space-y-5">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-teal-700">
              {product.categoryName}
            </p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">
              {product.title}
            </h1>
            {product.reviewCount > 0 && (
              <p className="mt-1 text-sm text-amber-600">
                ★ {product.ratingAvg.toFixed(1)} ({product.reviewCount} verified reviews)
              </p>
            )}
          </div>

          <div className="flex items-baseline gap-3">
            <span className="text-2xl font-bold text-slate-900">
              {formatPkr(selectedVariant?.pricePkr ?? product.basePricePkr)}
            </span>
            {product.compareAtPricePkr &&
              product.compareAtPricePkr < product.basePricePkr && (
                <span className="text-sm text-slate-400 line-through">
                  {formatPkr(product.basePricePkr)}
                </span>
              )}
          </div>

          {/* Single-Level Variation Selector */}
          {hasVariations && (
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wide text-slate-600">
                {product.variants[0]?.optionName || "Option"}
              </label>
              <div className="mt-2 flex flex-wrap gap-2">
                {product.variants.map((v) => {
                  const disabled = v.stockQuantity <= 0;
                  const active = v.id === selectedVariant?.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => {
                        setSelectedVariantId(v.id);
                        setQuantity(1);
                      }}
                      className={`rounded-lg border px-3.5 py-2 text-sm font-medium transition ${
                        disabled
                          ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 line-through"
                          : active
                            ? "border-teal-700 bg-teal-50 text-teal-900"
                            : "border-slate-300 bg-white text-slate-700 hover:border-slate-500"
                      }`}
                    >
                      {v.optionValue || "Default"}{" "}
                      {disabled ? "(Out of Stock)" : ""}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Stock & Quantity */}
          <div className="flex items-center gap-4">
            {isOutOfStock ? (
              <span className="rounded-full bg-red-50 px-3 py-1 text-xs font-semibold text-red-700">
                Out of Stock
              </span>
            ) : (
              <>
                <div className="flex items-center rounded-lg border border-slate-300 bg-white">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="px-3 py-1.5 text-sm font-bold text-slate-700"
                  >
                    −
                  </button>
                  <span className="px-3 py-1.5 text-sm font-semibold">{quantity}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setQuantity((q) =>
                        Math.min(selectedVariant.stockQuantity, q + 1)
                      )
                    }
                    className="px-3 py-1.5 text-sm font-bold text-slate-700"
                  >
                    +
                  </button>
                </div>
                <span className="text-xs text-slate-500">
                  {selectedVariant.stockQuantity} available
                </span>
              </>
            )}
          </div>

          <div className="flex flex-wrap gap-3 pt-1">
            <button
              type="button"
              disabled={isOutOfStock}
              onClick={handleAddToCart}
              className="flex-1 rounded-xl bg-teal-700 px-6 py-3 text-sm font-semibold text-white hover:bg-teal-800 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              {isOutOfStock ? "Out of Stock" : "Add to Cart (Cash on Delivery)"}
            </button>
            <Link
              href={`/store/${storeSlug}/cart`}
              className="rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              View Cart
            </Link>
          </div>

          {addedMessage && (
            <div className="rounded-lg bg-emerald-50 p-3 text-sm font-medium text-emerald-800">
              {addedMessage}{" "}
              <Link
                href={`/store/${storeSlug}/checkout`}
                className="underline"
              >
                Proceed to COD Checkout →
              </Link>
            </div>
          )}

          <div className="space-y-3 border-t border-slate-200 pt-5 text-sm text-slate-700">
            <h2 className="font-semibold text-slate-900">Product Description</h2>
            <p className="whitespace-pre-line leading-relaxed">{product.description}</p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-600 space-y-1.5">
            <div>
              <strong>Payment:</strong> Cash on Delivery (COD)
            </div>
            <div>
              <strong>Flat Shipping:</strong>{" "}
              {flatShippingFeePkr === 0 ? "Free" : formatPkr(flatShippingFeePkr)}
            </div>
            {returnPolicy && (
              <div>
                <strong>Return Policy:</strong> {returnPolicy}
              </div>
            )}
          </div>

          {/* Report Product */}
          <div className="pt-2">
            <button
              type="button"
              onClick={() => setShowReport((v) => !v)}
              className="text-xs font-medium text-slate-500 underline hover:text-red-600"
            >
              Report this product
            </button>
            {showReport && (
              <form
                onSubmit={handleReportSubmit}
                className="mt-3 space-y-2 rounded-xl border border-slate-200 bg-white p-4"
              >
                <textarea
                  rows={2}
                  required
                  minLength={5}
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  placeholder="Describe why this listing violates Pockify policies..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
                {reportFeedback && (
                  <p className="text-xs font-medium text-teal-700">{reportFeedback}</p>
                )}
                <button
                  type="submit"
                  disabled={reporting}
                  className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                >
                  {reporting ? "Submitting..." : "Submit Report"}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>

      {/* Verified-Buyer Reviews */}
      <section className="mt-12 border-t border-slate-200 pt-8">
        <h2 className="text-lg font-bold text-slate-900">
          Verified-Buyer Reviews ({product.reviews.length})
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Only buyers with a delivered, disputed, or merchant-cancelled order can post a
          review. Every review carries an immutable order outcome badge.
        </p>

        {product.reviews.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-500">
            No verified reviews yet for this product.
          </div>
        ) : (
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {product.reviews.map((rev) => (
              <div
                key={rev.id}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-amber-600">
                    {"★".repeat(rev.rating)}
                    {"☆".repeat(5 - rev.rating)}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      rev.orderOutcomeTag === "VERIFIED_DELIVERED"
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-amber-50 text-amber-800"
                    }`}
                  >
                    {formatReviewOutcomeBadge(rev.orderOutcomeTag)}
                  </span>
                </div>
                <p className="mt-2 text-sm text-slate-700">{rev.comment}</p>
                <p className="mt-2 text-[11px] text-slate-400">
                  {rev.reviewerName} •{" "}
                  {new Date(rev.createdAt).toLocaleDateString("en-PK")}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
