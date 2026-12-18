import Link from "next/link";
import { notFound } from "next/navigation";
import { getStoreBySlug } from "@/services/store.service";
import { getOrderConfirmationByNumber } from "@/services/order.service";
import { formatPkr } from "@/lib/money";
import { StorefrontShell } from "@/components/storefront/StorefrontShell";

export const dynamic = "force-dynamic";

type PageProps = {
  params: Promise<{ slug: string; orderNumber: string }>;
};

export default async function OrderConfirmationPage({ params }: PageProps) {
  const { slug, orderNumber } = await params;
  const store = await getStoreBySlug(slug);
  if (!store) notFound();

  let order;
  try {
    order = await getOrderConfirmationByNumber(slug, orderNumber);
  } catch {
    notFound();
  }

  return (
    <StorefrontShell store={store}>
      <main className="mx-auto max-w-2xl px-5 py-12">
        <div className="rounded-2xl border border-emerald-200 bg-white p-8 shadow-sm">
          <span className="inline-flex rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
            Order Confirmed (Cash on Delivery)
          </span>
          <h1 className="mt-3 text-2xl font-bold text-slate-900">
            Thank you! Order #{order.orderNumber}
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            <strong>{order.store.name}</strong> has received your Cash on Delivery order.
            Please keep <strong>{formatPkr(order.totalPkr)}</strong> ready upon delivery.
          </p>

          <div className="mt-6 divide-y divide-slate-100 border-y border-slate-200 py-2 text-sm">
            {order.items.map((item) => (
              <div key={item.id} className="flex justify-between py-2.5">
                <div>
                  <span className="font-medium text-slate-900">
                    {item.productTitleSnapshot}
                  </span>
                  {item.variantLabelSnapshot && (
                    <span className="ml-1.5 text-xs text-slate-500">
                      ({item.variantLabelSnapshot})
                    </span>
                  )}
                  <span className="ml-2 text-xs text-slate-500">× {item.quantity}</span>
                </div>
                <span className="font-semibold text-slate-900">
                  {formatPkr(item.lineTotalPkr)}
                </span>
              </div>
            ))}
          </div>

          <div className="mt-4 space-y-1.5 text-sm">
            <div className="flex justify-between text-slate-600">
              <span>Subtotal</span>
              <span>{formatPkr(order.subtotalPkr)}</span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Flat COD Shipping</span>
              <span>
                {order.shippingFeePkr === 0 ? "Free" : formatPkr(order.shippingFeePkr)}
              </span>
            </div>
            <div className="flex justify-between text-base font-bold text-slate-900">
              <span>Total Payable (COD)</span>
              <span>{formatPkr(order.totalPkr)}</span>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href={`/store/${store.slug}`}
              className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
            >
              Continue Shopping
            </Link>
            <Link
              href="/account"
              className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Track My Orders
            </Link>
          </div>
        </div>
      </main>
    </StorefrontShell>
  );
}
