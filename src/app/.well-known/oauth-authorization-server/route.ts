import { NextRequest, NextResponse } from "next/server";
import { getAppOrigin } from "@/lib/constants";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
};

function resolveOrigin(request: NextRequest): string {
  const host = request.headers.get("host");
  const proto = request.headers.get("x-forwarded-proto") || "https";
  if (host) {
    return `${proto}://${host}`;
  }
  return getAppOrigin();
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

/**
 * RFC 8414 OAuth 2.1 Authorization Server Metadata.
 * Advertises BOTH:
 * - CIMD (`client_id_metadata_document_supported: true`) — preferred per MCP spec 2025-11-25
 * - DCR (`registration_endpoint`) — backward-compatible fallback for MCP Inspector & older hosts
 */
export async function GET(request: NextRequest) {
  const origin = resolveOrigin(request);

  return NextResponse.json(
    {
      issuer: origin,
      authorization_endpoint: `${origin}/oauth/authorize`,
      token_endpoint: `${origin}/api/oauth/token`,
      registration_endpoint: `${origin}/api/oauth/register`,
      response_types_supported: ["code"],
      grant_types_supported: ["authorization_code"],
      code_challenge_methods_supported: ["S256"],
      token_endpoint_auth_methods_supported: ["none"],
      scopes_supported: ["commerce:read", "commerce:write"],
      client_id_metadata_document_supported: true,
    },
    { headers: CORS_HEADERS }
  );
}
