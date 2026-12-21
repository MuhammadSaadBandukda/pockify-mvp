import crypto from "node:crypto";

/**
 * Verifies OAuth 2.1 PKCE S256 challenge:
 * BASE64URL(SHA256(ASCII(code_verifier))) === code_challenge
 */
export function verifyPkceS256(
  codeVerifier: string,
  codeChallenge: string
): boolean {
  if (!codeVerifier || !codeChallenge) return false;
  if (codeVerifier.length < 43 || codeVerifier.length > 128) return false;

  const computed = crypto
    .createHash("sha256")
    .update(codeVerifier, "ascii")
    .digest("base64url");

  const a = Buffer.from(computed);
  const b = Buffer.from(codeChallenge);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Computes a PKCE S256 challenge from a verifier (helpful for tests).
 */
export function computePkceS256(codeVerifier: string): string {
  return crypto
    .createHash("sha256")
    .update(codeVerifier, "ascii")
    .digest("base64url");
}

/**
 * SSRF-safe validation for CIMD (Client ID Metadata Document) URLs per MCP spec 2025-11-25:
 * Must be HTTPS, contain a non-root path, and never point to localhost or private IP ranges.
 */
export function isSafeCimdUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:") return false;
    if (!parsed.pathname || parsed.pathname === "/") return false;

    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host.endsWith(".localhost") ||
      host.endsWith(".local") ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host === "0.0.0.0" ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false;
    }

    return true;
  } catch {
    return false;
  }
}

/**
 * Validates OAuth 2.1 redirect_uri:
 * Allows HTTPS URIs (e.g., https://claude.ai/api/mcp/auth_callback) or loopback
 * HTTP URIs (http://localhost:... / http://127.0.0.1:...) for local MCP clients.
 */
export function isAllowedRedirectUri(rawUri: string): boolean {
  try {
    const parsed = new URL(rawUri);
    if (parsed.protocol === "https:") return true;
    if (
      parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export { sanitizeRelativeNextPath } from "@/lib/redirects";
