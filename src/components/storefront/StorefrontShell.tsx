"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { readLocalStoreCart } from "@/lib/storefront-cart";
import { formatPkr } from "@/lib/money";

export interface StorefrontHeaderStore {
  name: string;
  slug: string;
  city: string;
  primaryColor: string;
  logoUrl: string | null;
  aiVerified: boolean;
  flatShippingFeePkr: number;
}

interface StorefrontShellProps {
  store: StorefrontHeaderStore;
  children: React.ReactNode;
}

export function StorefrontShell({ store, children }: StorefrontShellProps) {
  const [cartCount, setCartCount] = useState(0);

  useEffect(() => {
    const sync = () => {
      const items = readLocalStoreCart(store.slug);
      setCartCount(items.reduce((sum, i) => sum + i.quantity, 0));
    };
    sync();
    window.addEventListener("pockify-cart-updated", sync);
    return () => window.removeEventListener("pockify-cart-updated", sync);
  }, [store.slug]);

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <header
        className="sticky top-0 z-20 border-b border-black/10 text-white shadow-sm"
        style={{ backgroundColor: store.primaryColor || "#111827" }}
      >
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-4">
          <Link href={`/store/${store.slug}`} className="flex items-center gap-3">
            {store.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={store.logoUrl}
                alt={store.name}
                className="h-10 w-10 rounded-lg bg-white object-cover p-0.5"
              />
            ) : (
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-white/15 text-lg font-bold">
                {store.name.slice(0, 1).toUpperCase()}
              </span>
            )}
            <div>
              <div className="flex items-center gap-2">
                <span className="text-lg font-bold leading-tight">{store.name}</span>
                {store.aiVerified && (
                  <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide">
                    AI Verified
                  </span>
                )}
              </div>
              <p className="text-xs opacity-85">
                {store.city}, Pakistan • COD • Shipping:{" "}
                {store.flatShippingFeePkr === 0
                  ? "Free"
                  : formatPkr(store.flatShippingFeePkr)}
              </p>
            </div>
          </Link>

          <nav className="flex items-center gap-4 text-sm font-medium">
            <Link href={`/store/${store.slug}`} className="opacity-90 hover:opacity-100">
              Shop
            </Link>
            <Link
              href={`/store/${store.slug}/about`}
              className="opacity-90 hover:opacity-100"
            >
              About &amp; Policy
            </Link>
            <Link
              href={`/store/${store.slug}/cart`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-900 shadow-sm hover:bg-slate-100"
            >
              Cart
              <span className="rounded-full bg-slate-900 px-1.5 py-0.5 text-[11px] text-white">
                {cartCount}
              </span>
            </Link>
          </nav>
        </div>
      </header>

      <div className="flex-1">{children}</div>

      <footer className="border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-500">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-5">
          <span>
            © {new Date().getFullYear()} {store.name} ({store.city}) • Cash on Delivery
          </span>
          <span className="font-medium text-slate-400">Powered by Pockify</span>
        </div>
      </footer>
    </div>
  );
}
