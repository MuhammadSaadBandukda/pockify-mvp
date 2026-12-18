import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/services/auth.service";
import { deleteMasterCategoryByAdmin } from "@/services/admin.service";
import { handleApiError } from "@/lib/api";

type Context = { params: Promise<{ categoryId: string }> };

export async function DELETE(_request: NextRequest, context: Context) {
  try {
    const admin = await requireAdmin();
    const { categoryId } = await context.params;
    await deleteMasterCategoryByAdmin(admin, categoryId);
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return handleApiError(err);
  }
}
