import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/services/auth.service";
import { createStoreForOwner, listOwnedStores } from "@/services/store.service";
import { handleApiError } from "@/lib/api";

export async function GET() {
  try {
    const user = await requireUser();
    const stores = await listOwnedStores(user.id);
    return NextResponse.json({ stores });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser();
    const body = await request.json();
    const store = await createStoreForOwner(user.id, body);
    return NextResponse.json({ store }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
