import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/services/auth.service";
import { listStoreOrdersForMerchant } from "@/services/order.service";
import { handleApiError } from "@/lib/api";

type Context = { params: Promise<{ storeId: string }> };

export async function GET(_request: NextRequest, context: Context) {
  try {
    const user = await requireUser();
    const { storeId } = await context.params;
    const orders = await listStoreOrdersForMerchant(user.id, storeId);
    return NextResponse.json({ orders });
  } catch (err) {
    return handleApiError(err);
  }
}
