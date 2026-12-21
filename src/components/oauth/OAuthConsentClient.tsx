"use client";

import { useState } from "react";

interface OAuthConsentClientProps {
  userEmail: string;
  clientName: string;
  clientMode: "CIMD" | "DCR";
  clientId: string;
  redirectUri: string;
  codeChallenge: string;
  codeChallengeMethod: string;
  state?: string;
  resource?: string;
}

export function OAuthConsentClient({
  userEmail,
  clientName,
  clientMode,
  clientId,
  redirectUri,
  codeChallenge,
  codeChallengeMethod,
  state,
  resource,
}: OAuthConsentClientProps) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submitDecision(decision: "allow" | "deny") {
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/oauth/authorize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision,
          client_id: clientId,
          redirect_uri: redirectUri,
          code_challenge: codeChallenge,
          code_challenge_method: codeChallengeMethod,
          state,
          resource,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || "Authorization failed.");
        return;
      }
      window.location.href = data.redirectTo;
    } catch {
      setError("Network error while completing authorization.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6 py-12">
      <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-teal-700 font-bold text-white">
            P
          </span>
          <span className="text-lg font-bold text-slate-900">Pockify</span>
          <span className="ml-auto rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
            OAuth 2.1 ({clientMode})
          </span>
        </div>

        <h1 className="mt-5 text-xl font-bold text-slate-900">
          Connect {clientName} to Pockify
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Signed in as <strong>{userEmail}</strong>
        </p>

        <div className="mt-5 rounded-xl bg-slate-50 p-4 text-xs text-slate-700 space-y-2">
          <p className="font-semibold text-slate-900">
            {clientName} is requesting permission to:
          </p>
          <ul className="list-disc pl-4 space-y-1">
            <li>Search &amp; compare verified Pakistani merchant products</li>
            <li>View and update your persistent Pockify shopping cart</li>
            <li>
              Generate time-limited Cash on Delivery (COD) checkout links for your
              confirmation
            </li>
            <li>Check status of your own Pockify orders</li>
          </ul>
          <p className="pt-1 font-medium text-teal-800">
            Safety guarantee: {clientName} can NEVER place an order or spend money
            without your explicit confirmation on the merchant storefront checkout page.
          </p>
        </div>

        {error && (
          <div className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700 ring-1 ring-red-200">
            {error}
          </div>
        )}

        <div className="mt-6 flex gap-3">
          <button
            type="button"
            disabled={submitting}
            onClick={() => submitDecision("deny")}
            className="flex-1 rounded-xl border border-slate-300 bg-white py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            Deny
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => submitDecision("allow")}
            className="flex-1 rounded-xl bg-teal-700 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
          >
            {submitting ? "Connecting..." : "Allow & Connect"}
          </button>
        </div>
      </div>
    </main>
  );
}
