import { NextResponse } from "next/server";
import { jsonError } from "@/lib/http";
import { getCurrentUser } from "@/lib/session";
import { ipKey, rateLimit, rateLimitedResponse, BILLING_CHECKOUT } from "@/lib/rate-limit";
import { logSecurityEvent } from "@/lib/security-log";
import {
  getUserSubscriptionStatus,
  hasActiveOrPendingSubscription,
  isPendingCheckoutStale,
  isPendingSubscriptionUnpayable,
  clearPendingSubscription,
  resolveRazorpayPlan,
  type CheckoutResult,
} from "@/lib/razorpay";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getServiceLegalRequirements } from "@/lib/legal";
import {
  isMinorAccount,
  GUARDIAN_CONFIRMATION_CODE,
  GUARDIAN_CONFIRMATION_MESSAGE,
} from "@/lib/minor-guard";
import { gateBillingPurchase } from "@/lib/billing-gate";
import type { PlanId } from "@/lib/entitlements";
import { isPlanId, planRank } from "@/lib/entitlements/types";
import type { BillingCycle } from "@/lib/subscriptions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Server-side Razorpay subscription checkout initiation.
 *
 * The client sends only `planId` ("PRO", "GOLD" or "ELITE") and the billing
 * cycle. The server resolves the actual Razorpay plan_id and amount from the
 * server-side catalog, so the client cannot influence the price or swap in a
 * different plan. "ELITE" is invite-only: it never resolves and 404s here.
 */

/**
 * Fallback: use Subscription Link URLs if API credentials aren't configured.
 *
 * Links are cycle-specific via separate env vars per plan+cycle, so an annual
 * checkout never silently falls back to a monthly link. Null when either the
 * link is unconfigured or the cycle is not supported for that plan.
 */
function getSubscriptionLink(planId: PlanId, cycle: BillingCycle): string | null {
  const monthlyLinks: Record<PlanId, string | undefined> = {
    PRO: process.env.RAZORPAY_LINK_PRO_MONTHLY,
    GOLD: process.env.RAZORPAY_LINK_GOLD_MONTHLY,
    ELITE: process.env.RAZORPAY_LINK_ELITE_MONTHLY,
    FREE: undefined,
  };
  const annualLinks: Record<PlanId, string | undefined> = {
    PRO: process.env.RAZORPAY_LINK_PRO_ANNUAL,
    GOLD: process.env.RAZORPAY_LINK_GOLD_ANNUAL,
    ELITE: process.env.RAZORPAY_LINK_ELITE_ANNUAL,
    FREE: undefined,
  };
  const link = cycle === "annual" ? annualLinks[planId] : monthlyLinks[planId];
  if (!link) return null;
  // Validate the link is a trusted HTTPS URL before returning
  try {
    const u = new URL(link);
    if (u.protocol !== "https:") return null;
    return link;
  } catch {
    return null;
  }
}

/**
 * Optional first-cycle discount offer for a plan. Subscription offers can only
 * be created from the Razorpay dashboard (POST /v1/offers returns 405), so this
 * is configuration only: when unset, no offer is attached and the first cycle is
 * charged at the plan's full price. Intro offers are MONTHLY-only  -  the annual
 * price already embeds two months free, and a discounted annual charge would
 * fail catalog amount validation in the webhook/verify paths.
 */
