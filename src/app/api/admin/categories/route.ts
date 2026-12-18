import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/services/auth.service";
import { listMasterCategories } from "@/services/catalog.service";
import { createMasterCategoryByAdmin } from "@/services/admin.service";
import { handleApiError } from "@/lib/api";

export async function GET() {
  try {
    await requireAdmin();
    const categories = await listMasterCategories();
    return NextResponse.json({ categories });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request: NextRequest) {
  try {
    const admin = await requireAdmin();
    const body = await request.json();
    const category = await createMasterCategoryByAdmin(admin, body);
    return NextResponse.json({ category }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
