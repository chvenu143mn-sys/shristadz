"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import type { CurrentUserWithAuth } from "@/lib/session";
import { getCurrentUser } from "@/lib/session";
import { getFlowState } from "@/lib/flow/server";
import { X_PATHNAME_HEADER } from "@/lib/constants";

/**
 * Route guard for protected user routes (upload, settings, saved, profile).
 * Must be called at the start of a server component (e.g. a layout).
 * Redirects to /login (with return path) when there is no authenticated user.
 *
 * The flow state is awaited FIRST, and that ordering is load-bearing. The App
 * Router renders this section layout concurrently with the (main) layout, so
 * without it getCurrentUser() reaches GoTrue and `get_my_auth_profile` before
 * the flow gate has a row to share  -  and measured against a counting proxy,
 * that is exactly what happened: the profile RPC still fired on every request
 * even though `get_my_flow_state` had already returned a superset of it.
 * Two properties matter for the callers (the settings, saved, profile and
 * upload layouts  -  the last of which USES the returned user):
 *
 *  - The await is a PERFORMANCE hint only. It is wrapped, so a flow failure can
 *    never turn a page that used to render into a 500; the guard falls through
 *    to exactly the check it always performed. The authentication guarantee is
 *    the getCurrentUser() below, untouched.
 *  - It is a cache hit, not a second computation: the (main) layout always
 *    resolves the same flow state, and with no session cookie the flow gate
 *    issues no queries at all, so a guest pays nothing extra.
 *
 * The RETURN VALUE is still whatever getCurrentUser() returns  -  a full
 * CurrentUserWithAuth including `role`, `isAdmin` and `auth`. It is deliberately
 * NOT the flow row, which is a different shape and would silently change what
 * upload/layout reads from `user.role`.
 */
export async function requireAuthOrRedirect(): Promise<CurrentUserWithAuth> {
  try {
    await getFlowState();
  } catch (err) {
    // Optimisation only. getFlowState swallows its own failures, so reaching
    // here means something unexpected  -  fall through to the real auth check.
    console.warn("[routes] getFlowState failed:", err instanceof Error ? err.message : String(err));
  }
  const user = await getCurrentUser();
  if (!user) {
    const pathname = (await headers()).get(X_PATHNAME_HEADER) ?? null;
    const safe =
      pathname && pathname.startsWith("/") && !pathname.startsWith("//")
        ? pathname
        : null;
    redirect(safe ? `/login?redirect=${encodeURIComponent(safe)}` : "/login");
  }
  return user;
}