function getPlanOfferId(planId: PlanId, cycle: BillingCycle): string | null {
  if (cycle !== "monthly") return null;
  switch (planId) {
    case "PRO":
      return process.env.RAZORPAY_OFFER_SILVER_INTRO ?? null;
    case "GOLD":
      return process.env.RAZORPAY_OFFER_GOLD_INTRO ?? null;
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

  const offerId = getPlanOfferId(planId, cycle);

  const subscriptionPayload = {
    plan_id: razorpayPlanId,
    // Razorpay requires a positive cycle count (0 is rejected, and this account
    // has perpetual subscriptions disabled). 10-year horizon for both cycles:
    // payments/create rejects any implied end_time past 4765046400 (2121-01-01)
    // with "end_time must be between 946684800 and 4765046400"  -  the old 1200
    // months (a "100 years" ceiling) landed at 2126, so every payment 400'd.
    // In practice the subscription still runs until the customer cancels.
    total_count: cycle === "annual" ? 10 : 120,
    // Give the payment page a finite life. Without it an abandoned checkout
    // stays payable forever, which is what stranded the pending row behind it.
    expire_by: Math.floor(Date.now() / 1000) + 30 * 60,
    ...(offerId ? { offer_id: offerId } : {}),
    // Razorpay 400s on `customer_details` and `notify` as unknown fields, which
    // is what pushed every API checkout into the link fallback and then a 500.
    customer_notify: 1,
    notes: {
      getnayi_user_id: userId,
      getnayi_plan: planId,
      getnayi_checkout_id: idempotencyKey,
    },
  };

  const response = await fetch("https://api.razorpay.com/v1/subscriptions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Basic ${auth}`,
      "X-Razorpay-Idempotency-Key": idempotencyKey,
    },
    body: JSON.stringify(subscriptionPayload),
    signal: AbortSignal.timeout(8_000),
  });

  if (!response.ok) {
    // Redact the full error body  -  log only the status and a safe correlation hint
    // to avoid logging payment details or sensitive upstream payloads.
    console.error("[billing/checkout] Razorpay API error:", response.status);
    throw new Error(`Razorpay API error: ${response.status}`);
  }

  const sub = await response.json();

  // Validate Razorpay subscription ID format before continuing
  const subscriptionId = typeof sub.id === "string" ? sub.id : "";
  if (!subscriptionId || subscriptionId.length < 10) {
    console.error("[billing/checkout] Invalid subscription ID from Razorpay");
    throw new Error("Invalid subscription ID from Razorpay");
  }

  // Validate Razorpay response contains required fields
  if (!sub.id || !sub.short_url) {
    console.error("[billing/checkout] Invalid Razorpay response structure:", {
      hasId: !!sub.id,
      hasShortUrl: !!sub.short_url
    });
    throw new Error("Incomplete subscription data from Razorpay");
  }

  // Store the pending subscription so we can detect duplicates
  // Note: Supabase types are quirky here - the update returns data but we just
  // need to know it succeeded (error = null means success)
  const admin = createAdminClient();
  const { error: updateError } = await admin
    .from("User")
    .update({
      pendingSubscriptionId: sub.id,
      pendingPlanId: planId,
      pendingSinceAt: new Date().toISOString(),
    })
    .eq("id", userId);

  if (updateError) {
    console.error("[billing/checkout] Failed to save pending subscription:", updateError);
    throw new Error("Failed to save subscription state");
  }

  return {
    checkoutUrl: sub.short_url,
    subscriptionId,
    pendingPlanId: planId,
  };
}

