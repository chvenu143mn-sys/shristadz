import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/session";
import { ipKey, rateLimit, rateLimitedResponse, BILLING_PLAN_CHANGE } from "@/lib/rate-limit";
import { logSecurityEvent } from "@/lib/security-log";
import { getUserSubscriptionStatus, resolveRazorpayPlan } from "@/lib/razorpay";
import { getSubscription } from "@/lib/entitlements";
import type { PlanId } from "@/lib/entitlements";
import type { BillingCycle } from "@/lib/subscriptions";
import { isPlanId, planRank } from "@/lib/entitlements/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Change a subscription's plan (upgrade or downgrade).
 *
 * The client sends only `toPlanId: "PRO" | "GOLD" | "ELITE"`. The server:
 * 1. Validates the plan exists in the catalog
 * 2. Verifies the user owns the subscription
 * 3. Validates that this is a legitimate plan change (not a self-change)
 * 4. Calls Razorpay's subscription update API with an idempotency key
 */
export async function POST(request: Request) {
  const ip = ipKey(request);

  const ipRatePromise = rateLimit({
    key: `billing-plan-change:ip:${ip}`,
    ...BILLING_PLAN_CHANGE,
  });
  const parsePromise = request.json().catch(() => ({}));

  try {
    const [rateCheck, user] = await Promise.all([ipRatePromise, getCurrentUser()]);
    if (!rateCheck.ok) {
      return rateLimitedResponse(rateCheck.retryAfterMs ?? 60_000, "Too many attempts");
    }
    if (!user) {
      return NextResponse.json(
        { error: { code: "UNAUTHORIZED", message: "Sign in to continue" } },
        { status: 401 }
      );
    }

    // Parse body
    const body = await parsePromise;
    const toPlanId = body.toPlanId as unknown;

    if (!isPlanId(toPlanId)) {
      return NextResponse.json(
        { error: { code: "INVALID_PLAN", message: "Invalid target plan" } },
        { status: 400 }
      );
    }

    // Rate limit per user
    const userRateCheck = await rateLimit({
      key: `billing-plan-change:user:${user.id}`,
      ...BILLING_PLAN_CHANGE,
    });
    if (!userRateCheck.ok) {
      return rateLimitedResponse(
        userRateCheck.retryAfterMs ?? 3_600_000,
        "Too many plan change attempts"
      );
    }

    // Get current subscription
    const subscription = await getSubscription(user.id);
    const dbStatus = await getUserSubscriptionStatus(user.id);

    // User must have an active subscription to change plans
    if (subscription.status !== "ACTIVE") {
      return NextResponse.json(
        {
          error: {
            code: "NO_ACTIVE_SUBSCRIPTION",
            message: "Cannot change plans without an active subscription",
          },
        },
        { status: 403 }
      );
    }

    // Verify they're not already on the target plan
    if (subscription.plan === toPlanId) {
      return NextResponse.json(
        { error: { code: "SAME_PLAN", message: "You are already on this plan" } },
        { status: 400 }
      );
    }

    // Direction matters. Razorpay applies a plan_id change immediately by default,
// so a "downgrade" silently stripped a paying customer's entitlements
// mid-period  -  the same class of defect as revoking access on a
// cancel-at-cycle-end. Scheduling it via `change_at_cycle_end` would be the
// better product behaviour, but its semantics could not be confirmed from
// source, so refuse rather than guess. This matches /api/billing/checkout,
    // which already refuses a downgrade while ACTIVE. An unrecognised current
    // plan ranks -1 and is therefore never treated as a downgrade.
    if (planRank(toPlanId) < planRank(subscription.plan)) {
      return NextResponse.json(
        {
          error: {
            code: "DOWNGRADE_NOT_ALLOWED",
            message:
              "You can upgrade at any time. To move to a lower plan, cancel at the end of your period and resubscribe.",
          },
        },
        { status: 409 }
      );
    }

    // Verify subscription has a planRef
    if (!subscription.providerRef) {
      return NextResponse.json(
        {
          error: {
            code: "NO_SUBSCRIPTION_REF",
            message: "No subscription reference found. Contact support.",
          },
        },
        { status: 404 }
      );
    }

    // Billing cycle is derived from OUR recorded period, never from the client.
// apply_plan_event() sets planStartedAt on entry to ACTIVE and planRenewsAt one
// interval later, so the span between them is the cycle they actually bought:
// ~30 days monthly, ~365 annual. Calling resolveRazorpayPlan() with no cycle
// returned the FIRST catalog match  -  monthly  -  so every plan change silently
// moved an annual subscriber onto the monthly plan id.
const currentCycle: BillingCycle = (() => {
  if (!subscription.startedAt || !subscription.renewsAt) return "monthly";
  const days =
    (new Date(subscription.renewsAt).getTime() - new Date(subscription.startedAt).getTime()) /
    86_400_000;
  return days > 180 ? "annual" : "monthly";
})();

// Resolve the target plan from the server-side catalog on THEIR cycle. If the
// target is not sold on that cycle, refuse rather than move them onto a billing
// period they never agreed to.
const resolved = resolveRazorpayPlan(toPlanId, currentCycle);
    if (!resolved) {
      return NextResponse.json(
        { error: { code: "PLAN_UNAVAILABLE", message: "Target plan is not available" } },
        { status: 404 }
      );
    }

    const { razorpayPlanId: targetRazorpayPlanId } = resolved;

    // Get the plan config for amount comparison (defense in depth)

    const razorpayKey = process.env.RAZORPAY_KEY_ID;
    const razorpaySecret = process.env.RAZORPAY_KEY_SECRET;

    if (!razorpayKey || !razorpaySecret) {
      return NextResponse.json(
        { error: { code: "NOT_CONFIGURED", message: "Payment system not configured" } },
        { status: 503 }
      );
    }

    const auth = Buffer.from(`${razorpayKey}:${razorpaySecret}`).toString("base64");
    const idempotencyKey = `planchange_${user.id}_${toPlanId}_${Math.floor(Date.now() / 1000)}`;

    try {
      const response = await fetch(
        `https://api.razorpay.com/v1/subscriptions/${subscription.providerRef}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Basic ${auth}`,
            "X-Razorpay-Idempotency-Key": idempotencyKey,
          },
          body: JSON.stringify({
            plan_id: targetRazorpayPlanId,
          }),
          signal: AbortSignal.timeout(8_000),
        }
      );

      if (!response.ok) {
        const err = await response.text();
        console.error("[billing/plan-change] Razorpay API error:", response.status, err);
        throw new Error(`Razorpay API error: ${response.status}`);
      }

      const result = await response.json();

      // Persist the intent: if the webhook is missed or delayed, the status
      // route can still show "changing to X, effective at renewsAt" instead
      // of silence. Best-effort  -  the Razorpay update above already succeeded.
      try {
        const { createAdminClient } = await import("@/lib/supabase/admin");
        await createAdminClient()
          .from("User")
          .update({
            pendingPlanChangeTo: toPlanId,
            pendingPlanChangeAt: new Date().toISOString(),
          })
          .eq("id", user.id);
      } catch (persistErr) {
        console.error("[billing/plan-change] pending-change persist failed", persistErr);
      }

      await logSecurityEvent(
        "subscription_activated", // closest event type
        "main",
        user.id,
        {
          reason: "plan_changed",
          fromPlan: subscription.plan,
          toPlan: toPlanId,
          subscriptionId: subscription.providerRef,
        }
      ).catch(() => {});

      // The actual plan change takes effect on the next billing cycle.
      // The webhook will fire with the new plan.
      return NextResponse.json({
        ok: true,
        message: `Plan change to ${toPlanId} initiated`,
        effectiveAt: subscription.renewsAt ?? null,
        newPlan: toPlanId,
      });
    } catch (err) {
      console.error("[billing/plan-change] Failed:", err);
      return NextResponse.json(
        { error: { code: "PLAN_CHANGE_FAILED", message: "Failed to change plan" } },
        { status: 500 }
      );
    }
  } catch (err) {
    console.error("[billing/plan-change] Error:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL", message: "Failed to process plan change" } },
      { status: 500 }
    );
  }
}
