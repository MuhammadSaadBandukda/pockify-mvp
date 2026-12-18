"use client";

export interface LocalCartItem {
  productId: string;
  variantId: string;
  title: string;
  variantLabel: string | null;
  pricePkr: number; // Display estimate only; server always recalculates authoritatively from DB
  coverImageUrl: string | null;
  quantity: number;
  maxStock: number;
}

function storageKey(storeSlug: string): string {
  return `pockify_cart_${storeSlug.toLowerCase()}`;
}

export function readLocalStoreCart(storeSlug: string): LocalCartItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(storageKey(storeSlug));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeLocalStoreCart(storeSlug: string, items: LocalCartItem[]): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(storageKey(storeSlug), JSON.stringify(items));
  window.dispatchEvent(new Event("pockify-cart-updated"));
}

export function addToLocalStoreCart(
  storeSlug: string,
  item: LocalCartItem
): LocalCartItem[] {
  const current = readLocalStoreCart(storeSlug);
  const idx = current.findIndex((i) => i.variantId === item.variantId);
  if (idx >= 0) {
    const nextQty = Math.min(current[idx].quantity + item.quantity, item.maxStock);
    current[idx] = { ...current[idx], ...item, quantity: nextQty };
  } else {
    current.push({ ...item, quantity: Math.min(item.quantity, item.maxStock) });
  }
  writeLocalStoreCart(storeSlug, current);
  return current;
}

export function clearLocalStoreCart(storeSlug: string): void {
  writeLocalStoreCart(storeSlug, []);
}
