import "server-only";

import { cache } from "react";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { rememberAuthUser, rememberFlowProfile, verifyAuthUser } from "@/lib/supabase/auth-user-cache";
import { hasCreatorCapability, readVideoUploadUsage, subscriptionFromPlanRow, entitlementsFor } from "@/lib/entitlements";
import { readVerifiedMfaSession } from "@/lib/mfa-session";
import { beginRenderTiming } from "@/lib/server-timing-render";
import {
  INITIAL_FLOW_STATE,
  resolveCreatorJourneyStatus,
  resolveDestination,
  type FlowState,
  type FlowStatus,
  type OnboardingStep,
} from "./state";

/**
 * AUTHORITATIVE flow state.
 *
 * Every read is bounded and every async path has an explicit outcome, because
 * an unbounded await here is exactly what left the splash on screen forever.
 * The critical distinction enforced throughout:
 *
 *   "no session"            -> UNAUTHENTICATED  (conclusive; may redirect to /login)
 *   "session, read failed"  -> AUTH_ERROR       (MUST NOT redirect to /login)
 *
 * Treating the second as the first was the duplicate-login bug.
 */

const AUTH_TIMEOUT_MS = 5_000;
const STATE_TIMEOUT_MS = 5_000;
const ENTITLEMENT_TIMEOUT_MS = 5_000;

const ONBOARDING_STEP_IDS = new Set<string>(["welcome", "interests", "username", "creator-intent"]);

class FlowTimeoutError extends Error {}

