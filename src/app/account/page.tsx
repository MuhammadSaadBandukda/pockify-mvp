import { redirect } from "next/navigation";
import { getCurrentUser } from "@/services/auth.service";
import { listCustomerOrders } from "@/services/order.service";
import {
  AccountClient,
  type AccountOrderView,
} from "@/components/account/AccountClient";

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/auth/sign-in");
  }

  const orders = await listCustomerOrders(user.id);

  const serialized: AccountOrderView[] = orders.map((o) => ({
    id: o.id,
    orderNumber: o.orderNumber,
    storeName: o.store.name,
    storeSlug: o.store.slug,
    orderSource: o.orderSource,
    status: o.status,
    subtotalPkr: o.subtotalPkr,
    shippingFeePkr: o.shippingFeePkr,
    totalPkr: o.totalPkr,
    createdAt: o.createdAt.toISOString(),
    items: o.items.map((item) => ({
      id: item.id,
      productTitleSnapshot: item.productTitleSnapshot,
      variantLabelSnapshot: item.variantLabelSnapshot,
      unitPricePkrSnapshot: item.unitPricePkrSnapshot,
      quantity: item.quantity,
      lineTotalPkr: item.lineTotalPkr,
      review: item.review,
    })),
  }));

  return (
    <AccountClient
      userEmail={user.email}
      userName={user.fullName}
      initialOrders={serialized}
    />
  );
}
