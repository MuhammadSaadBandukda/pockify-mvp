import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/services/auth.service";
import { createProductReport } from "@/services/moderation.service";
import { handleApiError } from "@/lib/api";

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser();
    const body = await request.json();
    const report = await createProductReport(user.id, body);
    return NextResponse.json({ report }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
