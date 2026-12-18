import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { OrderStatus } from "@prisma/client";
import { requireUser } from "@/services/auth.service";
import { updateStoreOrderStatusByMerchant } from "@/services/order.service";
import { handleApiError } from "@/lib/api";

const patchOrderSchema = z.object({
  status: z.nativeEnum(OrderStatus),
});

type Context = { params: Promise<{ storeId: string; orderId: string }> };

export async function PATCH(request: NextRequest, context: Context) {
  try {
    const user = await requireUser();
    const { storeId, orderId } = await context.params;
    const { status } = patchOrderSchema.parse(await request.json());
    const order = await updateStoreOrderStatusByMerchant(
      user.id,
      storeId,
      orderId,
      status
    );
    return NextResponse.json({ order });
  } catch (err) {
    return handleApiError(err);
  }
}
