import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/session";
import { ipKey, rateLimit, rateLimitedResponse, BILLING_CHECKOUT } from "@/lib/rate-limit";
import { logSecurityEvent } from "@/lib/security-log";
import {
  getUserSubscriptionStatus,
  hasActiveOrPendingSubscription,
  resolveRazorpayPlan,
  type CheckoutResult,
} from "@/lib/razorpay";
import { createAdminClient } from "@/lib/supabase/admin";
import type { PlanId } from "@/lib/entitlements";
import { isPlanId } from "@/lib/entitlements/types";
import type { BillingCycle } from "@/lib/subscriptions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Server-side Razorpay subscription checkout initiation.
 *
 * The client sends only `planId` ("PRO" or "ELITE"). The server resolves the
 * actual Razorpay plan_id and amount from the server-side catalog, so the
 * client cannot influence the price or swap in a different plan.
 */

/**
 * Fallback: use Subscription Link URLs if API credentials aren't configured.
 */
function getSubscriptionLink(planId: PlanId): string | null {
  switch (planId) {
    case "PRO":
      return process.env.RAZORPAY_LINK_PRO ?? null;
    case "ELITE":
      return process.env.RAZORPAY_LINK_ELITE ?? null;
    default:
      return null;
  }
}

/**
 * Create a subscription via the Razorpay Subscriptions API.
 * Stores the pending subscription id on the User row for duplicate detection.
 */
async function createRazorpaySubscription(
  planId: PlanId,
  userId: string,
  idempotencyKey: string,
  cycle: BillingCycle
): Promise<CheckoutResult> {
  const resolved = resolveRazorpayPlan(planId, cycle);
  if (!resolved) {
    throw new Error(`Plan ${planId} (${cycle}) has no configured Razorpay plan`);
  }

  const { razorpayPlanId } = resolved;

  const razorpayKey = process.env.RAZORPAY_KEY_ID;
  const razorpaySecret = process.env.RAZORPAY_KEY_SECRET;

  if (!razorpayKey || !razorpaySecret) {
    throw new Error("Razorpay API credentials not configured");
  }

  // Basic auth: api_key: as username, empty password
  const auth = Buffer.from(`${razorpayKey}:${razorpaySecret}`).toString("base64");

  const subscriptionPayload = {
    plan_id: razorpayPlanId,
    total_count: 0, // 0 = recurring until cancelled
    customer_details: {
      name: "Getnayi Creator",
    },
    notes: {
      getnayi_user_id: userId,
      getnayi_plan: planId,
      getnayi_checkout_id: idempotencyKey,
    },
    notify: true,
  };

  const response = await fetch("https://api.razorpay.in/v1/subscriptions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Basic ${auth}`,
      "X-Razorpay-Idempotency-Key": idempotencyKey,
    },
    body: JSON.stringify(subscriptionPayload),
  });

  if (!response.ok) {
    const err = await response.text();
    console.error("[billing/checkout] Razorpay API error:", response.status, err);
    throw new Error(`Razorpay API error: ${response.status}`);
  }

  const sub = await response.json();

  // Store the pending subscription so we can detect duplicates
  const admin = createAdminClient();
  await admin
    .from("User")
    .update({
      pendingSubscriptionId: sub.id,
      pendingPlanId: planId,
      pendingSinceAt: new Date().toISOString(),
    })
    .eq("id", userId);

  return {
    checkoutUrl: sub.short_url,
    subscriptionId: sub.id,
    pendingPlanId: planId,
  };
}

