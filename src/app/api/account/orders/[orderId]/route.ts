import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/services/auth.service";
import { customerUpdateOrderStatus } from "@/services/order.service";
import { handleApiError } from "@/lib/api";

const bodySchema = z.object({
  action: z.enum(["CANCEL", "DISPUTE"]),
});

type Context = { params: Promise<{ orderId: string }> };

export async function PATCH(request: NextRequest, context: Context) {
  try {
    const user = await requireUser();
    const { orderId } = await context.params;
    const { action } = bodySchema.parse(await request.json());
    const order = await customerUpdateOrderStatus(user.id, orderId, action);
    return NextResponse.json({ order });
  } catch (err) {
    return handleApiError(err);
  }
}
