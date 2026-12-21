import { getRootDomain } from "@/lib/constants";

export interface DomainProvisioningResult {
  status: "attached" | "already_exists" | "skipped" | "error";
  hostname: string;
  message: string;
}

/**
 * Computes the canonical store subdomain hostname, stripping any accidental
 * `www.` prefix or port from NEXT_PUBLIC_ROOT_DOMAIN.
 */
export function buildStoreHostname(
  storeSlug: string,
  rootDomain = getRootDomain()
): string {
  const cleanRoot = rootDomain
    .trim()
    .toLowerCase()
    .split(":")[0]
    .replace(/^www\./, "");
  return `${storeSlug.trim().toLowerCase()}.${cleanRoot}`;
}

/**
 * Automatically attaches `<store-slug>.<root-domain>` to your Vercel project
 * via Vercel's official REST API (`POST /v10/projects/{projectId}/domains`).
 *
 * Non-blocking by design: if `VERCEL_API_TOKEN` or `VERCEL_PROJECT_ID` is not
 * configured (e.g., local dev), or if Vercel returns an error, store creation
 * still succeeds and surfaces a clean status message.
 */
export async function attachSubdomainToVercel(
  storeSlug: string
): Promise<DomainProvisioningResult> {
  const rootDomain = getRootDomain();
  const hostname = buildStoreHostname(storeSlug, rootDomain);

  if (hostname.endsWith(".localhost") || hostname.endsWith(".127.0.0.1")) {
    return {
      status: "skipped",
      hostname,
      message: "Local development domain — skipped Vercel API attachment.",
    };
  }

  const token = process.env.VERCEL_API_TOKEN?.trim();
  const projectId = process.env.VERCEL_PROJECT_ID?.trim();
  const teamId = process.env.VERCEL_TEAM_ID?.trim();

  if (!token || !projectId) {
    return {
      status: "skipped",
      hostname,
      message:
        "VERCEL_API_TOKEN or VERCEL_PROJECT_ID not configured — attach subdomain manually in Vercel or add both env vars.",
    };
  }

  const url = new URL(
    `https://api.vercel.com/v10/projects/${encodeURIComponent(projectId)}/domains`
  );
  if (teamId) {
    url.searchParams.set("teamId", teamId);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(url.toString(), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ name: hostname }),
      signal: controller.signal,
    });

    if (res.ok) {
      return {
        status: "attached",
        hostname,
        message: `Attached ${hostname} to Vercel automatically (SSL provisioning started).`,
      };
    }

    const body = (await res.json().catch(() => ({}))) as {
      error?: { code?: string; message?: string };
    };

    if (
      res.status === 409 ||
      body?.error?.code === "domain_already_in_use" ||
      body?.error?.code === "domain_already_exists"
    ) {
      return {
        status: "already_exists",
        hostname,
        message: `${hostname} is already attached in Vercel.`,
      };
    }

    return {
      status: "error",
      hostname,
      message:
        body?.error?.message ||
        `Vercel domain attachment failed (HTTP ${res.status}).`,
    };
  } catch (err) {
    return {
      status: "error",
      hostname,
      message:
        err instanceof Error
          ? `Vercel API request failed: ${err.message}`
          : "Vercel API request failed.",
    };
  } finally {
    clearTimeout(timer);
  }
}
