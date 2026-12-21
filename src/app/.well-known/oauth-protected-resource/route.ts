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
 * RFC 9728 OAuth 2.0 Protected Resource Metadata for Pockify's Remote MCP Server.
 */
export async function GET(request: NextRequest) {
  const origin = resolveOrigin(request);

  return NextResponse.json(
    {
      resource: `${origin}/mcp/v1`,
      authorization_servers: [origin],
      scopes_supported: ["commerce:read", "commerce:write"],
      bearer_methods_supported: ["header"],
      resource_name: "Pockify Commerce MCP Server",
    },
    { headers: CORS_HEADERS }
  );
}
