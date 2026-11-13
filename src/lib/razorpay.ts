import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { PlanId } from "@/lib/entitlements";
import { razorpayPlanCatalog, type RazorpayPlanConfig, type BillingCycle } from "@/lib/subscriptions";

export interface RazorpaySubscription {
  id: string;
  status: string;
  short_url: string;
  plan_id: string;
  notes: Record<string, string>;
}

export interface CheckoutResult {
  checkoutUrl: string;
  subscriptionId: string;
  pendingPlanId: PlanId;
}

export interface UserSubscriptionStatus {
  plan: string;
  planStatus: string;
  planRef: string | null;
  pendingSubscriptionId: string | null;
  pendingPlanId: string | null;
  pendingSinceAt: string | null;
}

/**
 * Resolve the user's current subscription row directly from the database.
 * Server-only  -  never trusts client state.
 */
export async function getUserSubscriptionStatus(userId: string): Promise<UserSubscriptionStatus> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("User")
    .select(
      'plan, "planStatus", "planRef", "pendingSubscriptionId", "pendingPlanId", "pendingSinceAt"'
    )
    .eq("id", userId)
    .maybeSingle();

  if (error) throw error;

  return {
    plan: data?.plan ?? "FREE",
    planStatus: data?.["planStatus"] ?? "NONE",
    planRef: data?.planRef ?? null,
    pendingSubscriptionId: data?.pendingSubscriptionId ?? null,
    pendingPlanId: data?.pendingPlanId ?? null,
    pendingSinceAt: data?.pendingSinceAt ?? null,
  };
}

/**
 * Clear pending subscription columns. Called after webhook confirms activation
 * (or when reconciling a stale pending).
 */
export async function clearPendingSubscription(userId: string): Promise<void> {
  const admin = createAdminClient();
  await admin
    .from("User")
    .update({
      pendingSubscriptionId: null,
      pendingPlanId: null,
      pendingSinceAt: null,
    })
    .eq("id", userId);
}

/**
 * Check if a user already has an active or pending subscription that would
 * conflict with a new checkout.
 */
export async function hasActiveOrPendingSubscription(userId: string): Promise<boolean> {
  const status = await getUserSubscriptionStatus(userId);
  if (status.planStatus === "ACTIVE" || status.planStatus === "PAST_DUE") {
    return true;
  }
  if (status.pendingSubscriptionId) {
    // No timestamp means we cannot prove the row is stale, so treat it as a
    // live checkout and keep the duplicate guard. Falling through here would
    // let a partially-written row bypass the guard entirely.
    if (!status.pendingSinceAt) return true;
    // Pending older than 24 hours is stale  -  treat as no pending.
    const pendingAge = Date.now() - new Date(status.pendingSinceAt).getTime();
    return pendingAge < 24 * 60 * 60 * 1000;
  }
  return false;
}

/**
 * Statuses in which a Razorpay subscription can no longer be paid. A pending
 * checkout row pointing at one of these is abandoned rather than in-flight.
 */
const UNPAYABLE_STATUSES = new Set(["cancelled", "completed", "expired", "failed"]);

/**
 * True when a stored pending subscription is no longer payable, meaning a new
 * checkout may safely proceed. Abandoned payment pages never produce a webhook,
 * so without this the pending row would block every retry until it goes stale.
 *
 * Fails CLOSED: if credentials are missing or Razorpay cannot be reached, the
 * pending row is kept and the duplicate-checkout guard still applies.
 */
export async function isPendingSubscriptionUnpayable(subscriptionId: string): Promise<boolean> {
  const key = process.env.RAZORPAY_KEY_ID;
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!key || !secret) return false;

  try {
    const auth = Buffer.from(`${key}:${secret}`).toString("base64");
    const res = await fetch(`https://api.razorpay.com/v1/subscriptions/${subscriptionId}`, {
      headers: { Authorization: `Basic ${auth}` },
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) return false;
    const body = (await res.json()) as { status?: unknown };
    return typeof body.status === "string" && UNPAYABLE_STATUSES.has(body.status);
  } catch {
    return false;
  }
}

/**
 * Stop a subscription at the end of its already-paid billing period. Used when
 * the customer switches to a different plan: the old plan keeps running until
 * its period ends, then stops  -  never a second ongoing charge.
 *
 * Best-effort by design: returns false when credentials are missing, Razorpay
 * rejects the call (already cancelled, expired, …) or the network fails, so
 * callers can log and continue rather than fail an activation.
 */
export async function cancelSubscriptionAtCycleEnd(
  subscriptionId: string,
  opts: { immediate?: boolean } = {}
): Promise<boolean> {
  const key = process.env.RAZORPAY_KEY_ID;
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!key || !secret || !subscriptionId) return false;

  try {
    const auth = Buffer.from(`${key}:${secret}`).toString("base64");
    const res = await fetch(`https://api.razorpay.com/v1/subscriptions/${subscriptionId}/cancel`, {
      method: "POST",
      headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" },
      // `immediate` is for an explicit surrender (accepting an Elite offer): the
      // customer has chosen to give the plan up now, so leaving it billing until
      // period end would charge for something they no longer hold.
      body: JSON.stringify({ cancel_at_cycle_end: !opts.immediate }),
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Resolve the plan id the client requested to the actual Razorpay plan config
 * AND plan_id. The client sends `planId: "PRO"`  -  we look up the Razorpay
 * plan_id from the server-side catalog. This prevents the client from choosing
 * a different Razorpay plan or amount.
 *
 * @param cycle Optional cycle to match ("monthly" or "annual"). If not specified,
 *   matches any cycle (first found).
 */
export function resolveRazorpayPlan(
  planId: PlanId,
  cycle?: BillingCycle
): { config: RazorpayPlanConfig; razorpayPlanId: string } | null {
  const catalog = razorpayPlanCatalog();
  for (const [key, config] of Object.entries(catalog)) {
    if (config.plan === planId && (!cycle || config.cycle === cycle)) {
      return { config, razorpayPlanId: key };
    }
  }
  return null;
}
