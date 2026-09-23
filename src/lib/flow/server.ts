import "server-only";

import { cache } from "react";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { getRemainingVideoQuota, getSubscription } from "@/lib/entitlements";
import {
  INITIAL_FLOW_STATE,
  isCreatorRole,
  resolveDestination,
  type FlowState,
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
  "onboardingCompletedAt": string | null;
  "onboardingStep": string | null;
  plan: string | null;
  "planStatus": string | null;
  "applicationStatus": string | null;
  "creatorProfileComplete": boolean | null;
};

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
    const { data, error } = await withTimeout(supabase.auth.getUser(), AUTH_TIMEOUT_MS, "auth.getUser");
    if (error) authFailed = true;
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
      const { data } = await withTimeout(supabase.auth.refreshSession(), AUTH_TIMEOUT_MS, "auth.refreshSession");
      authUserId = data?.user?.id ?? null;
    } catch (err) {
      console.error("[flow] refreshSession failed:", err instanceof Error ? err.message : String(err));
      authUserId = null;
    }
    if (!authUserId) return { ...INITIAL_FLOW_STATE, status: "UNAUTHENTICATED" };
  }

  if (!authUserId) return { ...INITIAL_FLOW_STATE, status: "UNAUTHENTICATED" };

  // ---- 2. Authoritative flow row ------------------------------------------
  let row: FlowRow | null = null;
  try {
    const { data, error } = await withTimeout(
      supabase.rpc("get_my_flow_state"),
      STATE_TIMEOUT_MS,
      "get_my_flow_state"
    );
    if (error) return authError(`get_my_flow_state: ${error.message}`);
    row = ((data as FlowRow[] | null)?.[0] ?? null) as FlowRow | null;
  } catch (err) {
    return authError(err instanceof Error ? err.message : String(err));
  }

  // Authenticated but the profile row is unreadable/missing: this is NOT a
  // logout. Surfacing it as AUTH_ERROR lets the boot UI offer retry instead of
  // bouncing the user to a login page they do not need.
  if (!row) return authError("profile row missing for authenticated user");

  // ---- 3. Plan / quota from the single entitlements source ----------------
  let plan = row.plan ?? "FREE";
  let planStatus = row["planStatus"] ?? "NONE";
  let quota: FlowState["quota"] = null;
  try {
    const [subscription, remaining] = await withTimeout(
      Promise.all([getSubscription(authUserId), getRemainingVideoQuota(authUserId)]),
      ENTITLEMENT_TIMEOUT_MS,
      "entitlements"
    );
    plan = subscription.plan;
    planStatus = subscription.status;
    quota = remaining;
  } catch (err) {
    // Quota is informational for routing; a failure here must not block the
    // user or fake an entitlement change.
    console.error("[flow] entitlement read failed:", err instanceof Error ? err.message : String(err));
  }

  const role = row.role ?? "USER";
  const onboardingRequired = !row["onboardingCompletedAt"];
  const subscriptionEntitled = plan !== "FREE" && planStatus === "ACTIVE";
  const creatorSetupComplete = row["creatorProfileComplete"] === true;

  // ONE status per request, in strict precedence order. Consumers never have to
  // re-derive the combination.
  let status: FlowState["status"];
  if (onboardingRequired) status = "ONBOARDING_REQUIRED";
  else if (!isCreatorRole(role)) status = "ONBOARDING_COMPLETE";
  else if (!subscriptionEntitled) status = "CREATOR_SUBSCRIPTION_REQUIRED";
  else if (!creatorSetupComplete) status = "CREATOR_SETUP_REQUIRED";
  else status = "CREATOR_ACTIVE";

  return {
    status,
    userId: authUserId,
    role,
    username: row.username ?? null,
    onboardingStep: (row["onboardingStep"] as OnboardingStep | null) ?? null,
    nextOnboardingStep: nextOnboardingStep(row),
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
