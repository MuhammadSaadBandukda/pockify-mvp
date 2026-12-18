import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireAdmin } from "@/services/auth.service";
import { resolveProductReportByAdmin } from "@/services/moderation.service";
import { handleApiError } from "@/lib/api";

const resolveSchema = z.object({
  action: z.enum(["TAKEDOWN", "DISMISS"]),
  notes: z.string().trim().max(500).optional(),
});

type Context = { params: Promise<{ reportId: string }> };

export async function PATCH(request: NextRequest, context: Context) {
  try {
    const admin = await requireAdmin();
    const { reportId } = await context.params;
    const body = resolveSchema.parse(await request.json());
    const report = await resolveProductReportByAdmin(admin, reportId, body);
    return NextResponse.json({ report });
  } catch (err) {
    return handleApiError(err);
  }
}
