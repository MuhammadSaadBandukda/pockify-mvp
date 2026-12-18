import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/services/auth.service";
import { getOwnedStoreById, updateStoreForOwner } from "@/services/store.service";
import { handleApiError } from "@/lib/api";

type Context = { params: Promise<{ storeId: string }> };

export async function GET(_request: NextRequest, context: Context) {
  try {
    const user = await requireUser();
    const { storeId } = await context.params;
    const store = await getOwnedStoreById(user.id, storeId);
    return NextResponse.json({ store });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: NextRequest, context: Context) {
  try {
    const user = await requireUser();
    const { storeId } = await context.params;
    const body = await request.json();
    const store = await updateStoreForOwner(user.id, storeId, body);
    return NextResponse.json({ store });
  } catch (err) {
    return handleApiError(err);
  }
}
