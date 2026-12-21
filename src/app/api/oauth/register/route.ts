import { NextRequest, NextResponse } from "next/server";
import { registerDcrClient } from "@/services/oauth.service";
import { AppError } from "@/lib/errors";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const registered = await registerDcrClient(body);
    return NextResponse.json(registered, { status: 201, headers: CORS_HEADERS });
  } catch (err) {
    const code = err instanceof AppError ? err.code : "invalid_client_metadata";
    const message = err instanceof Error ? err.message : "Registration failed.";
    return NextResponse.json(
      { error: code, error_description: message },
      { status: 400, headers: CORS_HEADERS }
    );
  }
}
