"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  clearLocalStoreCart,
  readLocalStoreCart,
  type LocalCartItem,
} from "@/lib/storefront-cart";
import { formatPkr } from "@/lib/money";

interface CheckoutItemView {
  variantId: string;
  title: string;
  variantLabel: string | null;
  unitPricePkr: number;
  quantity: number;
  lineTotalPkr: number;
}

interface StorefrontCheckoutClientProps {
  storeSlug: string;
  storeName: string;
  flatShippingFeePkr: number;
  sessionToken?: string;
}

export function StorefrontCheckoutClient({
  storeSlug,
  storeName,
  flatShippingFeePkr,
  sessionToken,
}: StorefrontCheckoutClientProps) {
  const router = useRouter();
  const [items, setItems] = useState<CheckoutItemView[]>([]);
  const [shippingFee, setShippingFee] = useState(flatShippingFeePkr);
  const [isAiSession, setIsAiSession] = useState(Boolean(sessionToken));
  const [loadingSession, setLoadingSession] = useState(Boolean(sessionToken));
  const [sessionError, setSessionError] = useState<string | null>(null);

  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [city, setCity] = useState("Lahore");
  const [address, setAddress] = useState("");
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (sessionToken) {
      setLoadingSession(true);
      fetch(
        `/api/checkout/session?token=${encodeURIComponent(sessionToken)}&storeSlug=${encodeURIComponent(storeSlug)}`
      )
        .then(async (res) => {
          const data = await res.json();
          if (!res.ok) {
            setSessionError(data.message || "Checkout session is invalid or expired.");
            return;
          }
          const s = data.session;
          setIsAiSession(s.source === "AI_PLUGIN");
          setShippingFee(s.merchant.flat_shipping_fee_pkr);
          setItems(
            s.merchant.items.map(
              (i: {
                variant_id: string;
                title: string;
                variant_label: string | null;
                unit_price_pkr: number;
                quantity: number;
                line_total_pkr: number;
              }) => ({
                variantId: i.variant_id,
                title: i.title,
                variantLabel: i.variant_label,
                unitPricePkr: i.unit_price_pkr,
                quantity: i.quantity,
                lineTotalPkr: i.line_total_pkr,
              })
            )
          );
          if (s.customerPrefill?.name) setCustomerName(s.customerPrefill.name);
          if (s.customerPrefill?.email) setEmail(s.customerPrefill.email);
          if (s.customerPrefill?.phone) setPhone(s.customerPrefill.phone);
        })
        .catch(() => {
          setSessionError("Could not load checkout session.");
        })
        .finally(() => setLoadingSession(false));
    } else {
      const local: LocalCartItem[] = readLocalStoreCart(storeSlug);
      setItems(
        local.map((i) => ({
          variantId: i.variantId,
          title: i.title,
          variantLabel: i.variantLabel,
          unitPricePkr: i.pricePkr,
          quantity: i.quantity,
          lineTotalPkr: i.pricePkr * i.quantity,
        }))
      );
    }
  }, [sessionToken, storeSlug]);

  const subtotal = items.reduce((sum, i) => sum + i.lineTotalPkr, 0);
  const total = items.length > 0 ? subtotal + shippingFee : 0;

  async function handlePlaceOrder(e: React.FormEvent) {
    e.preventDefault();
    setSubmitError(null);
    setSubmitting(true);

    try {
      const payload = sessionToken
        ? {
            storeSlug,
            sessionToken,
            customerName,
            phone,
            email: email.trim() || undefined,
            city,
            address,
          }
        : {
            storeSlug,
            items: items.map((i) => ({
              variantId: i.variantId,
              quantity: i.quantity,
            })),
            customerName,
            phone,
            email: email.trim() || undefined,
            city,
            address,
          };

      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setSubmitError(data.message || "Could not place COD order.");
        return;
      }

      if (!sessionToken) {
        clearLocalStoreCart(storeSlug);
      }
      router.push(`/store/${storeSlug}/orders/${data.order.orderNumber}`);
    } catch {
      setSubmitError("Network error while placing order.");
    } finally {
      setSubmitting(false);
    }
  }

  if (loadingSession) {
    return (
      <main className="mx-auto max-w-3xl px-5 py-12 text-center text-sm text-slate-600">
        Validating your live prices and inventory with {storeName}...
      </main>
    );
  }

  if (sessionError) {
    return (
      <main className="mx-auto max-w-xl px-5 py-12 text-center">
        <div className="rounded-2xl border border-red-200 bg-white p-8 shadow-sm">
          <h1 className="text-xl font-bold text-slate-900">Checkout Link Unavailable</h1>
          <p className="mt-2 text-sm text-red-700">{sessionError}</p>
          <Link
            href={`/store/${storeSlug}`}
            className="mt-6 inline-block rounded-lg bg-slate-900 px-5 py-2 text-sm font-semibold text-white"
          >
            Return to {storeName}
          </Link>
        </div>
      </main>
    );
  }

  if (items.length === 0) {
    return (
      <main className="mx-auto max-w-xl px-5 py-12 text-center">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <h1 className="text-xl font-bold text-slate-900">No Items to Checkout</h1>
          <p className="mt-2 text-sm text-slate-600">
            Add items to your cart on {storeName} first.
          </p>
          <Link
            href={`/store/${storeSlug}`}
            className="mt-6 inline-block rounded-lg bg-slate-900 px-5 py-2 text-sm font-semibold text-white"
          >
            Browse Catalog
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-5xl px-5 py-8">
      <h1 className="text-2xl font-bold text-slate-900">Cash on Delivery Checkout</h1>
      {isAiSession && (
        <div className="mt-3 rounded-xl bg-teal-50 p-3.5 text-xs font-medium text-teal-900 ring-1 ring-teal-200">
          Verified AI Plugin Checkout Session — prices &amp; stock were authoritatively
          validated by Pockify. Review your items below and confirm to place your COD order.
        </div>
      )}

      <div className="mt-6 grid gap-8 lg:grid-cols-5">
        <form
          onSubmit={handlePlaceOrder}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-3"
        >
          <h2 className="text-base font-semibold text-slate-900">
            Pakistani Delivery Details
          </h2>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Full Name *
              </label>
              <input
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Hamza Tariq"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Pakistani Mobile Number *
              </label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="03001234567"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">City *</label>
              <input
                type="text"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="Lahore"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Email (Optional)
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700">
                Complete Delivery Address *
              </label>
              <textarea
                rows={3}
                required
                minLength={8}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="House #, Street, Sector / Block, Area, Nearest Landmark"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 p-3.5 text-xs text-slate-700">
            <strong>Payment Method:</strong> Cash on Delivery (COD) — pay in PKR when your
            parcel arrives.
          </div>

          {submitError && (
            <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700 ring-1 ring-red-200">
              {submitError}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-teal-700 py-3 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
          >
            {submitting
              ? "Confirming Order..."
              : `Place COD Order (${formatPkr(total)})`}
          </button>
        </form>

        <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2">
          <h2 className="text-base font-semibold text-slate-900">Order Items</h2>
          <div className="mt-4 divide-y divide-slate-100">
            {items.map((item) => (
              <div
                key={item.variantId}
                className="flex items-start justify-between gap-2 py-3 text-sm"
              >
                <div>
                  <div className="font-medium text-slate-900">{item.title}</div>
                  <div className="text-xs text-slate-500">
                    {item.variantLabel ? `${item.variantLabel} • ` : ""}Qty{" "}
                    {item.quantity}
                  </div>
                </div>
                <span className="font-semibold text-slate-900">
                  {formatPkr(item.lineTotalPkr)}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-4 space-y-2 border-t border-slate-200 pt-4 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span>{formatPkr(subtotal)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Flat COD Shipping</span>
              <span>{shippingFee === 0 ? "Free" : formatPkr(shippingFee)}</span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900">
              <span>Grand Total (COD)</span>
              <span>{formatPkr(total)}</span>
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
