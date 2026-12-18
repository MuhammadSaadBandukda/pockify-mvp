import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/services/auth.service";
import {
  createProductForStore,
  listStoreProductsForMerchant,
} from "@/services/catalog.service";
import { handleApiError } from "@/lib/api";

type Context = { params: Promise<{ storeId: string }> };

export async function GET(_request: NextRequest, context: Context) {
  try {
    const user = await requireUser();
    const { storeId } = await context.params;
    const products = await listStoreProductsForMerchant(user.id, storeId);
    return NextResponse.json({ products });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest, context: Context) {
  try {
    const user = await requireUser();
    const { storeId } = await context.params;
    const body = await request.json();
    const product = await createProductForStore(user.id, storeId, body);
    return NextResponse.json({ product }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
