import { NextResponse } from "next/server";
import { AppError } from "@/lib/errors";
import { ZodError } from "zod";

/**
 * Converts typed domain errors and Zod errors into consistent JSON API responses.
 */
export function handleApiError(err: unknown): NextResponse {
  if (err instanceof AppError) {
    return NextResponse.json(
      { error: err.code, message: err.message },
      { status: err.statusCode }
    );
  }

  if (err instanceof ZodError) {
    return NextResponse.json(
      {
        error: "VALIDATION_ERROR",
        message: err.issues[0]?.message ?? "Invalid request payload.",
        issues: err.issues,
      },
      { status: 400 }
    );
  }

  console.error("[API Error]", err);
  return NextResponse.json(
    { error: "INTERNAL_SERVER_ERROR", message: "An unexpected server error occurred." },
    { status: 500 }
  );
}