export async function POST(request: Request) {
  const ip = ipKey(request);

  // Rate limit per IP + per user (checked together up front, applied per-user after auth)
  const rateCheck = await rateLimit({
    key: `billing-checkout:ip:${ip}`,
    ...BILLING_CHECKOUT,
  });
  if (!rateCheck.ok) {
    return rateLimitedResponse(rateCheck.retryAfterMs ?? 60_000, "Too many checkout attempts");
  }

  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: { code: "UNAUTHORIZED", message: "Sign in to continue" } },
        { status: 401 }
      );
    }

    // Per-user rate limit (in addition to IP-based)
    const userRateCheck = await rateLimit({
      key: `billing-checkout:user:${user.id}`,
      ...BILLING_CHECKOUT,
    });
    if (!userRateCheck.ok) {
      return rateLimitedResponse(userRateCheck.retryAfterMs ?? 60_000, "Too many checkout attempts");
    }

    // Parse body
    const body = await request.json().catch(() => ({}));
    const planId = body.planId as unknown;

    // Validate planId — must be a real plan from our enum
    if (!isPlanId(planId)) {
      return NextResponse.json(
        { error: { code: "INVALID_PLAN", message: "Invalid plan selection" } },
        { status: 400 }
      );
    }

    // Validate cycle if provided (default: monthly)
    const cycle = (body.cycle as unknown) === "annual" ? "annual" : "monthly";

    // Resolve plan from server-side catalog (never trust client amount/plan_id)
    const resolved = resolveRazorpayPlan(planId, cycle);
    if (!resolved) {
      return NextResponse.json(
        { error: { code: "PLAN_UNAVAILABLE", message: "This plan is not available for purchase" } },
        { status: 404 }
      );
    }

    // Check for existing subscription (prevent duplicates)
    const existing = await getUserSubscriptionStatus(user.id);
    if (existing.planStatus === "ACTIVE" && existing.plan === planId) {
      return NextResponse.json(
        { error: { code: "ALREADY_SUBSCRIBED", message: "You are already on this plan" } },
        { status: 409 }
      );
    }

    // Check for pending checkout (race condition defense)
    const hasPending = await hasActiveOrPendingSubscription(user.id);
    if (hasPending) {
      await logSecurityEvent(
        "subscription_activated",
        "main",
        user.id,
        { reason: "checkout_blocked_existing_subscription", planId }
      ).catch(() => {});

      return NextResponse.json(
        {
          error: {
            code: "CHECKOUT_IN_PROGRESS",
            message: "A subscription is already being set up. Please wait for confirmation.",
          },
        },
        { status: 409 }
      );
    }

    // Try server-side subscription creation if Razorpay API credentials are available
    const razorpayKey = process.env.RAZORPAY_KEY_ID;
    const razorpaySecret = process.env.RAZORPAY_KEY_SECRET;

    let checkoutUrl: string;
    let subscriptionId: string | undefined;

    if (razorpayKey && razorpaySecret) {
      // Server-side checkout initiation with idempotency key
      const idempotencyKey = `sub_${user.id}_${planId}_${cycle}_${Math.floor(Date.now() / 1000)}`;

      try {
        const result = await createRazorpaySubscription(planId, user.id, idempotencyKey, cycle);
        checkoutUrl = result.checkoutUrl;
        subscriptionId = result.subscriptionId;
      } catch (subErr) {
        // Fall back to Subscription Link on API failure
        console.warn("[billing/checkout] API creation failed, falling back to link:", subErr);
        const link = getSubscriptionLink(planId);
        if (!link) {
          throw subErr;
        }
        checkoutUrl = link;
      }
    } else {
      // Fallback to Subscription Link URLs (the existing approach)
      const link = getSubscriptionLink(planId);
      if (!link) {
        return NextResponse.json(
          { error: { code: "PLAN_UNAVAILABLE", message: "This plan is not available for purchase" } },
          { status: 404 }
        );
      }
      checkoutUrl = link;
    }

    return NextResponse.json({
      checkoutUrl,
      ...(subscriptionId ? { subscriptionId } : {}),
      pendingPlanId: planId,
    });
  } catch (err) {
    console.error("[billing/checkout] Error:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL", message: "Failed to create checkout" } },
      { status: 500 }
    );
  }
}
