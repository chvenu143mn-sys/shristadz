import { noindexMetadata } from "@/lib/seo";

import { redirect } from "next/navigation";
import { getFlowState } from "@/lib/flow/server";
import { isPublicPath, normalizePath, postAuthDestination } from "@/lib/flow/state";
import { LoginClient } from "./LoginClient";
import { colors as C } from "@/design-system";

export const dynamic = "force-dynamic";

/**
 * JOURNEY G: an already-authenticated user who opens /login must never be asked
 * to sign in again. This guard runs before the form is ever mounted, so the
 * login page cannot render for a signed-in user - and because the destination
 * comes from the canonical resolver, a user mid-onboarding or mid-creator-setup
 * is sent to the step they actually owe rather than blindly to /feed.
 */

export const metadata = noindexMetadata("Sign in");

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const raw = params.redirect ?? params.next;
  const requested = typeof raw === "string" ? raw : null;

  const state = await getFlowState();

  if (state.status !== "UNAUTHENTICATED" && state.status !== "AUTH_ERROR") {
    // Only honour ?redirect= for a public destination; anything else would let a
    // crafted link pull a signed-in user somewhere the resolver forbids.
    const target =
      requested && isPublicPath(requested) ? normalizePath(requested) : postAuthDestination(state, null);
    redirect(target);
  }

  return (
    <div style={{ maxWidth: 420, margin: "0 auto", padding: "10vh 20px 80px", color: C.ink }}>
      <LoginClient />
    </div>
  );
}