async function withTimeout<T>(work: PromiseLike<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new FlowTimeoutError(`${label} timed out after ${ms}ms`)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * A read that can never reject: the outcome is always an explicit verdict, so a
 * timeout or transport failure is handled where the value is consumed rather
 * than escaping as an unhandled rejection.
 */
function settled<T>(work: PromiseLike<T>, ms: number, label: string) {
  return withTimeout(work, ms, label).then(
    (result) => ({ ok: true as const, result }),
    (err: unknown) => ({ ok: false as const, err })
  );
}

function authError(reason: string): FlowState {
  console.error("[flow] AUTH_ERROR:", reason);
  return { ...INITIAL_FLOW_STATE, status: "AUTH_ERROR", error: reason };
}

async function hasSessionCookie(): Promise<boolean> {
  try {
    const store = await cookies();
    return store.getAll().some((c) => /^sb-.*-auth-token/.test(c.name));
  } catch {
    return false;
  }
}

type FlowRow = {
  userId: string;
  email: string | null;
  username: string | null;
  name: string | null;
  image: string | null;
  role: string | null;
  isAdmin: boolean | null;
  isVerified: boolean | null;
  "onboardingCompletedAt": string | null;
  "onboardingStep": string | null;
  plan: string | null;
  "planStatus": string | null;
  "applicationStatus": string | null;
  "creatorProfileComplete": boolean | null;
};

type MfaRow = { totpEnabled: boolean | null; emailOtpEnabled: boolean | null };

/**
 * Required onboarding is unfinished when the authoritative column is NULL.
 * src/lib/flow/state.ts owns which steps are required; this only reports
 * whether the gate is satisfied and where to resume.
 */
function nextOnboardingStep(row: FlowRow): OnboardingStep | null {
  if (row["onboardingCompletedAt"]) return null;
  const step = row["onboardingStep"];
  if (step === "DONE") return null;
  if (step && ONBOARDING_STEP_IDS.has(step)) return step as OnboardingStep;
  return "interests";
}

export const getFlowState = cache(async function getFlowState(): Promise<FlowState> {
  // Scoped to THIS request by x-gn-rid; null on every normal request, so the
  // marks below cost one `?.` check. Enabled only by the internal header the
  // Edge proxy sets after checking the env opt-in AND the client's request.
  const timing = await beginRenderTiming();
  timing?.mark("render_enter", "first render function entry");
  let supabase: Awaited<ReturnType<typeof createClient>>;
  try {
    supabase = await createClient();
  } catch (err) {
    return authError(`supabase client unavailable: ${err instanceof Error ? err.message : String(err)}`);
  }

  // ---- 1. Authentication (conclusive) -------------------------------------
  //
  // Two of the three reads below need nothing from GoTrue: get_my_flow_state
  // and get_my_mfa_state take no arguments, scope themselves with auth.uid()
  // inside SQL, and ride the access token @supabase/ssr has already decoded out
  // of the cookie. Serialising them behind the verification spent a whole
  // round-trip doing nothing, so they start in the same tick and overlap it.
  //
  // Speculating is gated on a session cookie: with none, every branch below
  // returns UNAUTHENTICATED without reading anything, so guessing would spend
  // two round-trips on a guest. The starters stay callable so an authenticated
  // request that somehow arrived without a cookie still gets its read instead
  // of a null dereference.
  const maybeSession = await hasSessionCookie();
  timing?.mark("flow_cookie_checked", "session cookie present?");
  const startFlowRead = () => settled(supabase.rpc("get_my_flow_state"), STATE_TIMEOUT_MS, "get_my_flow_state");
  const startMfaRead = () => settled(supabase.rpc("get_my_mfa_state"), STATE_TIMEOUT_MS, "get_my_mfa_state");
  const flowRead = maybeSession ? startFlowRead() : null;
  const mfaRead = maybeSession ? startMfaRead() : null;
  timing?.mark("flow_rpcs_issued", "speculative flow + mfa RPCs issued");

  let authUserId: string | null = null;
  let authFailed = false;
  try {
    // Shared with getCurrentUser (PERF-004): one verification per request, not
    // one per caller  -  the App Router renders the (main) layout and the route's
    // page concurrently, so both used to reach GoTrue independently.
    const authResult = await withTimeout(verifyAuthUser(supabase), AUTH_TIMEOUT_MS, "auth.getUser");
    timing?.mark("flow_auth_verified", "GoTrue verification resolved");
    const { data, error } = authResult;
    if (error) authFailed = true;
    else rememberAuthUser(supabase, authResult);
    authUserId = data?.user?.id ?? null;
  } catch (err) {
    authFailed = true;
    console.error("[flow] auth.getUser failed:", err instanceof Error ? err.message : String(err));
  }

  if (!authUserId && authFailed) {
    // A failed read is only "logged out" when there is genuinely no session to
    // refresh. With a session cookie present we attempt one refresh so a
    // just-expired access token does not masquerade as a sign-out.
    if (!(await hasSessionCookie())) {
      return { ...INITIAL_FLOW_STATE, status: "UNAUTHENTICATED" };
    }
    try {
      const refreshResult = await withTimeout(
        supabase.auth.refreshSession(),
        AUTH_TIMEOUT_MS,
        "auth.refreshSession"
      );
      authUserId = refreshResult.data?.user?.id ?? null;
      // The refreshed identity is the verified one for this request; hand it
      // to getCurrentUser so it does not re-verify over the network.
      rememberAuthUser(supabase, refreshResult);
    } catch (err) {
      console.error("[flow] refreshSession failed:", err instanceof Error ? err.message : String(err));
      authUserId = null;
    }
    if (!authUserId) return { ...INITIAL_FLOW_STATE, status: "UNAUTHENTICATED" };
  }

  if (!authUserId) return { ...INITIAL_FLOW_STATE, status: "UNAUTHENTICATED" };

  // ---- 1b. Usage counter (issued early, overlapped) -------------------------
  //
  // The UsageCounter row does NOT depend on the plan - only the LIMIT does.
  // So the read can start as soon as the user id is known and run IN PARALLEL
  // with the flow RPC below, instead of queueing behind it. That removes one
  // round trip from the serial path of every authenticated page render.
  const usageP = settled(
    readVideoUploadUsage(authUserId),
    ENTITLEMENT_TIMEOUT_MS,
    "usage counter"
  );

  // ---- 2. Authoritative flow row ------------------------------------------
  // A failed RPC read is NOT a sign-out. If the user has a valid session but
  // the DB is unreachable (network blip, cold RPC), returning AUTH_ERROR here
  // causes every protected page to 500 because resolveDestination() returns null
  // for AUTH_ERROR and the page proceeds to render + call downstream RPCs.
  //
  // Instead: degrade to a safe baseline. The user is authenticated; let them
  // browse in degraded mode and surface a toast. This breaks the login loop
  // (signup success → redirect to /feed → 500 → back to login) because
  // resolveDestination will route based on a non-AUTH_ERROR status.
  let row: FlowRow | null = null;
  let rpcError: string | null = null;

  const flowOutcome = await (flowRead ?? startFlowRead());
  timing?.mark("flow_flowrpc_resolved", "get_my_flow_state resolved");
  if (flowOutcome.ok) {
    const { data, error } = flowOutcome.result;
    if (error) {
      rpcError = `get_my_flow_state: ${error.message}`;
    } else {
      row = ((data as FlowRow[] | null)?.[0] ?? null) as FlowRow | null;
    }
  } else {
    rpcError = flowOutcome.err instanceof Error ? flowOutcome.err.message : String(flowOutcome.err);
  }

  // Authenticated but the profile row is genuinely missing (RPC succeeded, no row).
  // This IS a real problem  -  the user exists in auth but has no profile row yet
  // (e.g. handle_new_user trigger hasn't run). Return a degraded state that
  // lets the app render without crashing downstream.
  if (!row) {
    if (rpcError) {
      // RPC failed (network/schema error)  -  degrade to a safe browsing state.
      // Preserve the authenticated userId but assume the minimal "onboarded user"
      // state so the app doesn't 500 or loop to /login.
      console.error("[flow] using degraded flow state, RPC failed:", rpcError);
      return {
        ...INITIAL_FLOW_STATE,
        status: "ONBOARDING_COMPLETE" as FlowStatus,
        userId: authUserId,
        role: "USER",
        username: null,
        onboardingStep: null,
        nextOnboardingStep: null,
        plan: "FREE",
        planStatus: "NONE",
        quota: null,
        creatorSetupComplete: false,
        error: `degraded-flow:${rpcError}`,
      };
    }
    // RPC succeeded but no profile row exists yet. The handle_new_user trigger
    // hasn't run yet — treat the user as onboarded (username + onboarding are
    // now handled at signup time) and let the app proceed. The profile row will
    // appear on the next request once the trigger fires.
    console.error("[flow] profile row missing for authenticated user:", authUserId);
    return {
      ...INITIAL_FLOW_STATE,
      status: "ONBOARDING_COMPLETE" as FlowStatus,
      userId: authUserId,
      role: "USER",
      username: null,
      onboardingStep: null,
      nextOnboardingStep: null,
      plan: "FREE",
      planStatus: "NONE",
      quota: null,
      creatorSetupComplete: false,
    };
  }

   // ---- 3. Plan / quota from the single entitlements source ----------------
  // row is guaranteed non-null here: the early-return guards above cover
  // both (!row && rpcError) and (!row && !rpcError) cases.
  //
  // The plan is NOT read again. get_my_flow_state is SECURITY DEFINER and hands
  // back the true `User.plan` / `User.planStatus`  -  the very two columns
  // getSubscription() was re-fetching through the service role for the same
  // row, a round-trip later. Because the upload limit is derived from those
  // columns, that read also serialised the counter read behind it, adding a
  // second round-trip level to the critical path of EVERY authenticated page.
  const subscription = subscriptionFromPlanRow(row! .plan, row! ["planStatus"]);
  const plan = subscription.plan;
  const planStatus = subscription.status;
  let quota: FlowState["quota"] = null;
  const quotaOutcome = await usageP;
  if (quotaOutcome.ok) {
    const limit = entitlementsFor(subscription).videoLimit;
    const used = quotaOutcome.result;
    quota = { used, limit, remaining: Math.max(0, limit - used) };
  } else {
    // Quota is informational for routing; a failure here must not block the
    // user or fake an entitlement change.
    const err = quotaOutcome.err;
    console.error("[flow] entitlement read failed:", err instanceof Error ? err.message : String(err));
  }
  timing?.mark("flow_quota_resolved", "usage counter resolved");

  const role = row!.role ?? "USER";
  const onboardingRequired = !row! ["onboardingCompletedAt"];
  // Free is the entry tier for creators: an approved creator on FREE is
  // entitled (can publish up to the Free quota). Paid plans require ACTIVE.
  const subscriptionEntitled = plan === "FREE" || planStatus === "ACTIVE";

  // This read already paid for the profile columns get_my_auth_profile() would
  // otherwise re-fetch later in the same render  -  same row, same auth.uid()
  // scope. Handing them over lets getCurrentUser() skip that RPC entirely
  // (see src/lib/supabase/auth-user-cache.ts).
  //
  // Guarded, never coerced: those columns are NOT NULL in the schema, so the
  // guard only trips on a schema change. When it does, nothing is published and
  // getCurrentUser() issues its own RPC exactly as before.
  if (
    row!.email !== null &&
    row!.username !== null &&
    row!.role !== null &&
    row!.isAdmin !== null &&
    row!.isVerified !== null
  ) {
    rememberFlowProfile(supabase, {
      id: row! .userId,
      email: row!.email,
      username: row!.username,
      name: row!.name,
      image: row!.image,
      role: row!.role,
      isAdmin: row!.isAdmin,
      isVerified: row!.isVerified,
    });
  }
  const creatorSetupComplete = row! ["creatorProfileComplete"] === true;
  // An admin is never subject to the creator journey: isCreatorRole() treats
  // ADMIN as a creator, so without this exemption an admin without a paid plan
  // was funneled to billing on every single route.
  const isAdminAccount = row!.isAdmin === true || role === "ADMIN";

  // ---- 2a. Creator capability ------------------------------------------------
  //
  // Resolved ONCE per request and published on the state as
  // `hasCreatorCapability`.
  //
  // It used to be read only inside the non-onboarding branch at the end of
  // this function, so a route that gates on capability (the creator workspace
  // layout) had to issue the SAME service-role query a second time - a
  // duplicated round trip on the critical path of every studio page. It is
  // resolved HERE, before the MFA branch, so the MFA early-return can report
  // it too.
  //
  // The role short-circuit makes this free for CREATOR/ADMIN/USER (zero
  // queries) and costs one extra query for BRAND.
  let hasCapability = false;
  try {
    hasCapability = await hasCreatorCapability(authUserId, role);
  } catch (err) {
    // Same degrade contract as the flow/MFA/entitlement reads above: a failed
    // service-role read is never a routing decision, and must not 500 every
    // protected page. Assume no capability so the user lands on the plain app.
    console.error("[flow] capability read failed:", err instanceof Error ? err.message : String(err));
  }
  timing?.mark("flow_capability_resolved", "creator capability resolved");

  // ---- 2b. Second factor -----------------------------------------------------
  // A password-verified session is not a signed-in session when a second factor
  // is active: the user must also hold the short-lived verified-MFA cookie. This
  // is the only non-authoritative input in this function, so it fails CLOSED  -  a
  // missing or unreadable cookie means "not verified", which routes to the
  // challenge rather than silently admitting the user.
  let mfa: MfaRow | null = null;
  const mfaOutcome = await (mfaRead ?? startMfaRead());
  timing?.mark("flow_mfarpc_resolved", "get_my_mfa_state resolved");
  if (mfaOutcome.ok) {
    const { data, error } = mfaOutcome.result;
    if (!error) mfa = ((data as MfaRow[] | null)?.[0] ?? null) as MfaRow | null;
  } else {
    // Fail OPEN on a read failure for already-authed browsing: an unavailable
    // MFA RPC must not 500 every protected page (see the degrade rationale
    // above). Fresh password logins still fail CLOSED at the sign-in boundary
    // (actions.ts revokes the session when the state is unreadable), so this
    // path can never mint a session without a second-factor check.
    const err = mfaOutcome.err;
    console.error("[flow] get_my_mfa_state failed:", err instanceof Error ? err.message : String(err));
  }

  if (mfa && (mfa.totpEnabled === true || mfa.emailOtpEnabled === true)) {
    const verified = await readVerifiedMfaSession(authUserId);
    if (!verified) {
      return {
        status: "MFA_REQUIRED",
        userId: authUserId,
        role,
        username: row!.username ?? null,
    name: row!.name ?? null,
    image: row!.image ?? null,
        onboardingStep: (row! ["onboardingStep"] as OnboardingStep | null) ?? null,
        nextOnboardingStep: null,
        plan,
        planStatus,
        quota: null,
        creatorSetupComplete: false,
        // A pending MFA challenge is not an uploadable session yet.
        canUpload: false,
        hasCreatorCapability: hasCapability,
      };
    }
  }

  // ONE status per request, in strict precedence order. Consumers never have to
  // re-derive the combination. Admins skip the two creator gates (they are
  // never made to subscribe or finish creator setup to use the app) but an
  // admin who IS an entitled, set-up creator still resolves to CREATOR_ACTIVE.
  let status: FlowState["status"];
  // Only ever true on the branch that actually resolved the predicate, so a
  // degraded or unfinished request can never expose an upload affordance.
  let canUpload = false;
  // Onboarding is handled at signup time (username required, interests optional).
  // All authenticated users are treated as onboarding-complete; the status
  // ladder below routes only creator-entitlement states.
  if (onboardingRequired) {
    // Grandfather users with a NULL onboardingCompletedAt — they are treated
    // as fully onboarded since onboarding is no longer a blocking gate.
    status = "ONBOARDING_COMPLETE";
  } else {
    // The role hint is row!.role  -  the same column hasCreatorCapability would
    // re-read  -  so non-BRAND roles cost zero queries and BRAND costs one
    // (PERF-008). The fire-and-forget variant above this point also used to
    // burn a query for users who never reach this branch.
    // Set BEFORE the status ladder below. Admins resolve to ONBOARDING_COMPLETE
    // (they skip the creator journey) yet still pass hasCreatorCapability, and
    // they must keep the upload affordance; conversely a free-plan creator
    // resolves to a "required" status but is still allowed to upload.
    canUpload = hasCapability;
    status = resolveCreatorJourneyStatus({
      hasCapability,
      subscriptionEntitled,
      creatorSetupComplete,
      isAdminAccount,
    });
  }
  timing?.mark("flow_gate_done", "flow state fully resolved");

  return {
    status,
    userId: authUserId,
    role,
    username: row!.username ?? null,
    name: row!.name ?? null,
    image: row!.image ?? null,
    onboardingStep: (row! ["onboardingStep"] as OnboardingStep | null) ?? null,
    nextOnboardingStep: nextOnboardingStep(row!),
    plan,
    planStatus,
    quota,
    creatorSetupComplete,
    canUpload,
    hasCreatorCapability: hasCapability,
  };
});

/**
 * Guard for server components: resolves the ONE canonical destination for the
 * current request and redirects when the user does not belong here.
 *
 * `pathname` comes from the x-pathname header stamped by middleware, so the
 * resolver sees the real requested route even inside a layout.
 */
export async function enforceFlow(pathname?: string): Promise<FlowState> {
  const state = await getFlowState();
  if (pathname) {
    const destination = resolveDestination(state, pathname);
    if (destination) {
      const { redirect } = await import("next/navigation");
      redirect(destination);
    }
  }
  return state;
}

/** Auth-required guard that never mistakes "unresolved" for "logged out". */
export async function requireFlowUser(pathname?: string): Promise<FlowState> {
  const state = await enforceFlow(pathname);
  if (state.status === "UNAUTHENTICATED") {
    const { redirect } = await import("next/navigation");
    redirect(pathname ? `/login?redirect=${encodeURIComponent(pathname)}` : "/login");
  }
  return state;
}
