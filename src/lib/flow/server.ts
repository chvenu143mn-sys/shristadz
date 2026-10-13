import "server-only";

import { cache } from "react";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { rememberAuthUser } from "@/lib/supabase/auth-user-cache";
import { getRemainingVideoQuota, getSubscription, hasCreatorCapability } from "@/lib/entitlements";
import { readVerifiedMfaSession } from "@/lib/mfa-session";
import {
  INITIAL_FLOW_STATE,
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
  username: string | null;
  role: string | null;
  isAdmin: boolean | null;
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
  return "welcome";
}

export const getFlowState = cache(async function getFlowState(): Promise<FlowState> {
  let supabase: Awaited<ReturnType<typeof createClient>>;
  try {
    supabase = await createClient();
  } catch (err) {
    return authError(`supabase client unavailable: ${err instanceof Error ? err.message : String(err)}`);
  }

  // ---- 1. Authentication (conclusive) -------------------------------------
  let authUserId: string | null = null;
  let authFailed = false;
  try {
    const authResult = await withTimeout(supabase.auth.getUser(), AUTH_TIMEOUT_MS, "auth.getUser");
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

  const flowRead = withTimeout(
    supabase.rpc("get_my_flow_state"),
    STATE_TIMEOUT_MS,
    "get_my_flow_state"
  ).then(
    (result) => ({ ok: true as const, result }),
    (err: unknown) => ({ ok: false as const, err })
  );
  const mfaRead = withTimeout(
    supabase.rpc("get_my_mfa_state"),
    STATE_TIMEOUT_MS,
    "get_my_mfa_state"
  ).then(
    (result) => ({ ok: true as const, result }),
    (err: unknown) => ({ ok: false as const, err })
  );
  // Started without a role hint would cost an extra service-role query; the
  // hint is only known once the flow row resolves, so resolve it there instead
  // (PERF-008). The status block below is the only consumer.
  const entitlementsRead = withTimeout(
    getSubscription(authUserId).then((subscription) =>
      getRemainingVideoQuota(authUserId, subscription).then((remaining) => ({
        subscription,
        remaining,
      }))
    ),
    ENTITLEMENT_TIMEOUT_MS,
    "entitlements"
  ).then(
    (value) => ({ ok: true as const, value }),
    (err: unknown) => ({ ok: false as const, err })
  );

  const flowOutcome = await flowRead;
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
  // This IS a real problem — the user exists in auth but has no profile row yet
  // (e.g. handle_new_user trigger hasn't run). Return a degraded state that
  // lets the app render without crashing downstream.
  if (!row) {
    if (rpcError) {
      // RPC failed (network/schema error) — degrade to a safe browsing state.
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
    // RPC succeeded but no profile row exists yet. User needs onboarding.
    console.error("[flow] profile row missing for authenticated user:", authUserId);
    return {
      ...INITIAL_FLOW_STATE,
      status: "ONBOARDING_REQUIRED" as FlowStatus,
      userId: authUserId,
      role: "USER",
      username: null,
      onboardingStep: null,
      nextOnboardingStep: "welcome",
      plan: "FREE",
      planStatus: "NONE",
      quota: null,
      creatorSetupComplete: false,
    };
  }

   // ---- 3. Plan / quota from the single entitlements source ----------------
  // row is guaranteed non-null here: the early-return guards above cover
  // both (!row && rpcError) and (!row && !rpcError) cases.
  let plan = row! .plan ?? "FREE";
  let planStatus = row! ["planStatus"] ?? "NONE";
  let quota: FlowState["quota"] = null;
  const entitlementsOutcome = await entitlementsRead;
  if (entitlementsOutcome.ok) {
    plan = entitlementsOutcome.value.subscription.plan;
    planStatus = entitlementsOutcome.value.subscription.status;
    quota = entitlementsOutcome.value.remaining;
  } else {
    // Quota is informational for routing; a failure here must not block the
    // user or fake an entitlement change.
    const err = entitlementsOutcome.err;
    console.error("[flow] entitlement read failed:", err instanceof Error ? err.message : String(err));
  }

  const role = row!.role ?? "USER";
  const onboardingRequired = !row! ["onboardingCompletedAt"];
  const subscriptionEntitled = plan !== "FREE" && planStatus === "ACTIVE";
  const creatorSetupComplete = row! ["creatorProfileComplete"] === true;
  // An admin is never subject to the creator journey: isCreatorRole() treats
  // ADMIN as a creator, so without this exemption an admin without a paid plan
  // was funneled to billing on every single route.
  const isAdminAccount = row!.isAdmin === true || role === "ADMIN";

  // ---- 2b. Second factor -----------------------------------------------------
  // A password-verified session is not a signed-in session when a second factor
  // is active: the user must also hold the short-lived verified-MFA cookie. This
  // is the only non-authoritative input in this function, so it fails CLOSED — a
  // missing or unreadable cookie means "not verified", which routes to the
  // challenge rather than silently admitting the user.
  let mfa: MfaRow | null = null;
  const mfaOutcome = await mfaRead;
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
        onboardingStep: (row! ["onboardingStep"] as OnboardingStep | null) ?? null,
        nextOnboardingStep: null,
        plan,
        planStatus,
        quota: null,
        creatorSetupComplete: false,
      };
    }
  }

  // ONE status per request, in strict precedence order. Consumers never have to
  // re-derive the combination. Admins skip the two creator gates (they are
  // never made to subscribe or finish creator setup to use the app) but an
  // admin who IS an entitled, set-up creator still resolves to CREATOR_ACTIVE.
  let status: FlowState["status"];
  if (onboardingRequired) {
    status = "ONBOARDING_REQUIRED";
  } else {
    // The role hint is row!.role — the same column hasCreatorCapability would
    // re-read — so non-BRAND roles cost zero queries and BRAND costs one
    // (PERF-008). The fire-and-forget variant above this point also used to
    // burn a query for users who never reach this branch.
    let hasCapability = false;
    try {
      hasCapability = await hasCreatorCapability(authUserId, role);
    } catch (err) {
      // Same degrade contract as the flow/MFA/entitlement reads above: a failed
      // service-role read is never a routing decision, and must not 500 every
      // protected page. Assume no capability so the user lands on the plain app.
      console.error("[flow] capability read failed:", err instanceof Error ? err.message : String(err));
    }
    if (!hasCapability) status = "ONBOARDING_COMPLETE";
    else if (!subscriptionEntitled) status = isAdminAccount ? "ONBOARDING_COMPLETE" : "CREATOR_SUBSCRIPTION_REQUIRED";
    else if (!creatorSetupComplete) status = isAdminAccount ? "ONBOARDING_COMPLETE" : "CREATOR_SETUP_REQUIRED";
    else status = "CREATOR_ACTIVE";
  }

  return {
    status,
    userId: authUserId,
    role,
    username: row!.username ?? null,
    onboardingStep: (row! ["onboardingStep"] as OnboardingStep | null) ?? null,
    nextOnboardingStep: nextOnboardingStep(row!),
    plan,
    planStatus,
    quota,
    creatorSetupComplete,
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
