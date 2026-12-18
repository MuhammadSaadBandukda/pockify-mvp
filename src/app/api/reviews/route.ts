import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/services/auth.service";
import { createVerifiedBuyerReview } from "@/services/review.service";
import { handleApiError } from "@/lib/api";

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser();
    const body = await request.json();
    const review = await createVerifiedBuyerReview(user.id, body);
    return NextResponse.json({ review }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
