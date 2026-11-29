import { NextResponse } from "next/server";
import { jsonError } from "@/lib/http";
import { getCurrentUser } from "@/lib/session";
import { ipKey, rateLimit, rateLimitedResponse, BILLING_CANCEL } from "@/lib/rate-limit";
import { logSecurityEvent } from "@/lib/security-log";
import { getSubscription } from "@/lib/entitlements";
import { asRecord } from "@/lib/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Cancel a subscription via Razorpay API.
 *
 * The cancellation is:
 * 1. Authenticated (user must be signed in)
 * 2. Authorized (user must own the subscription  -  verified by planRef)
 * 3. Rate-limited (5/hour per user)
 * 4. Idempotent (Razorpay idempotency key  -  cancelling an already-cancelled sub is a no-op)
 */
export async function POST(request: Request) {
  const ip = ipKey(request);

  const ipRatePromise = rateLimit({
    key: `billing-cancel:ip:${ip}`,
    ...BILLING_CANCEL,
  });
  const parsePromise = request.json().catch(() => ({}));

  try {
    const [rateCheck, user] = await Promise.all([ipRatePromise, getCurrentUser()]);
    if (!rateCheck.ok) {
      return rateLimitedResponse(rateCheck.retryAfterMs ?? 60_000, "Too many attempts");
    }
    if (!user) {
      return jsonError("Sign in to continue", 401, "UNAUTHORIZED");
    }

    // Parse body  -  cancelAtPeriodEnd defaults to true (industry standard)
    // Rate limit per user runs in parallel with the parse.
    const [rawBody, userRateCheck] = await Promise.all([
      parsePromise,
      rateLimit({
        key: `billing-cancel:user:${user.id}`,
        ...BILLING_CANCEL,
      }),
    ]);
    if (!userRateCheck.ok) {
      return rateLimitedResponse(
        userRateCheck.retryAfterMs ?? 3_600_000,
        "Too many cancellation attempts"
      );
    }
    // An absent body is the documented default (cancel at period end). A body
    // that parsed to something other than an object - `null`, an array, a bare
    // scalar - used to reach `body.cancelAtPeriodEnd` and throw, turning a bad
    // request into a 500. It is caller input, so it is a 400.
    const body = asRecord(rawBody);
    if (!body) {
      return jsonError("Invalid body", 400, "INVALID_BODY");
    }
    const cancelAtPeriodEnd = "cancelAtPeriodEnd" in body ? body.cancelAtPeriodEnd : true;
    if (typeof cancelAtPeriodEnd !== "boolean") {
      return jsonError("cancelAtPeriodEnd must be a boolean", 400, "INVALID_BODY");
    }

    // Fetch current subscription status
    const subscription = await getSubscription(user.id);

    // User must have an active subscription
    if (subscription.status !== "ACTIVE" && subscription.status !== "PAST_DUE") {
      return jsonError("You do not have an active subscription to cancel", 404, "NO_ACTIVE_SUBSCRIPTION");
    }

    // Verify ownership via planRef
    if (!subscription.providerRef) {
      return jsonError("No subscription reference found. Contact support.", 404, "NO_SUBSCRIPTION_REF");
    }

    // Idempotency: the key is stable for a given subscription + cancel mode so
    // a double-click, a retry after a timeout, or a replayed request all collapse
    // into ONE Razorpay operation (Razorpay dedupes on the key for 24h). It used
    // to embed epoch seconds, so two calls a second apart produced two different
    // keys and the second was treated as new work. Razorpay subscriptions cannot
    // be un-cancelled, so a stable key never blocks a legitimate retry.
    const idempotencyKey = `cancel_${subscription.providerRef}_${
      cancelAtPeriodEnd ? "cycle_end" : "immediate"
    }`;

    const razorpayKey = process.env.RAZORPAY_KEY_ID;
    const razorpaySecret = process.env.RAZORPAY_KEY_SECRET;

    if (!razorpayKey || !razorpaySecret) {
      return jsonError("Payment system not configured", 503, "NOT_CONFIGURED");
    }

    const auth = Buffer.from(`${razorpayKey}:${razorpaySecret}`).toString("base64");
    const queryParam = cancelAtPeriodEnd ? "?cancel_at_cycle_end=1" : "?cancel_at_cycle_end=0";

    try {
      const response = await fetch(
        `https://api.razorpay.com/v1/subscriptions/${subscription.providerRef}/cancel${queryParam}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Basic ${auth}`,
            "X-Razorpay-Idempotency-Key": idempotencyKey,
          },
          signal: AbortSignal.timeout(8_000),
        }
      );

      if (!response.ok) {
        const err = await response.text();
        console.error("[billing/cancel] Razorpay API error:", response.status, err);

        if (response.status === 400) {
          // Already cancelled  -  treat as success
          return NextResponse.json({
            ok: true,
            message: "Subscription is already cancelled",
            effectiveAt: subscription.renewsAt ?? null,
          });
        }

        throw new Error(`Razorpay API error: ${response.status}`);
      }

      const result = await response.json();

      await logSecurityEvent(
        // Was "subscription_activated" with a comment calling it the "closest
        // event type", which made every cancellation show up in activation
        // queries  -  the exact opposite of what happened.
        "subscription_cancelled",
        "main",
        user.id,
        {
          reason: "user_cancelled",
          cancelAtPeriodEnd,
          subscriptionId: subscription.providerRef,
        }
      ).catch(() => {});

      // Calculate effective date
      const effectiveAt = cancelAtPeriodEnd
        ? subscription.renewsAt ?? null
        : new Date().toISOString();

      return NextResponse.json({
        ok: true,
        message: cancelAtPeriodEnd
          ? "Subscription will be cancelled at the end of the current billing period"
          : "Subscription has been cancelled immediately",
        effectiveAt,
      });
    } catch (err) {
      console.error("[billing/cancel] Failed:", err);
      return jsonError("Failed to cancel subscription", 500, "CANCEL_FAILED");
    }
  } catch (err) {
    console.error("[billing/cancel] Error:", err);
    return jsonError("Failed to process cancellation", 500, "INTERNAL");
  }
}
