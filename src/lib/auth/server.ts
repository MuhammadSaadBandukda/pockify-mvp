import { createNeonAuth } from "@neondatabase/auth/next/server";
import { getRootDomain } from "@/lib/constants";

type NeonAuthInstance = ReturnType<typeof createNeonAuth>;

let cachedAuth: NeonAuthInstance | null = null;

export function isNeonAuthConfigured(): boolean {
  const baseUrl = process.env.NEON_AUTH_BASE_URL?.trim();
  const secret = process.env.NEON_AUTH_COOKIE_SECRET?.trim();
  return Boolean(baseUrl && secret && secret.length >= 32);
}

/**
 * Lazily initializes the Neon Auth server instance.
 * Automatically configures cross-subdomain cookie sharing (e.g. `.pockify.aclclouds.online`)
 * in production so customers stay signed in across merchant storefronts.
 */
export function getNeonAuth(): NeonAuthInstance {
  if (cachedAuth) return cachedAuth;

  const baseUrl = process.env.NEON_AUTH_BASE_URL?.trim();
  const secret = process.env.NEON_AUTH_COOKIE_SECRET?.trim();

  if (!baseUrl || !secret || secret.length < 32) {
    throw new Error(
      "Neon Auth is not configured. Set NEON_AUTH_BASE_URL and NEON_AUTH_COOKIE_SECRET (>= 32 chars) in .env.local."
    );
  }

  const rootDomain = getRootDomain().split(":")[0];
  const isLocal =
    process.env.NODE_ENV !== "production" ||
    rootDomain === "localhost" ||
    rootDomain === "127.0.0.1";

  cachedAuth = createNeonAuth({
    baseUrl,
    cookies: {
      secret,
      ...(isLocal ? {} : { domain: `.${rootDomain}` }),
    },
  });

  return cachedAuth;
}
