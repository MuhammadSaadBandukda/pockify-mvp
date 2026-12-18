import { RESERVED_SUBDOMAINS, STORE_SLUG_REGEX, getRootDomain } from "./constants";

export type HostResolution =
  | { kind: "root" }
  | { kind: "reserved"; subdomain: string }
  | { kind: "store"; slug: string };

/**
 * Resolves an incoming HTTP Host header into either:
 * - "root"     -> main Pockify app (Dashboard, Admin, Landing, /mcp/v1)
 * - "reserved" -> blocked/system subdomain (www, admin, api, mcp, etc.)
 * - "store"    -> merchant storefront (<store-slug>.<root-domain>)
 *
 * Supports both production (`urbanwear.pockify.aclclouds.online`) and local
 * development (`urbanwear.localhost:3000`).
 */
export function resolveHost(
  rawHost: string | null | undefined,
  rootDomain = getRootDomain()
): HostResolution {
  if (!rawHost) return { kind: "root" };

  // Strip port (e.g., ":3000") and normalize lowercase
  const hostname = rawHost.trim().toLowerCase().split(":")[0];
  const normalizedRoot = rootDomain.trim().toLowerCase().split(":")[0];

  // 1. Bare localhost, 127.0.0.1, root domain, or preview *.vercel.app hosts stay on main app
  if (
    hostname === normalizedRoot ||
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname.endsWith(".vercel.app")
  ) {
    return { kind: "root" };
  }

  // 2. Local dev wildcard subdomains: <slug>.localhost
  if (hostname.endsWith(".localhost")) {
    const candidate = hostname.slice(0, -".localhost".length);
    return classifySubdomain(candidate);
  }

  // 3. Production wildcard / CNAME subdomains: <slug>.<root-domain>
  const suffix = `.${normalizedRoot}`;
  if (hostname.endsWith(suffix)) {
    const candidate = hostname.slice(0, -suffix.length);
    return classifySubdomain(candidate);
  }

  return { kind: "root" };
}

function classifySubdomain(candidate: string): HostResolution {
  // Reject nested multi-level subdomains (e.g., a.b.pockify.aclclouds.online)
  if (!candidate || candidate.includes(".")) {
    return { kind: "reserved", subdomain: candidate };
  }

  if (RESERVED_SUBDOMAINS.has(candidate)) {
    return { kind: "reserved", subdomain: candidate };
  }

  if (!STORE_SLUG_REGEX.test(candidate)) {
    return { kind: "reserved", subdomain: candidate };
  }

  return { kind: "store", slug: candidate };
}

export function validateStoreSlug(slug: string): {
  valid: boolean;
  error?: string;
} {
  const normalized = slug.trim().toLowerCase();

  if (!STORE_SLUG_REGEX.test(normalized)) {
    return {
      valid: false,
      error:
        "Store slug must be 3–50 characters, lowercase letters, numbers, and hyphens only.",
    };
  }

  if (RESERVED_SUBDOMAINS.has(normalized)) {
    return {
      valid: false,
      error: `The subdomain "${normalized}" is reserved by Pockify. Please choose another slug.`,
    };
  }

  return { valid: true };
}
