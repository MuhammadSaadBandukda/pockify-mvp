import crypto from "node:crypto";
import { getAppOrigin } from "@/lib/constants";

const DEFAULT_TTL_SECONDS = 60 * 60 * 24; // 24 hours

function getSecret(): string {
  return (
    process.env.CHECKOUT_TOKEN_SECRET?.trim() ||
    process.env.NEON_AUTH_COOKIE_SECRET?.trim() ||
    "pockify-mvp-dev-secret"
  );
}

/**
 * Canonical RFC 8707 Resource Identifier for Pockify's Remote MCP Server.
 */
export function getMcpResourceUrl(originOverride?: string): string {
  const base = (originOverride || getAppOrigin()).replace(/\/+$/, "");
  return `${base}/mcp/v1`;
}

/**
 * Mints a compact HMAC-SHA256 signed Customer Bearer token for `/mcp/v1`
 * with RFC 8707 audience (`aud`) binding.
 */
export function signMcpCustomerToken(
  userId: string,
  ttlSecondsOrOptions:
    | number
    | { ttlSeconds?: number; audience?: string; clientId?: string } = DEFAULT_TTL_SECONDS
): { token: string; expiresAt: string; expiresIn: number } {
  const opts =
    typeof ttlSecondsOrOptions === "number"
      ? { ttlSeconds: ttlSecondsOrOptions }
      : ttlSecondsOrOptions;

  const ttlSeconds = opts.ttlSeconds ?? DEFAULT_TTL_SECONDS;
  const audience = opts.audience || getMcpResourceUrl();
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;

  const payloadObj: Record<string, unknown> = {
    sub: userId,
    aud: audience,
    exp,
    ...(opts.clientId ? { cid: opts.clientId } : {}),
  };

  const payload = Buffer.from(JSON.stringify(payloadObj)).toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSecret())
    .update(payload)
    .digest("base64url");

  return {
    token: `pkf_mcp_${payload}.${sig}`,
    expiresAt: new Date(exp * 1000).toISOString(),
    expiresIn: ttlSeconds,
  };
}

/**
 * Verifies a signed Pockify MCP Customer Bearer token, including RFC 8707
 * audience (`aud`) validation when `expectedAudience` is supplied.
 * Returns the verified `userId` or null if invalid, expired, or wrong audience.
 */
export function verifyMcpCustomerToken(
  rawToken: string,
  expectedAudience?: string
): string | null {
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
    ) as { sub?: unknown; exp?: unknown; aud?: unknown };

    if (
      typeof parsed.sub !== "string" ||
      typeof parsed.exp !== "number" ||
      parsed.exp < Math.floor(Date.now() / 1000)
    ) {
      return null;
    }

    // RFC 8707 audience enforcement: reject tokens minted for any other server
    const targetAud = expectedAudience || getMcpResourceUrl();
    if (typeof parsed.aud === "string" && parsed.aud !== targetAud) {
      return null;
    }

    return parsed.sub;
  } catch {
    return null;
  }
}
