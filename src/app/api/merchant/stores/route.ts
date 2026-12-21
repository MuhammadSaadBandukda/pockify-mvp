import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/services/auth.service";
import { createStoreForOwner, listOwnedStores } from "@/services/store.service";
import { attachSubdomainToVercel } from "@/services/vercel-domain.service";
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
    const domainProvisioning = await attachSubdomainToVercel(store.slug);
    return NextResponse.json({ store, domainProvisioning }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
