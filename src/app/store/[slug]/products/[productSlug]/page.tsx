import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getStorefrontProductDetail } from "@/services/storefront.service";
import { formatPkr, getEffectivePricePkr } from "@/lib/money";
import { StorefrontShell } from "@/components/storefront/StorefrontShell";
import { ProductDetailClient } from "@/components/storefront/ProductDetailClient";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ slug: string; productSlug: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug, productSlug } = await params;
  const data = await getStorefrontProductDetail(slug, productSlug);
  if (!data) {
    return { title: "Product Not Found — Pockify" };
  }

  const price = getEffectivePricePkr(
    data.product.basePricePkr,
    data.product.compareAtPricePkr
  );
  const title = `${data.product.title} — ${formatPkr(price)} | ${data.store.name}`;
  const description = `${data.product.description.slice(0, 140)} • Cash on Delivery in Pakistan.`;
  const coverImage = data.product.images[0]?.url;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      ...(coverImage ? { images: [{ url: coverImage }] } : {}),
    },
  };
}

export default async function StorefrontProductPage({ params }: PageProps) {
  const { slug, productSlug } = await params;
  const data = await getStorefrontProductDetail(slug, productSlug);
  if (!data) {
    notFound();
  }

  const { store, product } = data;

  return (
    <StorefrontShell store={store}>
      <ProductDetailClient
        storeSlug={store.slug}
        storeName={store.name}
        flatShippingFeePkr={store.flatShippingFeePkr}
        returnPolicy={store.returnPolicy}
        product={{
          id: product.id,
          title: product.title,
          description: product.description,
          basePricePkr: product.basePricePkr,
          compareAtPricePkr: product.compareAtPricePkr,
          ratingAvg: product.ratingAvg,
          reviewCount: product.reviewCount,
          categoryName: product.masterCategory.name,
          images: product.images.map((i) => ({
            id: i.id,
            url: i.url,
            isCover: i.isCover,
          })),
          variants: product.variants.map((v) => ({
            id: v.id,
            optionName: v.optionName,
            optionValue: v.optionValue,
            sku: v.sku,
            pricePkr: v.pricePkr,
            stockQuantity: v.stockQuantity,
            isDefault: v.isDefault,
          })),
          reviews: product.reviews.map((r) => ({
            id: r.id,
            rating: r.rating,
            comment: r.comment,
            orderOutcomeTag: r.orderOutcomeTag,
            reviewerName: r.user.fullName || "Verified Buyer",
            createdAt: r.createdAt.toISOString(),
          })),
        }}
      />
    </StorefrontShell>
  );
}
