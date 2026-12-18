import { describe, expect, it } from "vitest";
import { PlatformRole, StoreStatus } from "@prisma/client";
import { resolveHost, validateStoreSlug } from "@/lib/subdomains";
import { getEffectivePricePkr } from "@/lib/money";
import { assertAdminRole, assertStoreOwnership } from "@/lib/auth/guards";
import { checkMcpRateLimit } from "@/mcp/rate-limit";
import { ForbiddenError } from "@/lib/errors";

describe("Wildcard subdomain routing & reserved blocklist", () => {
  const ROOT = "pockify.aclclouds.online";

  it("routes root domain and vercel preview hosts to main app", () => {
    expect(resolveHost("pockify.aclclouds.online", ROOT)).toEqual({ kind: "root" });
    expect(resolveHost("pockify-mvp.vercel.app", ROOT)).toEqual({ kind: "root" });
    expect(resolveHost("localhost:3000", ROOT)).toEqual({ kind: "root" });
  });

  it("routes valid merchant subdomains on production and localhost to store", () => {
    expect(resolveHost("urbanwear.pockify.aclclouds.online", ROOT)).toEqual({
      kind: "store",
      slug: "urbanwear",
    });
    expect(resolveHost("urbanwear.localhost:3000", ROOT)).toEqual({
      kind: "store",
      slug: "urbanwear",
    });
  });

  it("blocks reserved subdomains from resolving as merchant stores", () => {
    for (const reserved of [
      "www",
      "admin",
      "api",
      "mcp",
      "app",
      "auth",
      "checkout",
      "support",
      "blog",
      "pockify",
    ]) {
      expect(resolveHost(`${reserved}.${ROOT}`, ROOT)).toEqual({
        kind: "reserved",
        subdomain: reserved,
      });
      expect(validateStoreSlug(reserved).valid).toBe(false);
    }
  });

  it("rejects nested multi-level subdomains", () => {
    expect(resolveHost(`a.b.${ROOT}`, ROOT)).toEqual({
      kind: "reserved",
      subdomain: "a.b",
    });
  });
});

describe("Multi-tenant store ownership & role guards", () => {
  it("blocks cross-store access with 403 ForbiddenError", () => {
    expect(() =>
      assertStoreOwnership("user_a", {
        ownerUserId: "user_b",
        status: StoreStatus.ACTIVE,
      })
    ).toThrow(ForbiddenError);
  });

  it("allows suspended store owner to manage existing orders unless requireActive is set", () => {
    expect(() =>
      assertStoreOwnership("user_a", {
        ownerUserId: "user_a",
        status: StoreStatus.SUSPENDED,
      })
    ).not.toThrow();

    expect(() =>
      assertStoreOwnership(
        "user_a",
        {
          ownerUserId: "user_a",
          status: StoreStatus.SUSPENDED,
        },
        { requireActive: true }
      )
    ).toThrow(ForbiddenError);
  });

  it("enforces OPS_ADMIN and SUPER_ADMIN roles", () => {
    expect(() => assertAdminRole({ platformRole: PlatformRole.USER })).toThrow(
      ForbiddenError
    );
    expect(() => assertAdminRole({ platformRole: PlatformRole.OPS_ADMIN })).not.toThrow();
    expect(() =>
      assertAdminRole({ platformRole: PlatformRole.OPS_ADMIN }, "SUPER_ADMIN")
    ).toThrow(ForbiddenError);
    expect(() =>
      assertAdminRole({ platformRole: PlatformRole.SUPER_ADMIN }, "SUPER_ADMIN")
    ).not.toThrow();
  });
});

describe("Integer PKR pricing & MCP rate limiting", () => {
  it("returns sale price only when strictly lower than regular price", () => {
    expect(getEffectivePricePkr(2500, 1999)).toBe(1999);
    expect(getEffectivePricePkr(2500, 2500)).toBe(2500);
    expect(getEffectivePricePkr(2500, 3000)).toBe(2500);
    expect(getEffectivePricePkr(2500, null)).toBe(2500);
  });

  it("enforces 20 write requests/min rate limit on MCP", () => {
    const ip = "203.0.113.42";
    const now = 1_700_000_000_000;
    for (let i = 0; i < 20; i++) {
      expect(checkMcpRateLimit(ip, "write", now + i).allowed).toBe(true);
    }
    expect(checkMcpRateLimit(ip, "write", now + 21).allowed).toBe(false);
  });
});
