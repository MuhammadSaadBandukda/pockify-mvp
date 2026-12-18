import { NextRequest, NextResponse } from "next/server";
import { resolveCheckoutSession } from "@/services/checkout.service";
import { handleApiError } from "@/lib/api";
import { ValidationError } from "@/lib/errors";

export async function GET(request: NextRequest) {
  try {
    const token = request.nextUrl.searchParams.get("token")?.trim();
    const storeSlug = request.nextUrl.searchParams.get("storeSlug")?.trim();

    if (!token) {
      throw new ValidationError("Missing checkout session token.");
    }

    const session = await resolveCheckoutSession(token, storeSlug || undefined);
    return NextResponse.json({ session });
  } catch (err) {
    return handleApiError(err);
  }
}
