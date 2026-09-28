import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { PlanId, PlanStatus } from "@/lib/entitlements";
import { INTRO_OFFERS } from "@/lib/plan-presentation";

/**
 * Razorpay subscription plumbing (server-only).
 *
 * SECURITY RULES enforced here:
 *  - Plan ids, amounts and currency come from THIS catalog, never from a
 *    request body or a webhook payload. A webhook that reports an amount we
 *    did not configure is rejected, not trusted.
 *  - The plan a payment grants is derived from the configured Razorpay plan id,
 *    never from client-supplied metadata.
 *  - Activation only ever happens through apply_plan_event(), which validates
 *    the state transition and writes the audit row in one transaction.
 */

export type BillingCycle = "monthly" | "annual";

export type RazorpayPlanConfig = {
  /** Our plan this Razorpay plan grants. */
  plan: PlanId;
  /** Expected charge in paise. Must match the webhook or we reject. */
  amountPaise: number;
  /**
   * Optional first-cycle price in paise, for plans sold at an introductory
   * price (the ₹99 launch) that renew at `amountPaise` (₹399). The webhook
   * accepts ONLY these two configured amounts — never a client-chosen value.
   */
  introAmountPaise?: number;
  currency: string;
  /** Billing cycle for this plan variant. */
  cycle: BillingCycle;
};

/**
 * Server-side allowlist of purchasable plans.
 *
 * Plan ids are read from env because they are created in the Razorpay
 * dashboard. If an env var is unset the plan is simply not purchasable —
 * we never fall back to a guess.
 */
export function razorpayPlanCatalog(): Record<string, RazorpayPlanConfig> {
  const catalog: Record<string, RazorpayPlanConfig> = {};

  const silver = process.env.RAZORPAY_PLAN_SILVER_MONTHLY;
  if (silver)
    catalog[silver] = {
      plan: "PRO",
      amountPaise: 39900,
      introAmountPaise: INTRO_OFFERS.PRO?.firstPaise,
      currency: "INR",
      cycle: "monthly",
    };

  const silverAnnual = process.env.RAZORPAY_PLAN_SILVER_ANNUAL;
  if (silverAnnual)
    catalog[silverAnnual] = { plan: "PRO", amountPaise: 399000, currency: "INR", cycle: "annual" };

  const gold = process.env.RAZORPAY_PLAN_GOLD_MONTHLY;
  if (gold)
    catalog[gold] = {
      plan: "GOLD",
      amountPaise: 79900,
      introAmountPaise: INTRO_OFFERS.GOLD?.firstPaise,
      currency: "INR",
      cycle: "monthly",
    };

  const goldAnnual = process.env.RAZORPAY_PLAN_GOLD_ANNUAL;
  if (goldAnnual)
    catalog[goldAnnual] = { plan: "GOLD", amountPaise: 799000, currency: "INR", cycle: "annual" };

  return catalog;
}

export function isPurchasablePlan(razorpayPlanId: unknown): boolean {
  return typeof razorpayPlanId === "string" && razorpayPlanId in razorpayPlanCatalog();
}

export function configForPlan(razorpayPlanId: string): RazorpayPlanConfig | null {
  return razorpayPlanCatalog()[razorpayPlanId] ?? null;
}

export type PlanEventInput = {
  userId: string;
  event:
    | "ACTIVATED"
    | "RENEWED"
    | "PAST_DUE"
    | "CANCELLED"
    | "EXPIRED"
    | "REFUNDED"
    | "CHARGEBACK"
    | "MANUAL_GRANT"
    | "MANUAL_REVOKE"
    | "PLAN_CHANGED";
  toPlan?: PlanId | null;
  toStatus?: PlanStatus | null;
  reason?: string | null;
  actor?: string | null;
  providerRef?: string | null;
  meta?: Record<string, unknown>;
};

/**
 * Apply a validated plan transition. Thin wrapper over the SQL function so
 * every write path goes through the same validated, audited transaction.
 */
export async function applyPlanEvent(input: PlanEventInput): Promise<void> {
  const admin = createAdminClient();
  const { error } = await admin.rpc("apply_plan_event", {
    p_user_id: input.userId,
    p_event: input.event,
    p_to_plan: input.toPlan ?? null,
    p_to_status: input.toStatus ?? null,
    p_reason: input.reason ?? null,
    p_actor: input.actor ?? null,
    p_provider_ref: input.providerRef ?? null,
    p_meta: input.meta ?? {},
  });
  if (error) throw error;
}

/**
 * Claim a provider event id for idempotent processing.
 *
 * Returns true when this call is the FIRST to see the event (process it), and
 * false when it is a redelivery (skip all business effects). The unique index
 * on (source, provider_event_id) makes this atomic, so concurrent duplicate
 * deliveries cannot both proceed.
 */
export async function claimProviderEvent(
  source: string,
  providerEventId: string,
  payload: unknown
): Promise<boolean> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("webhook_events")
    .insert({
      source,
      provider_event_id: providerEventId,
      payload: payload as Record<string, unknown>,
      resolved: false,
    })
    .select("id");

  if (error) {
    // 23505 = unique_violation -> already processed.
    if ((error as { code?: string }).code === "23505") return false;
    throw error;
  }
  return Array.isArray(data) && data.length > 0;
}

/** Mark a claimed event resolved (or record why it failed). */
export async function settleProviderEvent(
  source: string,
  providerEventId: string,
  errorMessage?: string
): Promise<void> {
  const admin = createAdminClient();
  await admin
    .from("webhook_events")
    .update({ resolved: !errorMessage, error_message: errorMessage ?? null })
    .eq("source", source)
    .eq("provider_event_id", providerEventId);
}

/** Resolve the local user for a provider subscription id (reconciliation). */
export async function findUserByPlanRef(
  providerRef: string
): Promise<{ userId: string; plan: string; status: string } | null> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("find_user_by_plan_ref", {
    p_provider_ref: providerRef,
  });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : null;
  if (!row) return null;
  return { userId: row.user_id, plan: row.plan, status: row.status };
}
