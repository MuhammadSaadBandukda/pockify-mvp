import { prisma } from "@/db";
import { UnauthorizedError } from "@/lib/errors";
import { verifyMcpCustomerToken } from "@/mcp/token";
import { PlatformRole } from "@prisma/client";

export interface McpAuthContext {
  /** Verified Pockify user ID when a valid Customer token is provided; null for public Progressive Auth calls. */
  userId: string | null;
  rawToken: string | null;
}

/**
 * Progressive Auth extractor for `/mcp/v1`:
 * - Public tools (#1–#6) work when `userId` is null.
 * - Personal tools (#7–#9) call `requireMcpCustomer(ctx)` which enforces a verified token.
 *
 * Accepts either:
 * 1. Signed Pockify Customer MCP Bearer token (`pkf_mcp_...`, generated in `/account`), OR
 * 2. Neon Auth session token validated against `NEON_AUTH_BASE_URL/get-session`.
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

  // Path 1: Signed Pockify MCP Customer Token
  const verifiedUserId = verifyMcpCustomerToken(token);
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
      "Customer authentication is required for cart, checkout, and order status tools. Sign in to Pockify (/account) and attach your Bearer token."
    );
  }
  return ctx.userId;
}
