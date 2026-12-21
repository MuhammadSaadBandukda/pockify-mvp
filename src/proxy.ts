import { NextRequest, NextResponse } from "next/server";
import { resolveHost } from "@/lib/subdomains";

/**
 * Wildcard / Multi-Subdomain Router (Next.js 16 proxy.ts).
 *
 * Routes `<store-slug>.pockify.aclclouds.online/*` (and `<store-slug>.localhost:3000/*`)
 * internally to `/store/<store-slug>/*` while keeping the root domain, reserved
 * subdomains, `/api/*`, and `/mcp/v1` strictly isolated on the main Pockify app.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Never rewrite internal Next assets, API routes, OAuth endpoints, or Remote MCP
  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/api") ||
    pathname.startsWith("/mcp") ||
    pathname.startsWith("/.well-known") ||
    pathname.startsWith("/oauth") ||
    pathname === "/favicon.ico"
  ) {
    return NextResponse.next();
  }

  const host = request.headers.get("host");
  const resolution = resolveHost(host);

  if (resolution.kind === "store") {
    const rewriteUrl = request.nextUrl.clone();
    const targetPrefix = `/store/${resolution.slug}`;

    // Avoid double-prefixing if someone explicitly navigates to /store/<slug>
    if (!pathname.startsWith(targetPrefix)) {
      rewriteUrl.pathname =
        pathname === "/" ? targetPrefix : `${targetPrefix}${pathname}`;
    }

    const response = NextResponse.rewrite(rewriteUrl);
    response.headers.set("x-pockify-store-slug", resolution.slug);
    return response;
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
