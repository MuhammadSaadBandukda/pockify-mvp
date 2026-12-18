import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/services/auth.service";
import {
  archiveOrDeleteProductForStore,
  getStoreProductForMerchant,
  updateProductForStore,
} from "@/services/catalog.service";
import { handleApiError } from "@/lib/api";

type Context = {
  params: Promise<{ storeId: string; productId: string }>;
};

export async function GET(_request: NextRequest, context: Context) {
  try {
    const user = await requireUser();
    const { storeId, productId } = await context.params;
    const product = await getStoreProductForMerchant(user.id, storeId, productId);
    return NextResponse.json({ product });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request: NextRequest, context: Context) {
  try {
    const user = await requireUser();
    const { storeId, productId } = await context.params;
    const body = await request.json();
    const product = await updateProductForStore(user.id, storeId, productId, body);
    return NextResponse.json({ product });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(_request: NextRequest, context: Context) {
  try {
    const user = await requireUser();
    const { storeId, productId } = await context.params;
    const result = await archiveOrDeleteProductForStore(user.id, storeId, productId);
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
