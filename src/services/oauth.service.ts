import crypto from "node:crypto";
import { z } from "zod";
import { prisma } from "@/db";
import { ValidationError } from "@/lib/errors";
import {
  isAllowedRedirectUri,
  isSafeCimdUrl,
  verifyPkceS256,
} from "@/lib/oauth-pkce";
import { getMcpResourceUrl, signMcpCustomerToken } from "@/mcp/token";

const AUTH_CODE_TTL_MS = 5 * 60 * 1000; // 5 minutes

export interface ResolvedOAuthClient {
  clientId: string;
  clientName: string;
  redirectUris: string[];
  mode: "CIMD" | "DCR";
}

function hashAuthCode(rawCode: string): string {
  const secret =
    process.env.CHECKOUT_TOKEN_SECRET?.trim() || "pockify-mvp-dev-secret";
  return crypto.createHmac("sha256", secret).update(rawCode).digest("hex");
}

const dcrRequestSchema = z.object({
  client_name: z.string().trim().min(1).max(120).default("MCP Client"),
  redirect_uris: z
    .array(z.string().trim().url())
    .min(1, "At least one redirect_uri is required.")
    .max(10),
});

/**
 * RFC 7591 Dynamic Client Registration (DCR fallback for MCP hosts that
 * haven't migrated to CIMD yet, including MCP Inspector & older connectors).
 */
export async function registerDcrClient(rawInput: unknown) {
  const parsed = dcrRequestSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new ValidationError(
      parsed.error.issues[0]?.message ?? "Invalid client registration payload.",
      "invalid_client_metadata"
    );
  }

  for (const uri of parsed.data.redirect_uris) {
    if (!isAllowedRedirectUri(uri)) {
      throw new ValidationError(
        `Redirect URI "${uri}" must use HTTPS (or localhost for local development).`,
        "invalid_redirect_uri"
      );
    }
  }

  const clientId = `pkf_client_${crypto.randomBytes(16).toString("hex")}`;

  const created = await prisma.oAuthClient.create({
    data: {
      clientId,
      clientName: parsed.data.client_name,
      redirectUris: parsed.data.redirect_uris,
    },
  });

  return {
    client_id: created.clientId,
    client_name: created.clientName,
    redirect_uris: created.redirectUris,
    grant_types: ["authorization_code"],
    response_types: ["code"],
    token_endpoint_auth_method: "none",
    client_id_issued_at: Math.floor(created.createdAt.getTime() / 1000),
  };
}

/**
 * Resolves an OAuth 2.1 client using:
 * 1. CIMD (Client ID Metadata Document — MCP spec 2025-11-25 preferred) when `clientId` is an HTTPS URL.
 * 2. DCR (registered in Neon Postgres `oauth_clients`) otherwise.
 */
