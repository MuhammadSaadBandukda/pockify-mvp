"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { formatPkr } from "@/lib/money";

export interface DashboardStore {
  id: string;
  name: string;
  slug: string;
  status: string;
  aiVerified: boolean;
  allowGuestCheckout: boolean;
  flatShippingFeePkr: number;
  city: string;
  logoUrl: string | null;
  bannerUrl: string | null;
  primaryColor: string;
  bio: string | null;
  contactInfo: string | null;
  returnPolicy: string | null;
  shippingPolicy: string | null;
}

export interface DashboardCollection {
  id: string;
  name: string;
  slug: string;
  _count: { products: number };
}

export interface DashboardCategory {
  id: string;
  parent_id: string | null;
  name: string;
  slug: string;
}

export interface DashboardProduct {
  id: string;
  title: string;
  slug: string;
  description: string;
  masterCategoryId: string;
  masterCategory: { id: string; name: string };
  searchTags: string[];
  basePricePkr: number;
  compareAtPricePkr: number | null;
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED";
  aiEnabled: boolean;
  lowStockThreshold: number;
  totalStock: number;
  isOutOfStock: boolean;
  isLowStock: boolean;
  images: Array<{ id: string; url: string; isCover: boolean; sortOrder: number }>;
  variants: Array<{
    id: string;
    optionName: string | null;
    optionValue: string | null;
    sku: string | null;
    pricePkr: number;
    stockQuantity: number;
    isDefault: boolean;
  }>;
  collections: Array<{ collectionId: string }>;
}

export interface DashboardOrder {
  id: string;
  orderNumber: string;
  orderSource: "STOREFRONT" | "AI_PLUGIN";
  status:
    | "PENDING"
    | "CONFIRMED"
    | "DISPATCHED"
    | "DELIVERED"
    | "CANCELLED_BY_CUSTOMER"
    | "CANCELLED_BY_MERCHANT"
    | "NOT_DELIVERED_DISPUTED";
  subtotalPkr: number;
  shippingFeePkr: number;
  totalPkr: number;
  createdAt: string;
  customer: {
    name: string;
    phone: string;
    city: string;
    address: string;
  };
  items: Array<{
    id: string;
    productTitleSnapshot: string;
    variantLabelSnapshot: string | null;
    quantity: number;
    lineTotalPkr: number;
  }>;
}

interface StoreWorkspaceClientProps {
  store: DashboardStore;
  allOwnedStores: Array<{ id: string; name: string; slug: string }>;
  initialProducts: DashboardProduct[];
  initialCollections: DashboardCollection[];
  initialOrders: DashboardOrder[];
  categories: DashboardCategory[];
  rootDomain: string;
}

interface VariantDraft {
  id?: string;
  optionValue: string;
  sku: string;
  pricePkr: string;
  stockQuantity: string;
}

