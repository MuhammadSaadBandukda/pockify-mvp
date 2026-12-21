import { redirect } from "next/navigation";
import { getCurrentUser } from "@/services/auth.service";
import { resolveOAuthClient } from "@/services/oauth.service";
import { OAuthConsentClient } from "@/components/oauth/OAuthConsentClient";

export const dynamic = "force-dynamic";

type PageProps = {
  searchParams: Promise<{
    response_type?: string;
    client_id?: string;
    redirect_uri?: string;
    code_challenge?: string;
    code_challenge_method?: string;
    state?: string;
    resource?: string;
  }>;
};

export default async function OAuthAuthorizePage({ searchParams }: PageProps) {
  const params = await searchParams;
  const user = await getCurrentUser();

  // Rebuild query string so user returns directly here after Neon Auth sign-in
  const qs = new URLSearchParams();
  for (const [key, val] of Object.entries(params)) {
    if (typeof val === "string" && val.length > 0) {
      qs.set(key, val);
    }
  }

  if (!user) {
    const nextUrl = `/oauth/authorize?${qs.toString()}`;
    redirect(`/auth/sign-in?next=${encodeURIComponent(nextUrl)}`);
  }

  const clientId = params.client_id?.trim() || "";
  const redirectUri = params.redirect_uri?.trim() || "";
  const codeChallenge = params.code_challenge?.trim() || "";
  const codeChallengeMethod = params.code_challenge_method?.trim() || "S256";

  if (
    params.response_type !== "code" ||
    !clientId ||
    !redirectUri ||
    !codeChallenge ||
    codeChallengeMethod !== "S256"
  ) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 text-center">
        <div className="rounded-2xl border border-red-200 bg-white p-8 shadow-sm">
          <h1 className="text-lg font-bold text-slate-900">
            Invalid OAuth 2.1 Request
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Required parameters (`response_type=code`, `client_id`, `redirect_uri`,
            `code_challenge`, `code_challenge_method=S256`) are missing or invalid.
          </p>
        </div>
      </main>
    );
  }

  let client;
  try {
    client = await resolveOAuthClient(clientId);
    if (!client.redirectUris.includes(redirectUri)) {
      throw new Error("The requested redirect_uri is not registered for this client.");
    }
  } catch (err) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 text-center">
        <div className="rounded-2xl border border-red-200 bg-white p-8 shadow-sm">
          <h1 className="text-lg font-bold text-slate-900">
            Client Verification Failed
          </h1>
          <p className="mt-2 text-sm text-red-700">
            {err instanceof Error ? err.message : "Could not verify OAuth client."}
          </p>
        </div>
      </main>
    );
  }

  return (
    <OAuthConsentClient
      userEmail={user.email}
      clientName={client.clientName}
      clientMode={client.mode}
      clientId={client.clientId}
      redirectUri={redirectUri}
      codeChallenge={codeChallenge}
      codeChallengeMethod={codeChallengeMethod}
      state={params.state}
      resource={params.resource}
    />
  );
}
