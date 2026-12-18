import { NextResponse } from "next/server";
import { requireAdmin } from "@/services/auth.service";
import { listAllStoresForAdmin } from "@/services/admin.service";
import { handleApiError } from "@/lib/api";

export async function GET() {
  try {
    const admin = await requireAdmin();
    const stores = await listAllStoresForAdmin(admin);
    return NextResponse.json({ stores });
  } catch (err) {
    return handleApiError(err);
  }
}
