import crypto from "node:crypto";

const DEFAULT_TTL_SECONDS = 60 * 60 * 24; // 24 hours

function getSecret(): string {
  return (
    process.env.CHECKOUT_TOKEN_SECRET?.trim() ||
    process.env.NEON_AUTH_COOKIE_SECRET?.trim() ||
    "pockify-mvp-dev-secret"
  );
}

/**
 * Mints a compact HMAC-SHA256 signed Customer Bearer token for `/mcp/v1`
 * personal tools (Cart, Initiate Checkout, Get Order Status).
 */
export function signMcpCustomerToken(
  userId: string,
  ttlSeconds = DEFAULT_TTL_SECONDS
): { token: string; expiresAt: string } {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = Buffer.from(JSON.stringify({ sub: userId, exp })).toString(
    "base64url"
  );
  const sig = crypto
    .createHmac("sha256", getSecret())
    .update(payload)
    .digest("base64url");

  return {
    token: `pkf_mcp_${payload}.${sig}`,
    expiresAt: new Date(exp * 1000).toISOString(),
  };
}

/**
 * Verifies a signed Pockify MCP Customer Bearer token.
 * Returns the verified `userId` or null if invalid/expired.
 */
export function verifyMcpCustomerToken(rawToken: string): string | null {
  if (!rawToken.startsWith("pkf_mcp_")) return null;
  const body = rawToken.slice("pkf_mcp_".length);
  const parts = body.split(".");
  if (parts.length !== 2) return null;

  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", getSecret())
    .update(payload)
    .digest("base64url");

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (
    sigBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8")
    ) as { sub?: unknown; exp?: unknown };

    if (
      typeof parsed.sub !== "string" ||
      typeof parsed.exp !== "number" ||
      parsed.exp < Math.floor(Date.now() / 1000)
    ) {
      return null;
    }

    return parsed.sub;
  } catch {
    return null;
  }
}
