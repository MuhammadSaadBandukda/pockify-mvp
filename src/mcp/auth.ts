import { prisma } from "@/db";
import { UnauthorizedError } from "@/lib/errors";
import { getMcpResourceUrl, verifyMcpCustomerToken } from "@/mcp/token";
import { PlatformRole } from "@prisma/client";

export interface McpAuthContext {
  /** Verified Pockify user ID when a valid OAuth 2.1 / Customer token is provided; null otherwise. */
  userId: string | null;
  rawToken: string | null;
}

function resolveRequestOrigin(request: Request): string | undefined {
  const host = request.headers.get("host");
  const proto = request.headers.get("x-forwarded-proto") || "https";
  return host ? `${proto}://${host}` : undefined;
}

/**
 * Extracts and verifies the Bearer token on `/mcp/v1` with RFC 8707 audience enforcement.
 * Supports:
 * 1. OAuth 2.1 / Pockify signed access tokens (`pkf_mcp_...`) bound to this MCP server's audience.
 * 2. Neon Auth session tokens validated against `NEON_AUTH_BASE_URL/get-session`.
 */
export async function extractMcpAuthContext(
  request: Request
): Promise<McpAuthContext> {
  const authHeader = request.headers.get("authorization");
  if (!authHeader || !authHeader.toLowerCase().startsWith("bearer ")) {
    return { userId: null, rawToken: null };
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return { userId: null, rawToken: null };
  }

  // Path 1: OAuth 2.1 / Signed Pockify MCP Access Token (with RFC 8707 aud validation)
  const expectedAudience = getMcpResourceUrl(resolveRequestOrigin(request));
  const verifiedUserId = verifyMcpCustomerToken(token, expectedAudience);
  if (verifiedUserId) {
    const exists = await prisma.user.findUnique({
      where: { id: verifiedUserId },
      select: { id: true },
    });
    if (exists) {
      return { userId: exists.id, rawToken: token };
    }
  }

  // Path 2: Neon Auth upstream session validation fallback
  const neonBase = process.env.NEON_AUTH_BASE_URL?.trim();
  if (neonBase) {
    try {
      const res = await fetch(`${neonBase.replace(/\/+$/, "")}/get-session`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = (await res.json()) as {
          user?: { id?: string; email?: string; name?: string };
        };
        if (data?.user?.id) {
          const email =
            data.user.email?.trim().toLowerCase() ||
            `${data.user.id}@users.pockify.local`;
          const user = await prisma.user.upsert({
            where: { authProviderId: data.user.id },
            update: { email },
            create: {
              authProviderId: data.user.id,
              email,
              fullName: data.user.name ?? null,
              platformRole: PlatformRole.USER,
            },
            select: { id: true },
          });
          return { userId: user.id, rawToken: token };
        }
      }
    } catch {
      // Ignore upstream errors; treat as unauthenticated
    }
  }

  return { userId: null, rawToken: token };
}

export function requireMcpCustomer(ctx: McpAuthContext): string {
  if (!ctx.userId) {
    throw new UnauthorizedError(
      "Customer authentication is required for cart, checkout, and order status tools."
    );
  }
  return ctx.userId;
}