export async function resolveOAuthClient(
  clientId: string
): Promise<ResolvedOAuthClient> {
  const trimmed = clientId.trim();
  if (!trimmed) {
    throw new ValidationError("Missing client_id.", "invalid_client");
  }

  // Primary path: CIMD (URL-based client_id)
  if (trimmed.startsWith("https://")) {
    if (!isSafeCimdUrl(trimmed)) {
      throw new ValidationError(
        "Invalid CIMD client_id URL.",
        "invalid_client"
      );
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);

    try {
      const res = await fetch(trimmed, {
        headers: { Accept: "application/json" },
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new ValidationError(
          `Could not fetch CIMD metadata (${res.status}).`,
          "invalid_client"
        );
      }

      const text = await res.text();
      if (text.length > 32_768) {
        throw new ValidationError("CIMD metadata document too large.", "invalid_client");
      }

      const doc = JSON.parse(text) as {
        client_id?: unknown;
        client_name?: unknown;
        redirect_uris?: unknown;
      };

      if (doc.client_id !== trimmed) {
        throw new ValidationError(
          "CIMD document client_id does not match requested client_id.",
          "invalid_client"
        );
      }

      if (
        !Array.isArray(doc.redirect_uris) ||
        doc.redirect_uris.length === 0 ||
        !doc.redirect_uris.every(
          (u) => typeof u === "string" && isAllowedRedirectUri(u)
        )
      ) {
        throw new ValidationError(
          "CIMD document must include valid redirect_uris.",
          "invalid_client"
        );
      }

      return {
        clientId: trimmed,
        clientName:
          typeof doc.client_name === "string" && doc.client_name.trim()
            ? doc.client_name.trim().slice(0, 120)
            : new URL(trimmed).hostname,
        redirectUris: doc.redirect_uris as string[],
        mode: "CIMD",
      };
    } catch (err) {
      if (err instanceof ValidationError) throw err;
      throw new ValidationError(
        "Failed to load CIMD client metadata.",
        "invalid_client"
      );
    } finally {
      clearTimeout(timer);
    }
  }

  // Fallback path: DCR client stored in Postgres
  const dbClient = await prisma.oAuthClient.findUnique({
    where: { clientId: trimmed },
  });

  if (!dbClient) {
    throw new ValidationError("Unknown OAuth client_id.", "invalid_client");
  }

  return {
    clientId: dbClient.clientId,
    clientName: dbClient.clientName,
    redirectUris: dbClient.redirectUris,
    mode: "DCR",
  };
}

/**
 * Issues a single-use, 5-minute PKCE S256 authorization code stored hashed in Postgres.
 */
export async function createOAuthAuthorizationCode(input: {
  clientId: string;
  userId: string;
  redirectUri: string;
  codeChallenge: string;
  codeChallengeMethod: string;
  resource?: string | null;
}): Promise<string> {
  if (input.codeChallengeMethod !== "S256") {
    throw new ValidationError(
      "OAuth 2.1 requires PKCE with code_challenge_method=S256.",
      "invalid_request"
    );
  }

  const client = await resolveOAuthClient(input.clientId);
  if (!client.redirectUris.includes(input.redirectUri)) {
    throw new ValidationError(
      "redirect_uri is not registered for this client.",
      "invalid_request"
    );
  }

  const rawCode = `pkf_code_${crypto.randomBytes(24).toString("hex")}`;
  const codeHash = hashAuthCode(rawCode);

  await prisma.oAuthAuthCode.create({
    data: {
      codeHash,
      clientId: client.clientId,
      userId: input.userId,
      redirectUri: input.redirectUri,
      codeChallenge: input.codeChallenge,
      codeChallengeMethod: "S256",
      resource: input.resource?.trim() || null,
      expiresAt: new Date(Date.now() + AUTH_CODE_TTL_MS),
    },
  });

  return rawCode;
}

/**
 * Exchanges a single-use PKCE S256 authorization code for an RFC 8707 audience-bound
 * Bearer access token (`pkf_mcp_...`).
 */
export async function exchangeOAuthAuthorizationCode(input: {
  code: string;
  clientId: string;
  redirectUri: string;
  codeVerifier: string;
  resource?: string | null;
  originOverride?: string;
}) {
  const codeHash = hashAuthCode(input.code);

  const record = await prisma.oAuthAuthCode.findUnique({
    where: { codeHash },
  });

  if (!record) {
    throw new ValidationError("Invalid authorization code.", "invalid_grant");
  }

  if (record.usedAt || record.expiresAt.getTime() < Date.now()) {
    throw new ValidationError(
      "Authorization code has expired or was already used.",
      "invalid_grant"
    );
  }

  if (record.clientId !== input.clientId || record.redirectUri !== input.redirectUri) {
    throw new ValidationError(
      "client_id or redirect_uri does not match authorization request.",
      "invalid_grant"
    );
  }

  if (!verifyPkceS256(input.codeVerifier, record.codeChallenge)) {
    throw new ValidationError("Invalid PKCE code_verifier.", "invalid_grant");
  }

  // Atomically consume the single-use code (prevents concurrent replay)
  const consumed = await prisma.oAuthAuthCode.updateMany({
    where: { id: record.id, usedAt: null },
    data: { usedAt: new Date() },
  });

  if (consumed.count !== 1) {
    throw new ValidationError("Authorization code already used.", "invalid_grant");
  }

  const expectedResource = getMcpResourceUrl(input.originOverride);
  const requestedResource = (input.resource || record.resource)?.trim();
  if (requestedResource && requestedResource.replace(/\/+$/, "") !== expectedResource) {
    throw new ValidationError(
      "Requested resource does not match this MCP server.",
      "invalid_target"
    );
  }

  const minted = signMcpCustomerToken(record.userId, {
    audience: expectedResource,
    clientId: record.clientId,
  });

  return {
    access_token: minted.token,
    token_type: "Bearer",
    expires_in: minted.expiresIn,
    scope: "commerce:read commerce:write",
  };
}
