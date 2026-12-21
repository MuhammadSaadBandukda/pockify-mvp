import { describe, expect, it } from "vitest";
import {
  computePkceS256,
  isAllowedRedirectUri,
  isSafeCimdUrl,
  sanitizeRelativeNextPath,
  verifyPkceS256,
} from "@/lib/oauth-pkce";
import { signMcpCustomerToken, verifyMcpCustomerToken } from "@/mcp/token";
import { buildStoreHostname } from "@/services/vercel-domain.service";

describe("OAuth 2.1 PKCE S256 & SSRF / Open-Redirect Guards", () => {
  it("verifies valid PKCE S256 verifier and rejects wrong or short verifiers", () => {
    const verifier = "a".repeat(64);
    const challenge = computePkceS256(verifier);

    expect(verifyPkceS256(verifier, challenge)).toBe(true);
    expect(verifyPkceS256("b".repeat(64), challenge)).toBe(false);
    expect(verifyPkceS256("too-short", challenge)).toBe(false);
  });

  it("enforces SSRF-safe CIMD metadata URLs", () => {
    expect(isSafeCimdUrl("https://claude.ai/oauth/client-metadata.json")).toBe(true);
    expect(isSafeCimdUrl("http://claude.ai/oauth/client-metadata.json")).toBe(false);
    expect(isSafeCimdUrl("https://claude.ai/")).toBe(false);
    expect(isSafeCimdUrl("https://localhost/meta.json")).toBe(false);
    expect(isSafeCimdUrl("https://127.0.0.1/meta.json")).toBe(false);
    expect(isSafeCimdUrl("https://169.254.169.254/latest/meta-data")).toBe(false);
    expect(isSafeCimdUrl("https://10.0.0.1/meta.json")).toBe(false);
    expect(isSafeCimdUrl("https://192.168.1.5/meta.json")).toBe(false);
  });

  it("validates OAuth redirect URIs cleanly", () => {
    expect(isAllowedRedirectUri("https://claude.ai/api/mcp/auth_callback")).toBe(true);
    expect(isAllowedRedirectUri("http://localhost:6274/oauth/callback")).toBe(true);
    expect(isAllowedRedirectUri("http://127.0.0.1:8080/callback")).toBe(true);
    expect(isAllowedRedirectUri("http://evil.example.com/callback")).toBe(false);
    expect(isAllowedRedirectUri("javascript:alert(1)")).toBe(false);
  });

  it("prevents open redirects on sign-in next parameter", () => {
    expect(sanitizeRelativeNextPath("/oauth/authorize?client_id=abc")).toBe(
      "/oauth/authorize?client_id=abc"
    );
    expect(sanitizeRelativeNextPath("//evil.com/steal")).toBe("/dashboard");
    expect(sanitizeRelativeNextPath("https://evil.com")).toBe("/dashboard");
    expect(sanitizeRelativeNextPath(null)).toBe("/dashboard");
  });
});

describe("RFC 8707 Token Audience Binding & Vercel Subdomain Hostname", () => {
  it("accepts matching audience and rejects tokens minted for another server", () => {
    const audience = "https://www.pockify.aclclouds.online/mcp/v1";
    const { token } = signMcpCustomerToken("user_42", {
      ttlSeconds: 3600,
      audience,
    });

    expect(verifyMcpCustomerToken(token, audience)).toBe("user_42");
    expect(
      verifyMcpCustomerToken(token, "https://other-server.example.com/mcp/v1")
    ).toBeNull();
  });

  it("strips accidental www. prefix when building store hostnames for Vercel", () => {
    expect(buildStoreHostname("urbanwear", "pockify.aclclouds.online")).toBe(
      "urbanwear.pockify.aclclouds.online"
    );
    expect(buildStoreHostname("urbanwear", "www.pockify.aclclouds.online")).toBe(
      "urbanwear.pockify.aclclouds.online"
    );
  });
});
