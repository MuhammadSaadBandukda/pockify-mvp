import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/services/auth.service";
import { deleteStoreCollection } from "@/services/store.service";
import { handleApiError } from "@/lib/api";

type Context = {
  params: Promise<{ storeId: string; collectionId: string }>;
};

export async function DELETE(_request: NextRequest, context: Context) {
  try {
    const user = await requireUser();
    const { storeId, collectionId } = await context.params;
    await deleteStoreCollection(user.id, storeId, collectionId);
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
