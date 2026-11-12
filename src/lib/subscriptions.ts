import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Json } from "@/types/database.types";
import type { PlanId, PlanStatus } from "@/lib/entitlements";
import { INTRO_OFFERS, STANDARD_ANNUAL_PRICE_PAISE, STANDARD_PRICE_PAISE } from "@/lib/plan-presentation";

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
   * accepts ONLY these two configured amounts  -  never a client-chosen value.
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
 * dashboard. If an env var is unset the plan is simply not purchasable  - 
 * we never fall back to a guess.
 */
export function razorpayPlanCatalog(): Record<string, RazorpayPlanConfig> {
  const catalog: Record<string, RazorpayPlanConfig> = {};

  const silver = process.env.RAZORPAY_PLAN_SILVER_MONTHLY;
  if (silver)
    catalog[silver] = {
      plan: "PRO",
      amountPaise: STANDARD_PRICE_PAISE.PRO!,
      introAmountPaise: INTRO_OFFERS.PRO?.firstPaise,
      currency: "INR",
      cycle: "monthly",
    };

  const silverAnnual = process.env.RAZORPAY_PLAN_SILVER_ANNUAL;
  if (silverAnnual)
    catalog[silverAnnual] = {
      plan: "PRO",
      amountPaise: STANDARD_ANNUAL_PRICE_PAISE.PRO!,
      currency: "INR",
      cycle: "annual",
    };

  const gold = process.env.RAZORPAY_PLAN_GOLD_MONTHLY;
  if (gold)
    catalog[gold] = {
      plan: "GOLD",
      amountPaise: STANDARD_PRICE_PAISE.GOLD!,
      introAmountPaise: INTRO_OFFERS.GOLD?.firstPaise,
      currency: "INR",
      cycle: "monthly",
    };

  const goldAnnual = process.env.RAZORPAY_PLAN_GOLD_ANNUAL;
  if (goldAnnual)
    catalog[goldAnnual] = {
      plan: "GOLD",
      amountPaise: STANDARD_ANNUAL_PRICE_PAISE.GOLD!,
      currency: "INR",
      cycle: "annual",
    };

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
    p_to_plan: input.toPlan ?? undefined,
    p_to_status: input.toStatus ?? undefined,
    p_reason: input.reason ?? undefined,
    p_actor: input.actor ?? undefined,
    p_provider_ref: input.providerRef ?? undefined,
    p_meta: (input.meta ?? {}) as Json,
  });
  if (error) throw error;
}

/**
 * Apply a validated plan transition WITH atomic pending state clearing.
 * 
 * This is an atomic version of applyPlanEvent() that also clears pending
 * subscription columns in the SAME transaction. Use this in webhook handlers
 * where you need to ensure pending state is cleared if the subscription
 * event succeeds.
 * 
 * SECURITY: This function MUST be called from server-side code only (via
 * service_role). The SQL function is granted only to service_role.
 */
export async function applySubscriptionEventWithPendingClear(input: PlanEventInput): Promise<null> {
  const admin = createAdminClient();
  const { error } = await admin.rpc("apply_subscription_event_with_pending_clear", {
    p_user_id: input.userId,
    p_event: input.event,
    p_to_plan: input.toPlan ?? undefined,
    p_to_status: input.toStatus ?? undefined,
    p_reason: input.reason ?? undefined,
    p_actor: input.actor ?? undefined,
    p_provider_ref: input.providerRef ?? undefined,
    p_meta: (input.meta ?? {}) as Json,
  });
  if (error) throw error;
  return null;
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
      payload: payload as NonNullable<Json>,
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

/**
 * Resolve the local user for a provider subscription id that is not bound yet  - 
 * i.e. the FIRST activation.
 *
 * findUserByPlanRef() cannot resolve a first activation: `planRef` is written by
 * apply_plan_event(), so it is still NULL while the event that would create it is
 * being processed. The binding that DOES exist at that moment is the pending
 * checkout row written by /api/billing/checkout when it created the Razorpay
 * subscription.
 *
 * Safe to trust as an ownership binding: pendingSubscriptionId is written only by
 * our own service-role routes, and "User" has no UPDATE policy for the
 * authenticated role, so a customer cannot point it at someone else's
 * subscription. This is the same guarantee /api/billing/verify relies on, and it
 * is why provider-side notes remain untrusted for resolution.
 */
export async function findUserByPendingSubscriptionId(
  providerRef: string
): Promise<{ userId: string } | null> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("User")
    .select("id")
    .eq("pendingSubscriptionId", providerRef)
    .maybeSingle();
  if (error) throw error;
  const id = (data as { id?: unknown } | null)?.id;
  return typeof id === "string" && id ? { userId: id } : null;
}
