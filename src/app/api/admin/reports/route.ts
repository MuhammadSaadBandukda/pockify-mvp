import { NextResponse } from "next/server";
import { requireAdmin } from "@/services/auth.service";
import { listProductReportsForAdmin } from "@/services/moderation.service";
import { handleApiError } from "@/lib/api";

export async function GET() {
  try {
    const admin = await requireAdmin();
    const reports = await listProductReportsForAdmin(admin);
    return NextResponse.json({ reports });
  } catch (err) {
    return handleApiError(err);
  }
}
