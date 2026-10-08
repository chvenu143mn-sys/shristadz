import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/session";
import { ipKey, rateLimit, rateLimitedResponse, BILLING_PLAN_CHANGE } from "@/lib/rate-limit";
import { logSecurityEvent } from "@/lib/security-log";
import { getUserSubscriptionStatus, resolveRazorpayPlan } from "@/lib/razorpay";
import { getSubscription } from "@/lib/entitlements";
import type { PlanId } from "@/lib/entitlements";
import { isPlanId } from "@/lib/entitlements/types";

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

    // Resolve the target plan from the server-side catalog
    const resolved = resolveRazorpayPlan(toPlanId);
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
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Basic ${auth}`,
            "X-Razorpay-Idempotency-Key": idempotencyKey,
          },
          body: JSON.stringify({
            plan_id: targetRazorpayPlanId,
            notes: {
              getnayi_user_id: user.id,
              getnayi_plan_change: `${subscription.plan}_to_${toPlanId}`,
            },
          }),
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
      // of silence. Best-effort — the Razorpay update above already succeeded.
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