export async function POST(request: Request) {
  const ip = ipKey(request);

  // Rate limit per IP + per user (checked together up front, applied per-user after auth)
  const ipRatePromise = rateLimit({
    key: `billing-checkout:ip:${ip}`,
    ...BILLING_CHECKOUT,
  });
  const parsePromise = request.json().catch(() => ({}));

  try {
    const [rateCheck, user] = await Promise.all([ipRatePromise, getCurrentUser()]);
    if (!rateCheck.ok) {
      return rateLimitedResponse(rateCheck.retryAfterMs ?? 60_000, "Too many checkout attempts");
    }
    if (!user) {
      return jsonError("Sign in to continue", 401, "UNAUTHORIZED");
    }

    // Per-user rate limit (in addition to IP-based)
    const [userRateCheck, body] = await Promise.all([
      rateLimit({
        key: `billing-checkout:user:${user.id}`,
        ...BILLING_CHECKOUT,
      }),
      parsePromise,
    ]);
    if (!userRateCheck.ok) {
      return rateLimitedResponse(userRateCheck.retryAfterMs ?? 60_000, "Too many checkout attempts");
    }

    // Creator approval gate (BUG-001). The billing page only renders a Buy
    // button to accounts `canSeeBilling` admits, but this route is reachable
    // directly - and Razorpay's hosted subscription links never pass through
    // it at all - so the same predicate is asked here, before a subscription
    // can be minted. `gateVideoUpload` refuses an unapproved account first and
    // counts quota second, so without this check an unapproved buyer is charged
    // for capacity they cannot use.
    const gate = await gateBillingPurchase(user.id, user.role);
    if (!gate.ok) {
      await logSecurityEvent("subscription_denied", "main", user.id, {
        reason: "checkout_blocked_creator_approval",
        planId: typeof body === "object" && body ? (body.planId as string) : undefined,
      }).catch(() => {});
      return jsonError(gate.message, 403, gate.code);
    }

    // Legal requirement gate (config-gated). Enforcement is server-side only:
    // unpublished/disabled service requirements return nothing and never lock
    // out users (see service_legal_enforcement).
    const legalSupabase = await createClient();
    const serviceReqs = await getServiceLegalRequirements(legalSupabase, "SUBSCRIPTION");
    const pendingLegal = serviceReqs.filter((d) => d.status === "NOT_ACCEPTED");
    if (pendingLegal.length > 0) {
      return jsonError(
        "Accept the required policies before continuing",
        409,
        "LEGAL_REQUIREMENT_PENDING",
        { documents: pendingLegal }
      );
    }

    // Under-18 accounts need a guardian confirmation to enter the subscription
    // contract. Soft gate: one checkbox next to the payment options.
    if ((await isMinorAccount(legalSupabase, user.id)) && body?.guardianConsent !== true) {
      return jsonError(GUARDIAN_CONFIRMATION_MESSAGE, 403, GUARDIAN_CONFIRMATION_CODE);
    }

    // Validate request body
    if (!body || typeof body !== "object") {
      return jsonError("Invalid request body", 400, "INVALID_REQUEST");
    }

    const planId = body.planId as PlanId | undefined;

    // Validate planId  -  must be a real plan from our enum
    if (!isPlanId(planId)) {
      return jsonError("Invalid plan selection", 400, "INVALID_PLAN");
    }

    // Validate cycle - must be explicit monthly or annual
    const cycleInput = body.cycle as unknown;
    const cycle: BillingCycle = cycleInput === "annual" ? "annual" : "monthly";
    
    // Invalid cycle values should be rejected, not silently defaulted
    if (cycleInput !== undefined && cycleInput !== "monthly" && cycleInput !== "annual") {
      return jsonError("Invalid billing cycle. Must be 'monthly' or 'annual'", 400, "INVALID_CYCLE");
    }

    // Resolve plan from server-side catalog (never trust client amount/plan_id)
    const resolved = resolveRazorpayPlan(planId, cycle);
    if (!resolved) {
      return jsonError("This plan is not available for purchase", 404, "PLAN_UNAVAILABLE");
    }

    // Check for existing subscription (prevent duplicates) - only when already on exact same plan
    const existing = await getUserSubscriptionStatus(user.id);
    if (existing.planStatus === "ACTIVE" && existing.plan === planId) {
      return jsonError("You are already on this plan", 409, "ALREADY_SUBSCRIBED");
    }

    // An abandoned checkout never fires a webhook, so the pending row it wrote
    // outlives the payment page it belongs to. Once the checkout window has
    // passed (the same 30 minutes Razorpay was given, which is what the billing
    // page tells the customer) that row is dead intent: it must not count as a
    // checkout in flight, and it must not pass for "switching plans" either.
    //
    // The row itself is deliberately NOT deleted here. It is the only binding
    // that exists before the first activation (planRef is null until then), and
    // the webhook still resolves the customer through it. Deleting it to free
    // the guard would drop a payment whose webhook lands moments after the
    // window closes. It is overwritten by the next successful checkout and
    // reaped by the daily sweep, so it cannot accumulate.
    const pendingId = isPendingCheckoutStale(existing.pendingSinceAt)
      ? null
      : existing.pendingSubscriptionId;

    // Check for pending checkout (race condition defense)
    const hasPending = await hasActiveOrPendingSubscription(user.id);
    if (hasPending) {
      // A pending row may point at a subscription Razorpay has already declared
      // unpayable (cancelled/expired/failed, or a hosted page whose `expire_by`
      // deadline has passed). Reconcile before refusing so a dead checkout cannot
      // lock the customer out. This reads the raw id, so it also retires a row
      // with no timestamp  -  that shape is a partial write nobody produces and
      // cannot be aged locally, leaving Razorpay as the only way out. An
      // in-flight checkout still blocks, so the duplicate guard is unchanged.
      const abandoned =
        existing.pendingSubscriptionId !== null &&
        (await isPendingSubscriptionUnpayable(existing.pendingSubscriptionId));
      // A live higher-tier plan also trips hasActiveOrPendingSubscription  - 
      // that is the customer switching plans, not a checkout in flight. The old
      // subscription stops at its cycle end once the new one activates (see
      // verify/webhook activation), so there is nothing to guard against when
      // no live pending row exists. Same-plan re-purchase and downgrades are
      // refused above and below respectively.
      const switchingPlans =
        pendingId === null &&
        existing.planStatus === "ACTIVE" &&
        existing.plan !== planId &&
        planRank(planId) > planRank(existing.plan);

      // A failed renewal (subscription.halted / payment.failed) leaves the
      // customer on PAST_DUE with no pending row  -  the webhook cleared it when
      // it applied the transition. Neither escape above applies, so this used
      // to 409 until reconcile_subscriptions expired them 2-3 days later, with
      // a message about a "subscription being set up" that never existed.
      // PAST_DUE grants no entitlements (entitlements.ts ENTITLED_STATUSES),
      // so there is nothing to protect: let them re-subscribe immediately.
      // Gated on a null pending row so a genuine in-flight checkout still
      // blocks, and on planRank so a lapsed customer cannot "upgrade" into a
      // tier they were never entitled to  -  they may only retry at or below
      // what they last held.
      const retryingLapsedPayment =
        pendingId === null &&
        existing.planStatus !== "ACTIVE" &&
        planId !== "FREE" &&
        planRank(planId) <= planRank(existing.plan);

      if (!abandoned && !switchingPlans && !retryingLapsedPayment) {
        await logSecurityEvent(
          // A refusal, not an activation. Logging it as "subscription_activated"
          // made blocked checkouts inflate activation counts.
          "subscription_denied",
          "main",
          user.id,
          { reason: "checkout_blocked_existing_subscription", planId }
        ).catch(() => {});

        return jsonError("A subscription is already being set up. Please wait for confirmation.", 409, "CHECKOUT_IN_PROGRESS");
      }

      if (abandoned) {
        await clearPendingSubscription(user.id);
      }
    }

    // Try server-side subscription creation if Razorpay API credentials are available
    const razorpayKey = process.env.RAZORPAY_KEY_ID;
    const razorpaySecret = process.env.RAZORPAY_KEY_SECRET;

    let checkoutUrl: string;
    let subscriptionId: string | undefined;

    if (razorpayKey && razorpaySecret) {
      // Razorpay honours an idempotency key for ~24h, so it must be stable
      // across retries of the SAME checkout intent and differ between genuinely
      // different ones. This used a per-second stamp, which meant two impatient
      // clicks a second apart each created a subscription: the
      // pendingSubscriptionId guard that was supposed to collapse them is
      // written only AFTER this call returns, so both requests cleared it and
      // both reached Razorpay with distinct keys. Bucketing to two minutes
      // makes the second click replay the first response instead of charging
      // again, and is short enough that a genuinely abandoned attempt is not
      // pinned to a stale response for long.
      const bucket = Math.floor(Date.now() / (2 * 60_000));
      const idempotencyKey = `sub_${user.id}_${planId}_${cycle}_${bucket}`;

      try {
        const result = await createRazorpaySubscription(planId, user.id, idempotencyKey, cycle);
        checkoutUrl = result.checkoutUrl;
        subscriptionId = result.subscriptionId;
      } catch (subErr) {
        // Only fall back to a subscription link for network/transport-level
        // failures (which don't indicate a plan misconfiguration or a bad
        // request). Configuration errors (400/401/403) and validation failures
        // must surface as a proper error, never silently redirect to a link.
        const errMsg = subErr instanceof Error ? subErr.message : String(subErr);
        const isRecoverable =
          errMsg.includes("Razorpay API error") &&
          (errMsg.includes("502") || errMsg.includes("503") || errMsg.includes("504"));
        if (!isRecoverable) {
          throw subErr;
        }
        const link = getSubscriptionLink(planId, cycle);
        if (!link) {
          throw subErr;
        }
        checkoutUrl = link;
      }
    } else {
      // Fallback to Subscription Link URLs (the existing approach)
      const link = getSubscriptionLink(planId, cycle);
      if (!link) {
        return jsonError("This plan is not available for purchase", 404, "PLAN_UNAVAILABLE");
      }
      checkoutUrl = link;
    }

    return NextResponse.json({
      checkoutUrl,
      // The modal needs the pair (key + subscription id); the hosted fallback
      // path only ever gets checkoutUrl, which the client treats as redirect.
      ...(subscriptionId ? { subscriptionId, keyId: razorpayKey } : {}),
      pendingPlanId: planId,
    });
  } catch (err) {
    // Do not log raw error responses - they may contain sensitive data
    return jsonError("Failed to create checkout", 500, "INTERNAL");
  }
}
