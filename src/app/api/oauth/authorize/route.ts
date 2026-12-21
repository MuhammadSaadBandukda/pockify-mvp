import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/services/auth.service";
import { createOAuthAuthorizationCode } from "@/services/oauth.service";
import { handleApiError } from "@/lib/api";

const consentSchema = z.object({
  decision: z.enum(["allow", "deny"]),
  client_id: z.string().trim().min(1),
  redirect_uri: z.string().trim().url(),
  code_challenge: z.string().trim().min(1),
  code_challenge_method: z.string().trim().default("S256"),
  state: z.string().optional(),
  resource: z.string().optional(),
});

export async function POST(request: NextRequest) {
  try {
    const user = await requireUser();
    const parsed = consentSchema.parse(await request.json());

    const target = new URL(parsed.redirect_uri);

    if (parsed.decision === "deny") {
      target.searchParams.set("error", "access_denied");
      target.searchParams.set(
        "error_description",
        "The user denied the authorization request."
      );
      if (parsed.state) target.searchParams.set("state", parsed.state);
      return NextResponse.json({ redirectTo: target.toString() });
    }

    const code = await createOAuthAuthorizationCode({
      clientId: parsed.client_id,
      userId: user.id,
      redirectUri: parsed.redirect_uri,
      codeChallenge: parsed.code_challenge,
      codeChallengeMethod: parsed.code_challenge_method,
      resource: parsed.resource ?? null,
    });

    target.searchParams.set("code", code);
    if (parsed.state) target.searchParams.set("state", parsed.state);

    return NextResponse.json({ redirectTo: target.toString() });
  } catch (err) {
    return handleApiError(err);
  }
}
