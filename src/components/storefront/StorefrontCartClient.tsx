"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  readLocalStoreCart,
  writeLocalStoreCart,
  type LocalCartItem,
} from "@/lib/storefront-cart";
import { formatPkr } from "@/lib/money";

interface StorefrontCartClientProps {
  storeSlug: string;
  flatShippingFeePkr: number;
}

export function StorefrontCartClient({
  storeSlug,
  flatShippingFeePkr,
}: StorefrontCartClientProps) {
  const [items, setItems] = useState<LocalCartItem[]>([]);

  useEffect(() => {
    setItems(readLocalStoreCart(storeSlug));
  }, [storeSlug]);

  function updateQty(variantId: string, nextQty: number) {
    const updated =
      nextQty <= 0
        ? items.filter((i) => i.variantId !== variantId)
        : items.map((i) =>
            i.variantId === variantId
              ? { ...i, quantity: Math.min(nextQty, i.maxStock) }
              : i
          );
    setItems(updated);
    writeLocalStoreCart(storeSlug, updated);
  }

  const subtotal = items.reduce((sum, i) => sum + i.pricePkr * i.quantity, 0);
  const total = items.length > 0 ? subtotal + flatShippingFeePkr : 0;

  return (
    <main className="mx-auto max-w-4xl px-5 py-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-slate-900">Shopping Cart</h1>
        <Link
          href={`/store/${storeSlug}`}
          className="text-xs font-semibold text-teal-700 hover:underline"
        >
          ← Continue Shopping
        </Link>
      </div>

      {items.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <p className="text-sm text-slate-600">Your cart is empty.</p>
          <Link
            href={`/store/${storeSlug}`}
            className="mt-4 inline-block rounded-lg bg-slate-900 px-5 py-2 text-sm font-semibold text-white"
          >
            Browse Products
          </Link>
        </div>
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          <div className="space-y-3 lg:col-span-2">
            {items.map((item) => (
              <div
                key={item.variantId}
                className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="flex items-center gap-3">
                  {item.coverImageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.coverImageUrl}
                      alt={item.title}
                      className="h-16 w-16 rounded-lg object-cover ring-1 ring-slate-200"
                    />
                  ) : (
                    <div className="flex h-16 w-16 items-center justify-center rounded-lg bg-slate-100 text-xs text-slate-400">
                      No img
                    </div>
                  )}
                  <div>
                    <h2 className="font-semibold text-slate-900">{item.title}</h2>
                    {item.variantLabel && (
                      <p className="text-xs text-slate-500">{item.variantLabel}</p>
                    )}
                    <p className="mt-1 text-sm font-semibold text-teal-700">
                      {formatPkr(item.pricePkr)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => updateQty(item.variantId, item.quantity - 1)}
                    className="h-8 w-8 rounded-lg border border-slate-300 text-sm font-bold"
                  >
                    −
                  </button>
                  <span className="w-6 text-center text-sm font-semibold">
                    {item.quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => updateQty(item.variantId, item.quantity + 1)}
                    className="h-8 w-8 rounded-lg border border-slate-300 text-sm font-bold"
                  >
                    +
                  </button>
                </div>
              </div>
            ))}
          </div>

          <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="font-semibold text-slate-900">Order Summary (COD)</h2>
            <div className="mt-4 space-y-2 text-sm text-slate-600">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span className="font-medium text-slate-900">{formatPkr(subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span>Flat COD Shipping</span>
                <span className="font-medium text-slate-900">
                  {flatShippingFeePkr === 0 ? "Free" : formatPkr(flatShippingFeePkr)}
                </span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
                <span>Total (PKR)</span>
                <span>{formatPkr(total)}</span>
              </div>
            </div>

            <Link
              href={`/store/${storeSlug}/checkout`}
              className="mt-5 block w-full rounded-xl bg-teal-700 py-3 text-center text-sm font-semibold text-white hover:bg-teal-800"
            >
              Proceed to COD Checkout →
            </Link>
          </aside>
        </div>
      )}
    </main>
  );
}
