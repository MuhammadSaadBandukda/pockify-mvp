import { NextResponse } from "next/server";
import { requireUser } from "@/services/auth.service";
import { listCustomerOrders } from "@/services/order.service";
import { handleApiError } from "@/lib/api";

export async function GET() {
  try {
    const user = await requireUser();
    const orders = await listCustomerOrders(user.id);
    return NextResponse.json({ orders });
  } catch (err) {
    return handleApiError(err);
  }
}
