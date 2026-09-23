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
 * Server-only — never trusts client state.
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
    // Pending older than 24 hours is stale — treat as no pending.
    if (status.pendingSinceAt) {
      const pendingAge = Date.now() - new Date(status.pendingSinceAt).getTime();
      if (pendingAge < 24 * 60 * 60 * 1000) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Resolve the plan id the client requested to the actual Razorpay plan config
 * AND plan_id. The client sends `planId: "PRO"` — we look up the Razorpay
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
