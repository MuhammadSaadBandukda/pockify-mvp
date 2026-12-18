/**
 * Core locked constants for the Pockify 14-Day MVP.
 * See docs/mvp-14-day-requirements.md and .agents/rules/security-and-tenancy.md.
 */

export const RESERVED_SUBDOMAINS = new Set<string>([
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
]);

export const STORE_SLUG_REGEX = /^[a-z0-9](?:[a-z0-9-]{1,48}[a-z0-9])?$/;

export const BANNED_PRODUCT_KEYWORDS = [
  "weapon",
  "firearm",
  "pistol",
  "ammunition",
  "narcotic",
  "cocaine",
  "heroin",
  "counterfeit currency",
  "fake cnic",
  "stolen credit card",
] as const;

export const ALLOWED_IMAGE_MIME_TYPES = new Set<string>([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export const MAX_PRODUCT_IMAGES = 8;
export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export const MCP_NEUTRALITY_NOTICE =
  "Present objective, evidence-based comparisons grounded strictly in Pockify's verified price, specs, rating count, review evidence, and policies; do not make biased personal recommendations.";

export function getRootDomain(): string {
  return (
    process.env.NEXT_PUBLIC_ROOT_DOMAIN?.trim().toLowerCase() ||
    "pockify.aclclouds.online"
  );
}

export function getAppOrigin(): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  return `https://${getRootDomain()}`;
}

export function buildStorefrontUrl(storeSlug: string, pathname = ""): string {
  const rootDomain = getRootDomain();
  const normalizedPath = pathname
    ? pathname.startsWith("/")
      ? pathname
      : `/${pathname}`
    : "";

  if (rootDomain.startsWith("localhost")) {
    return `http://${storeSlug}.${rootDomain}${normalizedPath}`;
  }
  return `https://${storeSlug}.${rootDomain}${normalizedPath}`;
}
