import { NextResponse } from "next/server";
import { jsonError } from "@/lib/http";
import { getCurrentUser } from "@/lib/session";
import { ipKey, rateLimit, rateLimitedResponse, BILLING_STATUS } from "@/lib/rate-limit";
import { getUserSubscriptionStatus, isPendingCheckoutStale } from "@/lib/razorpay";
import { getSubscription, entitlementsFor, getRemainingVideoQuota } from "@/lib/entitlements";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Fetch the current subscription status for the authenticated user.
 * All data is derived from the database  -  the client cannot influence it.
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
      return jsonError("Sign in to continue", 401, "UNAUTHORIZED");
    }

    // getRemainingVideoQuota re-reads the plan row when no subscription is
    // passed, so pass the one already resolved here (PERF-003).
    const subscription = await getSubscription(user.id);
    const quota = await getRemainingVideoQuota(user.id, subscription);

    const entitlements = entitlementsFor(subscription);

    // Pending-checkout state decorates this payload (and drives stale cleanup);
    // plan + quota are the load-bearing parts. If the pending columns cannot be
    // read, report "no pending checkout" rather than 500ing the whole status.
    let pendingCheckout: { planId: string | null; since: string | null } | null = null;
    try {
      const dbStatus = await getUserSubscriptionStatus(user.id);

      // An abandoned checkout never fires a webhook, so the row it wrote outlives
      // the payment page. Report "no checkout in progress" once that window has
      // passed (or when the row carries no timestamp at all)  -  this is the
      // "clears itself after 30 minutes" the billing page promises, and the
      // checkout route applies the same rule before refusing a retry.
      //
      // Read-only on purpose: the row is still the webhook's only binding before
      // the first activation, so a GET must not delete it. The daily sweep is
      // what actually reaps abandoned rows.
      const stale = isPendingCheckoutStale(dbStatus.pendingSinceAt);
      pendingCheckout =
        dbStatus.pendingSubscriptionId && !stale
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

    // Pending plan-change intent (written by plan-change route, cleared by the
    // webhook when the new plan takes effect). Stale-clear after 7 days so a
    // missed webhook cannot strand the banner forever. Best-effort: missing
    // columns (migration unapplied) mean "no pending change", never a 500.
    let pendingPlanChange: { toPlan: string; since: string } | null = null;
    try {
      const { createAdminClient } = await import("@/lib/supabase/admin");
      const admin = createAdminClient();
      const { data } = await admin
        .from("User")
        .select("pendingPlanChangeTo, pendingPlanChangeAt")
        .eq("id", user.id)
        .maybeSingle();
      const to = (data as { pendingPlanChangeTo?: unknown } | null)?.pendingPlanChangeTo;
      const at = (data as { pendingPlanChangeAt?: unknown } | null)?.pendingPlanChangeAt;
      if (typeof to === "string" && to && typeof at === "string" && at) {
        if (Date.now() - new Date(at).getTime() > 7 * 24 * 60 * 60 * 1000) {
          await admin
            .from("User")
            .update({ pendingPlanChangeTo: null, pendingPlanChangeAt: null })
            .eq("id", user.id);
        } else {
          pendingPlanChange = { toPlan: to, since: at };
        }
      }
    } catch (err) {
      console.error(
        "[billing/status] pending-plan-change read failed:",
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
      pendingPlanChange,
    });
  } catch (err) {
    console.error("[billing/status] Error:", err);
    return jsonError("Failed to fetch subscription status", 500, "INTERNAL");
  }
}
