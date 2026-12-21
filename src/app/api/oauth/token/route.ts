import { NextRequest, NextResponse } from "next/server";
import { exchangeOAuthAuthorizationCode } from "@/services/oauth.service";
import { AppError } from "@/lib/errors";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

function resolveOrigin(request: NextRequest): string | undefined {
  const host = request.headers.get("host");
  const proto = request.headers.get("x-forwarded-proto") || "https";
  return host ? `${proto}://${host}` : undefined;
}

export async function POST(request: NextRequest) {
  try {
    const contentType = request.headers.get("content-type") || "";
    let params: Record<string, string> = {};

    if (contentType.includes("application/json")) {
      const json = (await request.json()) as Record<string, unknown>;
      for (const [k, v] of Object.entries(json)) {
        if (typeof v === "string") params[k] = v;
      }
    } else {
      const form = await request.formData();
      for (const [k, v] of form.entries()) {
        if (typeof v === "string") params[k] = v;
      }
    }

    if (params.grant_type !== "authorization_code") {
      return NextResponse.json(
        {
          error: "unsupported_grant_type",
          error_description: "Only authorization_code grant is supported.",
        },
        { status: 400, headers: CORS_HEADERS }
      );
    }

    const tokenResponse = await exchangeOAuthAuthorizationCode({
      code: params.code || "",
      clientId: params.client_id || "",
      redirectUri: params.redirect_uri || "",
      codeVerifier: params.code_verifier || "",
      resource: params.resource || null,
      originOverride: resolveOrigin(request),
    });

    return NextResponse.json(tokenResponse, {
      status: 200,
      headers: {
        ...CORS_HEADERS,
        "Cache-Control": "no-store",
        Pragma: "no-cache",
      },
    });
  } catch (err) {
    const code = err instanceof AppError ? err.code : "invalid_grant";
    const message = err instanceof Error ? err.message : "Token exchange failed.";
    return NextResponse.json(
      { error: code, error_description: message },
      { status: 400, headers: CORS_HEADERS }
    );
  }
}
