import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/services/auth.service";
import {
  createStoreCollection,
  listStoreCollections,
} from "@/services/store.service";
import { handleApiError } from "@/lib/api";

type Context = { params: Promise<{ storeId: string }> };

export async function GET(_request: NextRequest, context: Context) {
  try {
    const user = await requireUser();
    const { storeId } = await context.params;
    const collections = await listStoreCollections(user.id, storeId);
    return NextResponse.json({ collections });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest, context: Context) {
  try {
    const user = await requireUser();
    const { storeId } = await context.params;
    const body = await request.json();
    const collection = await createStoreCollection(user.id, storeId, body);
    return NextResponse.json({ collection }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