export function StoreWorkspaceClient({
  store,
  allOwnedStores,
  initialProducts,
  initialCollections,
  initialOrders,
  categories,
  rootDomain,
}: StoreWorkspaceClientProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<
    "products" | "orders" | "collections" | "settings"
  >("products");
  const [products, setProducts] = useState<DashboardProduct[]>(initialProducts);
  const [collections, setCollections] =
    useState<DashboardCollection[]>(initialCollections);
  const [orders, setOrders] = useState<DashboardOrder[]>(initialOrders);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const [orderError, setOrderError] = useState<string | null>(null);

  // --- Product Form State ---
  const [showProductForm, setShowProductForm] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [masterCategoryId, setMasterCategoryId] = useState(categories[0]?.id ?? "");
  const [selectedCollectionIds, setSelectedCollectionIds] = useState<string[]>([]);
  const [tagsText, setTagsText] = useState("");
  const [basePricePkr, setBasePricePkr] = useState("2500");
  const [compareAtPricePkr, setCompareAtPricePkr] = useState("");
  const [status, setStatus] = useState<"DRAFT" | "PUBLISHED" | "ARCHIVED">("PUBLISHED");
  const [aiEnabled, setAiEnabled] = useState(true);
  const [lowStockThreshold, setLowStockThreshold] = useState("5");
  const [imageUrls, setImageUrls] = useState<string[]>([
    "https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=800&q=80",
  ]);
  const [coverIndex, setCoverIndex] = useState(0);
  const [hasVariations, setHasVariations] = useState(false);
  const [optionName, setOptionName] = useState("Size");
  const [singleSku, setSingleSku] = useState("");
  const [singleStock, setSingleStock] = useState("10");
  const [variantDrafts, setVariantDrafts] = useState<VariantDraft[]>([
    { optionValue: "M", sku: "", pricePkr: "2500", stockQuantity: "10" },
    { optionValue: "L", sku: "", pricePkr: "2500", stockQuantity: "5" },
  ]);
  const [productError, setProductError] = useState<string | null>(null);
  const [savingProduct, setSavingProduct] = useState(false);

  // --- Collection Form State ---
  const [newCollectionName, setNewCollectionName] = useState("");
  const [collectionError, setCollectionError] = useState<string | null>(null);
  const [savingCollection, setSavingCollection] = useState(false);

  // --- Branding & Settings State ---
  const [settingsName, setSettingsName] = useState(store.name);
  const [settingsCity, setSettingsCity] = useState(store.city);
  const [settingsShippingFee, setSettingsShippingFee] = useState(
    String(store.flatShippingFeePkr)
  );
  const [settingsPrimaryColor, setSettingsPrimaryColor] = useState(store.primaryColor);
  const [settingsLogoUrl, setSettingsLogoUrl] = useState(store.logoUrl ?? "");
  const [settingsBannerUrl, setSettingsBannerUrl] = useState(store.bannerUrl ?? "");
  const [settingsBio, setSettingsBio] = useState(store.bio ?? "");
  const [settingsContact, setSettingsContact] = useState(store.contactInfo ?? "");
  const [settingsReturnPolicy, setSettingsReturnPolicy] = useState(
    store.returnPolicy ?? ""
  );
  const [settingsShippingPolicy, setSettingsShippingPolicy] = useState(
    store.shippingPolicy ?? ""
  );
  const [settingsAllowGuest, setSettingsAllowGuest] = useState(store.allowGuestCheckout);
  const [settingsMessage, setSettingsMessage] = useState<string | null>(null);
  const [settingsError, setSettingsError] = useState<string | null>(null);
  const [savingSettings, setSavingSettings] = useState(false);

  function resetProductForm() {
    setEditingProductId(null);
    setTitle("");
    setDescription("");
    setMasterCategoryId(categories[0]?.id ?? "");
    setSelectedCollectionIds([]);
    setTagsText("");
    setBasePricePkr("2500");
    setCompareAtPricePkr("");
    setStatus("PUBLISHED");
    setAiEnabled(true);
    setLowStockThreshold("5");
    setImageUrls([
      "https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=800&q=80",
    ]);
    setCoverIndex(0);
    setHasVariations(false);
    setOptionName("Size");
    setSingleSku("");
    setSingleStock("10");
    setVariantDrafts([
      { optionValue: "M", sku: "", pricePkr: "2500", stockQuantity: "10" },
      { optionValue: "L", sku: "", pricePkr: "2500", stockQuantity: "5" },
    ]);
    setProductError(null);
  }

  function startEditProduct(p: DashboardProduct) {
    setEditingProductId(p.id);
    setTitle(p.title);
    setDescription(p.description);
    setMasterCategoryId(p.masterCategoryId);
    setSelectedCollectionIds(p.collections.map((c) => c.collectionId));
    setTagsText(p.searchTags.join(", "));
    setBasePricePkr(String(p.basePricePkr));
    setCompareAtPricePkr(p.compareAtPricePkr ? String(p.compareAtPricePkr) : "");
    setStatus(p.status);
    setAiEnabled(p.aiEnabled);
    setLowStockThreshold(String(p.lowStockThreshold));
    setImageUrls(p.images.length > 0 ? p.images.map((i) => i.url) : [""]);
    const cIdx = p.images.findIndex((i) => i.isCover);
    setCoverIndex(cIdx >= 0 ? cIdx : 0);

    const multi = p.variants.length > 1 || Boolean(p.variants[0]?.optionName);
    setHasVariations(multi);
    if (multi) {
      setOptionName(p.variants[0]?.optionName || "Size");
      setVariantDrafts(
        p.variants.map((v) => ({
          id: v.id,
          optionValue: v.optionValue ?? "",
          sku: v.sku ?? "",
          pricePkr: String(v.pricePkr),
          stockQuantity: String(v.stockQuantity),
        }))
      );
    } else {
      setSingleSku(p.variants[0]?.sku ?? "");
      setSingleStock(String(p.variants[0]?.stockQuantity ?? 0));
    }

    setProductError(null);
    setShowProductForm(true);
  }

  async function refreshProducts() {
    const res = await fetch(`/api/merchant/stores/${store.id}/products`);
    if (res.ok) {
      const data = await res.json();
      setProducts(data.products);
    }
  }

  async function handleSaveProduct(e: React.FormEvent) {
    e.preventDefault();
    setProductError(null);
    setSavingProduct(true);

    try {
      const baseInt = Number.parseInt(basePricePkr, 10);
      const compareInt = compareAtPricePkr.trim()
        ? Number.parseInt(compareAtPricePkr, 10)
        : null;
      const effectivePrice =
        compareInt && compareInt > 0 && compareInt < baseInt ? compareInt : baseInt;

      const cleanedImages = imageUrls
        .map((url, idx) => ({
          url: url.trim(),
          isCover: idx === coverIndex,
          sortOrder: idx,
        }))
        .filter((img) => img.url.length > 0);

      const variants = hasVariations
        ? variantDrafts.map((v, idx) => ({
            ...(v.id ? { id: v.id } : {}),
            optionName: optionName.trim() || "Option",
            optionValue: v.optionValue.trim(),
            sku: v.sku.trim() || null,
            pricePkr: Number.parseInt(v.pricePkr || String(effectivePrice), 10),
            stockQuantity: Number.parseInt(v.stockQuantity || "0", 10),
            isDefault: idx === 0,
          }))
        : [
            {
              ...(editingProductId
                ? { id: products.find((p) => p.id === editingProductId)?.variants[0]?.id }
                : {}),
              optionName: null,
              optionValue: null,
              sku: singleSku.trim() || null,
              pricePkr: effectivePrice,
              stockQuantity: Number.parseInt(singleStock || "0", 10),
              isDefault: true,
            },
          ];

      const payload = {
        title,
        description,
        masterCategoryId,
        collectionIds: selectedCollectionIds,
        searchTags: tagsText
          .split(",")
          .map((t) => t.trim())
          .filter(Boolean),
        basePricePkr: baseInt,
        compareAtPricePkr: compareInt,
        status,
        aiEnabled,
        lowStockThreshold: Number.parseInt(lowStockThreshold || "5", 10),
        images: cleanedImages,
        variants,
      };

      const url = editingProductId
        ? `/api/merchant/stores/${store.id}/products/${editingProductId}`
        : `/api/merchant/stores/${store.id}/products`;

      const res = await fetch(url, {
        method: editingProductId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setProductError(data.message || "Could not save product.");
        return;
      }

      await refreshProducts();
      setShowProductForm(false);
      resetProductForm();
      router.refresh();
    } catch {
      setProductError("Network error while saving product.");
    } finally {
      setSavingProduct(false);
    }
  }

  async function handleDeleteProduct(productId: string) {
    if (!confirm("Delete or archive this product?")) return;
    const res = await fetch(`/api/merchant/stores/${store.id}/products/${productId}`, {
      method: "DELETE",
    });
    if (res.ok) {
      await refreshProducts();
      router.refresh();
    }
  }

  async function handleCreateCollection(e: React.FormEvent) {
    e.preventDefault();
    setCollectionError(null);
    setSavingCollection(true);

    try {
      const res = await fetch(`/api/merchant/stores/${store.id}/collections`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newCollectionName }),
      });
      const data = await res.json();
      if (!res.ok) {
        setCollectionError(data.message || "Could not create collection.");
        return;
      }
      setCollections((prev) => [...prev, { ...data.collection, _count: { products: 0 } }]);
      setNewCollectionName("");
    } catch {
      setCollectionError("Network error while creating collection.");
    } finally {
      setSavingCollection(false);
    }
  }

  async function handleDeleteCollection(collectionId: string) {
    const res = await fetch(
      `/api/merchant/stores/${store.id}/collections/${collectionId}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      setCollections((prev) => prev.filter((c) => c.id !== collectionId));
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSettingsError(null);
    setSettingsMessage(null);
    setSavingSettings(true);

    try {
      const res = await fetch(`/api/merchant/stores/${store.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: settingsName,
          city: settingsCity,
          flatShippingFeePkr: Number.parseInt(settingsShippingFee || "0", 10),
          primaryColor: settingsPrimaryColor,
          logoUrl: settingsLogoUrl.trim() || null,
          bannerUrl: settingsBannerUrl.trim() || null,
          bio: settingsBio.trim() || null,
          contactInfo: settingsContact.trim() || null,
          returnPolicy: settingsReturnPolicy.trim() || null,
          shippingPolicy: settingsShippingPolicy.trim() || null,
          allowGuestCheckout: settingsAllowGuest,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSettingsError(data.message || "Could not update store settings.");
        return;
      }
      setSettingsMessage("Store branding & policies saved!");
      router.refresh();
    } catch {
      setSettingsError("Network error while saving settings.");
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleUpdateOrderStatus(
    orderId: string,
    nextStatus: DashboardOrder["status"]
  ) {
    setOrderError(null);
    setUpdatingOrderId(orderId);
    try {
      const res = await fetch(
        `/api/merchant/stores/${store.id}/orders/${orderId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: nextStatus }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setOrderError(data.message || "Could not update order status.");
        return;
      }
      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId ? { ...o, status: data.order.status } : o
        )
      );
      router.refresh();
    } catch {
      setOrderError("Network error while updating order status.");
    } finally {
      setUpdatingOrderId(null);
    }
  }

  return (
    <main className="mx-auto max-w-6xl px-6 py-8">
      {/* Top Bar with Store Switcher */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/dashboard"
            className="text-sm font-medium text-slate-500 hover:text-slate-900"
          >
            ← All Stores
          </Link>
          <span className="text-slate-300">/</span>
          <select
            value={store.id}
            onChange={(e) => router.push(`/dashboard/stores/${e.target.value}`)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-900"
          >
            {allOwnedStores.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.slug})
              </option>
            ))}
          </select>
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
            {store.aiVerified ? "AI Discovery Verified" : "Pending AI Verification"}
          </span>
        </div>

        <Link
          href={`/store/${store.slug}`}
          className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          View Storefront ({store.slug}.{rootDomain}) ↗
        </Link>
      </header>

      {/* Tabs */}
      <nav className="mt-6 flex gap-2 border-b border-slate-200">
        {(
          [
            { key: "products", label: `Products (${products.length})` },
            { key: "orders", label: `COD Orders (${orders.length})` },
            { key: "collections", label: `Collections (${collections.length})` },
            { key: "settings", label: "Branding & Policies" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`border-b-2 px-4 py-2.5 text-sm font-medium transition ${
              activeTab === tab.key
                ? "border-teal-700 text-teal-700"
                : "border-transparent text-slate-600 hover:text-slate-900"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {/* TAB 1: PRODUCTS */}
      {activeTab === "products" && (
        <section className="mt-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Product Catalog</h2>
              <p className="text-xs text-slate-500">
                Stock at 0 automatically marks items Out of Stock across Storefront &amp; MCP.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (showProductForm) {
                  setShowProductForm(false);
                  resetProductForm();
                } else {
                  resetProductForm();
                  setShowProductForm(true);
                }
              }}
              className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
            >
              {showProductForm ? "Close Form" : "+ Add Product"}
            </button>
          </div>

          {showProductForm && (
            <form
              onSubmit={handleSaveProduct}
              className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
            >
              <h3 className="text-base font-semibold text-slate-900">
                {editingProductId ? "Edit Product" : "New Product"}
              </h3>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block text-sm font-medium text-slate-700">Title</label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Embroidered 3-Piece Summer Lawn Suit"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-sm font-medium text-slate-700">
                    Description
                  </label>
                  <textarea
                    rows={3}
                    required
                    minLength={10}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Fabric details, sizing notes, and care instructions..."
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Pockify Master Category *
                  </label>
                  <select
                    required
                    value={masterCategoryId}
                    onChange={(e) => setMasterCategoryId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    {categories.map((cat) => (
                      <option key={cat.id} value={cat.id}>
                        {cat.parent_id ? `↳ ${cat.name}` : cat.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Search Keywords / Roman-Urdu Tags (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={tagsText}
                    onChange={(e) => setTagsText(e.target.value)}
                    placeholder="lawn, summer, garmi, kapray, kurta"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                {collections.length > 0 && (
                  <div className="sm:col-span-2">
                    <label className="block text-sm font-medium text-slate-700">
                      Store Collections (Optional)
                    </label>
                    <div className="mt-1.5 flex flex-wrap gap-2">
                      {collections.map((col) => {
                        const checked = selectedCollectionIds.includes(col.id);
                        async function handleUpdateOrderStatus(
    orderId: string,
    nextStatus: DashboardOrder["status"]
  ) {
    setOrderError(null);
    setUpdatingOrderId(orderId);
    try {
      const res = await fetch(
        `/api/merchant/stores/${store.id}/orders/${orderId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: nextStatus }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setOrderError(data.message || "Could not update order status.");
        return;
      }
      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId ? { ...o, status: data.order.status } : o
        )
      );
      router.refresh();
    } catch {
      setOrderError("Network error while updating order status.");
    } finally {
      setUpdatingOrderId(null);
    }
  }

  return (
                          <label
                            key={col.id}
                            className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-medium ${
                              checked
                                ? "border-teal-600 bg-teal-50 text-teal-800"
                                : "border-slate-300 bg-white text-slate-600"
                            }`}
                          >
                            <input
                              type="checkbox"
                              className="sr-only"
                              checked={checked}
                              onChange={() =>
                                setSelectedCollectionIds((prev) =>
                                  checked
                                    ? prev.filter((id) => id !== col.id)
                                    : [...prev, col.id]
                                )
                              }
                            />
                            {col.name}
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Regular Price (PKR integer) *
                  </label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={basePricePkr}
                    onChange={(e) => setBasePricePkr(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700">
                    Compare-at Sale Price (PKR, optional, must be &lt; Regular)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={compareAtPricePkr}
                    onChange={(e) => setCompareAtPricePkr(e.target.value)}
                    placeholder="Leave empty if not on sale"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-slate-700">Status</label>
                  <select
                    value={status}
                    onChange={(e) =>
                      setStatus(e.target.value as "DRAFT" | "PUBLISHED" | "ARCHIVED")
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="DRAFT">Draft (Hidden)</option>
                    <option value="PUBLISHED">Published</option>
                    <option value="ARCHIVED">Archived</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium text-slate-700">
                      Channel Visibility
                    </label>
                    <select
                      value={aiEnabled ? "ai" : "storefront"}
                      onChange={(e) => setAiEnabled(e.target.value === "ai")}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="ai">Storefront + AI Plugin</option>
                      <option value="storefront">Storefront Only</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700">
                      Low-Stock Alert ≤
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={lowStockThreshold}
                      onChange={(e) => setLowStockThreshold(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              </div>

              {/* Product Images (1-8) */}
              <div className="border-t border-slate-100 pt-4">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-semibold text-slate-900">
                    Product Images (1–8 URLs + Cover)
                  </label>
                  {imageUrls.length < 8 && (
                    <button
                      type="button"
                      onClick={() => setImageUrls((prev) => [...prev, ""])}
                      className="text-xs font-semibold text-teal-700 hover:underline"
                    >
                      + Add Image URL
                    </button>
                  )}
                </div>
                <div className="mt-2 space-y-2">
                  {imageUrls.map((url, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <input
                        type="radio"
                        name="coverImage"
                        checked={coverIndex === idx}
                        onChange={() => setCoverIndex(idx)}
                        title="Set as cover photo"
                      />
                      <input
                        type="url"
                        value={url}
                        onChange={(e) => {
                          const next = [...imageUrls];
                          next[idx] = e.target.value;
                          setImageUrls(next);
                        }}
                        placeholder="https://..."
                        className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                      />
                      {imageUrls.length > 1 && (
                        <button
                          type="button"
                          onClick={() => {
                            setImageUrls((prev) => prev.filter((_, i) => i !== idx));
                            if (coverIndex === idx) setCoverIndex(0);
                          }}
                          className="text-xs text-red-600 hover:underline"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Single-Level Variations */}
              <div className="border-t border-slate-100 pt-4">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-semibold text-slate-900">
                    Inventory &amp; Variations (Single-Level)
                  </label>
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={hasVariations}
                      onChange={(e) => setHasVariations(e.target.checked)}
                    />
                    Enable variations (e.g., Size OR Color)
                  </label>
                </div>

                {!hasVariations ? (
                  <div className="mt-3 grid gap-4 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-600">
                        SKU (Optional)
                      </label>
                      <input
                        type="text"
                        value={singleSku}
                        onChange={(e) => setSingleSku(e.target.value)}
                        placeholder="SKU-001"
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600">
                        Stock Quantity *
                      </label>
                      <input
                        type="number"
                        min={0}
                        required
                        value={singleStock}
                        onChange={(e) => setSingleStock(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 space-y-3">
                    <div className="flex items-center gap-3">
                      <label className="text-xs font-medium text-slate-600">
                        Variation Axis:
                      </label>
                      <input
                        type="text"
                        required
                        value={optionName}
                        onChange={(e) => setOptionName(e.target.value)}
                        placeholder="Size or Color"
                        className="w-40 rounded-lg border border-slate-300 px-3 py-1 text-sm"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setVariantDrafts((prev) => [
                            ...prev,
                            {
                              optionValue: "",
                              sku: "",
                              pricePkr: compareAtPricePkr || basePricePkr,
                              stockQuantity: "5",
                            },
                          ])
                        }
                        className="text-xs font-semibold text-teal-700 hover:underline"
                      >
                        + Add Option
                      </button>
                    </div>

                    <div className="space-y-2">
                      {variantDrafts.map((v, idx) => (
                        <div
                          key={idx}
                          className="grid grid-cols-12 items-center gap-2 rounded-lg bg-slate-50 p-2"
                        >
                          <input
                            type="text"
                            required
                            placeholder="Value (e.g. M)"
                            value={v.optionValue}
                            onChange={(e) => {
                              const next = [...variantDrafts];
                              next[idx] = { ...next[idx], optionValue: e.target.value };
                              setVariantDrafts(next);
                            }}
                            className="col-span-3 rounded border border-slate-300 bg-white px-2 py-1 text-sm"
                          />
                          <input
                            type="text"
                            placeholder="SKU"
                            value={v.sku}
                            onChange={(e) => {
                              const next = [...variantDrafts];
                              next[idx] = { ...next[idx], sku: e.target.value };
                              setVariantDrafts(next);
                            }}
                            className="col-span-3 rounded border border-slate-300 bg-white px-2 py-1 text-sm"
                          />
                          <input
                            type="number"
                            min={1}
                            required
                            placeholder="PKR"
                            value={v.pricePkr}
                            onChange={(e) => {
                              const next = [...variantDrafts];
                              next[idx] = { ...next[idx], pricePkr: e.target.value };
                              setVariantDrafts(next);
                            }}
                            className="col-span-3 rounded border border-slate-300 bg-white px-2 py-1 text-sm"
                          />
                          <input
                            type="number"
                            min={0}
                            required
                            placeholder="Stock"
                            value={v.stockQuantity}
                            onChange={(e) => {
                              const next = [...variantDrafts];
                              next[idx] = { ...next[idx], stockQuantity: e.target.value };
                              setVariantDrafts(next);
                            }}
                            className="col-span-2 rounded border border-slate-300 bg-white px-2 py-1 text-sm"
                          />
                          <div className="col-span-1 text-right">
                            {variantDrafts.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setVariantDrafts((prev) =>
                                    prev.filter((_, i) => i !== idx)
                                  )
                                }
                                className="text-xs text-red-600 hover:underline"
                              >
                                ×
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {productError && (
                <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700 ring-1 ring-red-200">
                  {productError}
                </div>
              )}

              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setShowProductForm(false);
                    resetProductForm();
                  }}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProduct}
                  className="rounded-lg bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
                >
                  {savingProduct
                    ? "Saving..."
                    : editingProductId
                      ? "Save Changes"
                      : "Create Product"}
                </button>
              </div>
            </form>
          )}

          {/* Product Table */}
          {products.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-600">
              No products yet. Click <strong>+ Add Product</strong> to add your first item.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3">Price (PKR)</th>
                    <th className="px-4 py-3">Stock</th>
                    <th className="px-4 py-3">Status &amp; Channel</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {products.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          {p.images[0]?.url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={p.images[0].url}
                              alt={p.title}
                              className="h-11 w-11 rounded-lg object-cover ring-1 ring-slate-200"
                            />
                          ) : (
                            <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-slate-100 text-xs text-slate-400">
                              No img
                            </div>
                          )}
                          <div>
                            <div className="font-semibold text-slate-900">{p.title}</div>
                            <div className="text-xs text-slate-500">
                              {p.masterCategory.name} • {p.variants.length}{" "}
                              {p.variants.length === 1 ? "SKU" : "variants"}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {p.compareAtPricePkr ? (
                          <div>
                            <span className="font-semibold text-teal-700">
                              {formatPkr(p.compareAtPricePkr)}
                            </span>
                            <span className="ml-1.5 text-xs text-slate-400 line-through">
                              {formatPkr(p.basePricePkr)}
                            </span>
                          </div>
                        ) : (
                          <span className="font-semibold text-slate-900">
                            {formatPkr(p.basePricePkr)}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {p.isOutOfStock ? (
                          <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700">
                            Out of Stock (0)
                          </span>
                        ) : p.isLowStock ? (
                          <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                            Low Stock ({p.totalStock})
                          </span>
                        ) : (
                          <span className="text-slate-700">{p.totalStock} in stock</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1.5">
                          <span
                            className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                              p.status === "PUBLISHED"
                                ? "bg-emerald-50 text-emerald-700"
                                : p.status === "DRAFT"
                                  ? "bg-slate-100 text-slate-700"
                                  : "bg-red-50 text-red-700"
                            }`}
                          >
                            {p.status}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                              p.aiEnabled
                                ? "bg-teal-50 text-teal-700"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {p.aiEnabled ? "Storefront + AI" : "Storefront Only"}
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => startEditProduct(p)}
                          className="mr-3 text-xs font-semibold text-teal-700 hover:underline"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteProduct(p.id)}
                          className="text-xs font-semibold text-red-600 hover:underline"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* TAB 2: COD ORDERS */}
      {activeTab === "orders" && (
        <section className="mt-6 space-y-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Cash on Delivery Orders
            </h2>
            <p className="text-xs text-slate-500">
              Advance orders from Pending → Confirmed → Dispatched → Delivered. Orders
              originating from Claude/ChatGPT carry the AI Plugin badge.
            </p>
          </div>

          {orderError && (
            <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
              {orderError}
            </div>
          )}

          {orders.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
              No COD orders received yet for this store.
            </div>
          ) : (
            <div className="space-y-4">
              {orders.map((order) => (
                <div
                  key={order.id}
                  className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                    <div>
                      <span className="font-mono text-sm font-bold text-slate-900">
                        #{order.orderNumber}
                      </span>
                      <span className="ml-2 text-xs text-slate-500">
                        {new Date(order.createdAt).toLocaleString("en-PK")}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          order.orderSource === "AI_PLUGIN"
                            ? "bg-purple-50 text-purple-700 ring-1 ring-purple-200"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {order.orderSource === "AI_PLUGIN" ? "AI Plugin" : "Storefront"}
                      </span>
                      <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-800">
                        {order.status.replaceAll("_", " ")}
                      </span>
                      <span className="text-sm font-bold text-slate-900">
                        {formatPkr(order.totalPkr)}
                      </span>
                    </div>
                  </div>

                  <div className="mt-3 grid gap-4 text-xs text-slate-600 sm:grid-cols-2">
                    <div>
                      <p className="font-semibold text-slate-800">Customer Delivery</p>
                      <p className="mt-1">
                        {order.customer.name} • {order.customer.phone}
                      </p>
                      <p>
                        {order.customer.address}, {order.customer.city}
                      </p>
                    </div>
                    <div>
                      <p className="font-semibold text-slate-800">Items</p>
                      <ul className="mt-1 space-y-0.5">
                        {order.items.map((item) => (
                          <li key={item.id}>
                            {item.productTitleSnapshot}
                            {item.variantLabelSnapshot
                              ? ` (${item.variantLabelSnapshot})`
                              : ""}{" "}
                            × {item.quantity} — {formatPkr(item.lineTotalPkr)}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3">
                    {order.status === "PENDING" && (
                      <>
                        <button
                          type="button"
                          disabled={updatingOrderId === order.id}
                          onClick={() =>
                            handleUpdateOrderStatus(order.id, "CONFIRMED")
                          }
                          className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                        >
                          Confirm Order
                        </button>
                        <button
                          type="button"
                          disabled={updatingOrderId === order.id}
                          onClick={() =>
                            handleUpdateOrderStatus(order.id, "CANCELLED_BY_MERCHANT")
                          }
                          className="rounded-lg border border-red-300 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                        >
                          Cancel Order
                        </button>
                      </>
                    )}
                    {order.status === "CONFIRMED" && (
                      <>
                        <button
                          type="button"
                          disabled={updatingOrderId === order.id}
                          onClick={() =>
                            handleUpdateOrderStatus(order.id, "DISPATCHED")
                          }
                          className="rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
                        >
                          Mark Dispatched
                        </button>
                        <button
                          type="button"
                          disabled={updatingOrderId === order.id}
                          onClick={() =>
                            handleUpdateOrderStatus(order.id, "CANCELLED_BY_MERCHANT")
                          }
                          className="rounded-lg border border-red-300 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                        >
                          Cancel Order
                        </button>
                      </>
                    )}
                    {order.status === "DISPATCHED" && (
                      <button
                        type="button"
                        disabled={updatingOrderId === order.id}
                        onClick={() =>
                          handleUpdateOrderStatus(order.id, "DELIVERED")
                        }
                        className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                      >
                        Mark Delivered
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: STORE COLLECTIONS */}
      {activeTab === "collections" && (
        <section className="mt-6 max-w-2xl space-y-6">
          <form
            onSubmit={handleCreateCollection}
            className="flex gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
          >
            <input
              type="text"
              required
              value={newCollectionName}
              onChange={(e) => setNewCollectionName(e.target.value)}
              placeholder="e.g., Summer Lawn 2026, Best Sellers"
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={savingCollection}
              className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
            >
              {savingCollection ? "Adding..." : "+ Add Collection"}
            </button>
          </form>

          {collectionError && (
            <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700">
              {collectionError}
            </div>
          )}

          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-sm">
            {collections.length === 0 ? (
              <p className="p-6 text-center text-sm text-slate-500">
                No custom collections yet. Create one above to organize your storefront.
              </p>
            ) : (
              collections.map((col) => (
                <div
                  key={col.id}
                  className="flex items-center justify-between px-5 py-3.5"
                >
                  <div>
                    <div className="font-medium text-slate-900">{col.name}</div>
                    <div className="text-xs text-slate-500">
                      /{col.slug} • {col._count.products} products
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteCollection(col.id)}
                    className="text-xs font-semibold text-red-600 hover:underline"
                  >
                    Delete
                  </button>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* TAB 3: BRANDING & SETTINGS */}
      {activeTab === "settings" && (
        <section className="mt-6 max-w-3xl">
          <form
            onSubmit={handleSaveSettings}
            className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:grid-cols-2"
          >
            <div>
              <label className="block text-sm font-medium text-slate-700">Store Name</label>
              <input
                type="text"
                required
                value={settingsName}
                onChange={(e) => setSettingsName(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">City</label>
              <input
                type="text"
                required
                value={settingsCity}
                onChange={(e) => setSettingsCity(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Flat COD Shipping Fee (PKR)
              </label>
              <input
                type="number"
                min={0}
                max={50000}
                required
                value={settingsShippingFee}
                onChange={(e) => setSettingsShippingFee(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Primary Brand Color
              </label>
              <div className="mt-1 flex items-center gap-2">
                <input
                  type="color"
                  value={settingsPrimaryColor}
                  onChange={(e) => setSettingsPrimaryColor(e.target.value)}
                  className="h-9 w-12 cursor-pointer rounded border border-slate-300"
                />
                <span className="font-mono text-xs text-slate-600">
                  {settingsPrimaryColor}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Logo URL (Optional)
              </label>
              <input
                type="url"
                value={settingsLogoUrl}
                onChange={(e) => setSettingsLogoUrl(e.target.value)}
                placeholder="https://..."
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Hero Banner URL (Optional)
              </label>
              <input
                type="url"
                value={settingsBannerUrl}
                onChange={(e) => setSettingsBannerUrl(e.target.value)}
                placeholder="https://..."
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700">Short Bio</label>
              <textarea
                rows={2}
                value={settingsBio}
                onChange={(e) => setSettingsBio(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700">
                Contact Info (Phone / Address)
              </label>
              <input
                type="text"
                value={settingsContact}
                onChange={(e) => setSettingsContact(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700">
                Return Policy
              </label>
              <textarea
                rows={2}
                value={settingsReturnPolicy}
                onChange={(e) => setSettingsReturnPolicy(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-sm font-medium text-slate-700">
                Shipping Policy
              </label>
              <textarea
                rows={2}
                value={settingsShippingPolicy}
                onChange={(e) => setSettingsShippingPolicy(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="flex items-center gap-2 text-sm font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={settingsAllowGuest}
                  onChange={(e) => setSettingsAllowGuest(e.target.checked)}
                />
                Allow Guest COD Checkout on storefront
              </label>
            </div>

            {settingsError && (
              <div className="rounded-lg bg-red-50 p-3 text-sm text-red-700 sm:col-span-2">
                {settingsError}
              </div>
            )}

            {settingsMessage && (
              <div className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700 sm:col-span-2">
                {settingsMessage}
              </div>
            )}

            <div className="flex justify-end sm:col-span-2">
              <button
                type="submit"
                disabled={savingSettings}
                className="rounded-lg bg-teal-700 px-5 py-2 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
              >
                {savingSettings ? "Saving..." : "Save Branding & Policies"}
              </button>
            </div>
          </form>
        </section>
      )}
    </main>
  );
}
