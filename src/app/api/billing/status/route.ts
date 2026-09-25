import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/session";
import { ipKey, rateLimit, rateLimitedResponse, BILLING_STATUS } from "@/lib/rate-limit";
import { getUserSubscriptionStatus, clearPendingSubscription } from "@/lib/razorpay";
import { getSubscription, entitlementsFor, getRemainingVideoQuota } from "@/lib/entitlements";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Fetch the current subscription status for the authenticated user.
 * All data is derived from the database — the client cannot influence it.
 */
export async function GET(request: Request) {
  const ip = ipKey(request);

  const rateCheck = await rateLimit({
    key: `billing-status:ip:${ip}`,
    ...BILLING_STATUS,
  });
  if (!rateCheck.ok) {
    return rateLimitedResponse(rateCheck.retryAfterMs ?? 60_000, "Too many status requests");
  }

  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json(
        { error: { code: "UNAUTHORIZED", message: "Sign in to continue" } },
        { status: 401 }
      );
    }

    const [subscription, quota] = await Promise.all([
      getSubscription(user.id),
      getRemainingVideoQuota(user.id),
    ]);

    const entitlements = entitlementsFor(subscription);

    // Pending-checkout state decorates this payload (and drives stale cleanup);
    // plan + quota are the load-bearing parts. If the pending columns cannot be
    // read, report "no pending checkout" rather than 500ing the whole status.
    let pendingCheckout: { planId: string | null; since: string | null } | null = null;
    try {
      const dbStatus = await getUserSubscriptionStatus(user.id);

      // Clean up stale pending subscriptions (>24h old) so the user can retry checkout
      if (dbStatus.pendingSubscriptionId && dbStatus.pendingSinceAt) {
        const pendingAge = Date.now() - new Date(dbStatus.pendingSinceAt).getTime();
        if (pendingAge > 24 * 60 * 60 * 1000) {
          await clearPendingSubscription(user.id);
        }
      }

      pendingCheckout = dbStatus.pendingSubscriptionId
        ? {
            planId: dbStatus.pendingPlanId,
            since: dbStatus.pendingSinceAt,
          }
        : null;
    } catch (err) {
      console.error(
        "[billing/status] pending-checkout read failed:",
        err instanceof Error ? err.message : String(err)
      );
    }

    return NextResponse.json({
      plan: subscription.plan,
      status: subscription.status,
      startedAt: subscription.startedAt,
      renewsAt: subscription.renewsAt,
      providerRef: subscription.providerRef,
      entitlements: {
        videoLimit: entitlements.videoLimit,
        maxResolution: entitlements.maxResolution,
        analytics: entitlements.analytics,
        priorityModeration: entitlements.priorityModeration,
        verifiedBadge: entitlements.verifiedBadge,
      },
      quota: {
        used: quota.used,
        limit: quota.limit,
        remaining: quota.remaining,
      },
      pendingCheckout,
    });
  } catch (err) {
    console.error("[billing/status] Error:", err);
    return NextResponse.json(
      { error: { code: "INTERNAL", message: "Failed to fetch subscription status" } },
      { status: 500 }
    );
  }
}
