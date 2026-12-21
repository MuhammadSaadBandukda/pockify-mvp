import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { NextRequest, NextResponse } from "next/server";
import { extractMcpAuthContext } from "@/mcp/auth";
import { checkMcpRateLimit, getClientIp } from "@/mcp/rate-limit";
import { createPockifyMcpServer } from "@/mcp/server";
import { getAppOrigin } from "@/lib/constants";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, Accept, mcp-session-id, mcp-protocol-version",
  "Access-Control-Expose-Headers": "mcp-session-id, WWW-Authenticate",
};

function withCors(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(CORS_HEADERS)) {
    headers.set(key, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function resolveOrigin(request: NextRequest): string {
  const host = request.headers.get("host");
  const proto = request.headers.get("x-forwarded-proto") || "https";
  return host ? `${proto}://${host}` : getAppOrigin();
}

function requireAuthAtConnect(): boolean {
  // Default true so Claude / ChatGPT / MCP Inspector automatically discover OAuth 2.1
  // and open the native "Sign in to Pockify" login screen. Set to "false" for public-only mode.
  return process.env.MCP_REQUIRE_AUTH_AT_CONNECT !== "false";
}

async function handleMcpRequest(request: NextRequest): Promise<Response> {
  const clientIp = getClientIp(request);
  const rate = checkMcpRateLimit(clientIp, "read");

  if (!rate.allowed) {
    return NextResponse.json(
      {
        error: "RATE_LIMIT_EXCEEDED",
        message: "Too many requests to Pockify MCP server. Please retry shortly.",
      },
      {
        status: 429,
        headers: {
          ...CORS_HEADERS,
          "Retry-After": String(
            Math.max(1, Math.ceil((rate.resetAtMs - Date.now()) / 1000))
          ),
        },
      }
    );
  }

  const authCtx = await extractMcpAuthContext(request);

  if (requireAuthAtConnect() && !authCtx.userId) {
    const origin = resolveOrigin(request);
    const resourceMetadataUrl = `${origin}/.well-known/oauth-protected-resource`;

    return NextResponse.json(
      {
        error: "unauthorized",
        error_description:
          "Sign in with your Pockify account via OAuth 2.1 to connect to this MCP server.",
      },
      {
        status: 401,
        headers: {
          ...CORS_HEADERS,
          "WWW-Authenticate": `Bearer resource_metadata="${resourceMetadataUrl}"`,
        },
      }
    );
  }

  const server = createPockifyMcpServer(authCtx);

  // Stateless mode (sessionIdGenerator: undefined) is required for Vercel serverless
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });

  await server.connect(transport);
  const response = await transport.handleRequest(request);
  return withCors(response);
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function POST(request: NextRequest) {
  return handleMcpRequest(request);
}

export async function GET(request: NextRequest) {
  return handleMcpRequest(request);
}

export async function DELETE(request: NextRequest) {
  return handleMcpRequest(request);
}
