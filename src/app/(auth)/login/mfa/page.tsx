import { noindexMetadata } from "@/lib/seo";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { readPendingMfaSession } from "@/lib/mfa-session";
import { getFlowState } from "@/lib/flow/server";
import { isSafeRedirectPath } from "@/lib/redirect";
import { MfaChallengeClient } from "./parts/MfaChallengeClient";

export const dynamic = "force-dynamic";

type MfaMethods = { totpEnabled: boolean; emailOtpEnabled: boolean };

/**
 * Second-factor challenge.
 *
 * Reachable only with a valid PENDING ticket (minted after the password step).
 * Without it there is nothing to verify - send the visitor back to /login rather
 * than render a form that can never succeed.
 */

export const metadata = noindexMetadata("Two-factor authentication");

export default async function MfaChallengePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;

  const rawRedirect = params.redirect ?? params.next;
  const redirectTo = typeof rawRedirect === "string" && isSafeRedirectPath(rawRedirect) ? rawRedirect : "/feed";

  // A verified user (e.g. the emailed magic link landed on /auth/callback and
  // minted the verified ticket) should never see the code form again.
  const state = await getFlowState();
  if (state.status !== "MFA_REQUIRED" && state.status !== "UNAUTHENTICATED") {
    redirect(redirectTo);
  }

  const pendingUserId = await readPendingMfaSession();
  if (!pendingUserId) {
    // Session exists but the pending ticket is gone (it expired, or this is an
    // OAuth session that never went through the password step). The flow guard
    // funnels every authenticated route back here, so sending the visitor to
    // /login directly would loop. End the session, then send them to /login with
    // a reason so they know why.
    const supabase = await createClient();
    await supabase.auth.signOut();
    redirect("/login?error=mfa_expired");
  }

  const supabase = await createClient();
  const [{ data: { session } }, { data: rpcData, error: rpcError }] = await Promise.all([
    supabase.auth.getSession(),
    supabase.rpc("get_my_mfa_state"),
  ]);
  if (!session) {
    redirect("/login?error=mfa_expired");
  }
  const methods: MfaMethods | undefined = (rpcData as MfaMethods[] | null)?.[0];
  if (rpcError || (state.status === "MFA_REQUIRED" && !(methods?.totpEnabled || methods?.emailOtpEnabled))) {
    throw new Error(rpcError ? `get_my_mfa_state failed: ${rpcError.message}` : "MFA methods unavailable");
  }
  const resolved: MfaMethods = methods ?? { totpEnabled: false, emailOtpEnabled: false };

  return (
    <MfaChallengeClient
      redirectTo={redirectTo}
      emailEnabled={resolved.emailOtpEnabled}
      totpEnabled={resolved.totpEnabled}
      email={session.user.email ?? null}
    />
  );
}