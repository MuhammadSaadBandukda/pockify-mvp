import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { StoreStatus } from "@prisma/client";
import { requireAdmin } from "@/services/auth.service";
import {
  setStoreAiVerifiedByAdmin,
  setStoreStatusByAdmin,
} from "@/services/admin.service";
import { handleApiError } from "@/lib/api";
import { ValidationError } from "@/lib/errors";

const patchStoreAdminSchema = z.object({
  aiVerified: z.boolean().optional(),
  status: z.nativeEnum(StoreStatus).optional(),
});

type Context = { params: Promise<{ storeId: string }> };

export async function PATCH(request: NextRequest, context: Context) {
  try {
    const admin = await requireAdmin();
    const { storeId } = await context.params;
    const body = patchStoreAdminSchema.parse(await request.json());

    if (body.aiVerified === undefined && body.status === undefined) {
      throw new ValidationError("Provide aiVerified or status to update.");
    }

    let store;
    if (body.aiVerified !== undefined) {
      store = await setStoreAiVerifiedByAdmin(admin, storeId, body.aiVerified);
    }
    if (body.status !== undefined) {
      store = await setStoreStatusByAdmin(admin, storeId, body.status);
    }

    return NextResponse.json({ store });
  } catch (err) {
    return handleApiError(err);
  }
}
