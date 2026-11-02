import { createHmac, timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { claimProviderEvent, configForPlan, findUserByPlanRef, findUserByPendingSubscriptionId, settleProviderEvent, applySubscriptionEventWithPendingClear, type PlanEventInput } from "@/lib/subscriptions";
import { gateBillingPurchase } from "@/lib/billing-gate";
import { logSecurityEvent } from "@/lib/security-log";
import { notifySubscriptionEvent } from "@/lib/subscription-alerts";
import { cancelSubscriptionAtCycleEnd, getUserSubscriptionStatus } from "@/lib/razorpay";
import type { PlanId, PlanStatus } from "@/lib/entitlements";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SOURCE = "razorpay";

/** Constant-time hex compare so a bad signature cannot be timed out. */
function safeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  try {
    return timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
  } catch {
    return false;
  }
}

type RazorpayEntity = Record<string, unknown>;

function entityOf(payload: RazorpayEntity, key: string): RazorpayEntity | null {
  const wrapper = payload[key] as RazorpayEntity | undefined;
  const entity = wrapper?.entity as RazorpayEntity | undefined;
  return entity ?? null;
}

function str(v: unknown): string | null {
  return typeof v === "string" && v ? v : null;
}

function num(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

import { type BillingCycle } from "@/lib/subscriptions";

type TransitionResult =
  | { kind: "ignore" }
  | { kind: "reject"; reason: string }
  | {
      kind: "apply";
      event: PlanEventInput["event"];
      toStatus: PlanStatus;
      toPlan?: PlanId;
      billingCycle?: BillingCycle;
    };

/**
 * Map a Razorpay event to our internal transition.
 *
 * The plan is ALWAYS derived from the configured Razorpay plan id via the
 * server-side catalog  -  never from metadata supplied in the payload. A
 * plan-bearing event whose plan id we did not configure is REJECTED (recorded
 * for reconciliation), not silently ignored.
 */
function transitionFor(event: string, subscription: RazorpayEntity): TransitionResult {
  switch (event) {
    case "subscription.activated":
    case "subscription.charged": {
      const planId = str(subscription.plan_id);
      const config = planId ? configForPlan(planId) : null;
      if (!config) return { kind: "reject", reason: `unconfigured plan ${planId ?? "?"}` };
      const isRenewal = event === "subscription.charged";
      return {
        kind: "apply",
        event: isRenewal ? "RENEWED" : "ACTIVATED",
        toStatus: "ACTIVE",
        toPlan: config.plan,
        billingCycle: config.cycle,
      };
    }
    case "subscription.halted":
      return { kind: "apply", event: "PAST_DUE", toStatus: "PAST_DUE" };
    case "subscription.cancelled": {
      // Razorpay fires this the moment the customer REQUESTS a cancel at cycle
      // end, with cancel_at in the FUTURE. Revoking access there cut off a
      // customer who had already paid for the rest of the period, and
      // contradicted the promise on the billing page. Stay ACTIVE until
      // cancel_at passes; reconcile_subscriptions expires them once
      // planRenewsAt lapses, which is the same event that ends the paid period.
      const cancelAt = num(subscription.cancel_at);
      if (cancelAt !== null && cancelAt * 1000 > Date.now()) {
        return { kind: "ignore" };
      }
      return { kind: "apply", event: "CANCELLED", toStatus: "CANCELLED" };
    }
    case "subscription.completed":
      return { kind: "apply", event: "EXPIRED", toStatus: "EXPIRED" };
    case "payment.failed":
      return { kind: "apply", event: "PAST_DUE", toStatus: "PAST_DUE" };
    case "refund.created":
    case "refund.processed":
      return { kind: "apply", event: "REFUNDED", toStatus: "REFUNDED" };
    default:
      return { kind: "ignore" };
  }
}

export async function POST(request: Request) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) {
    // Fail closed: without a secret we cannot authenticate anything.
    return NextResponse.json({ error: "Webhook not configured" }, { status: 503 });
  }

  const signature = request.headers.get("x-razorpay-signature") ?? "";
  if (!signature) {
    return NextResponse.json({ error: "Missing signature" }, { status: 401 });
  }

  // Signature is over the RAW body  -  parse only after verifying.
  const raw = await request.text();
  const expected = createHmac("sha256", secret).update(raw, "utf8").digest("hex");
  if (!safeEqualHex(signature, expected)) {
    await logSecurityEvent("webhook_signature_invalid", "main", "razorpay", {
      reason: "invalid_signature",
    }).catch(() => {});
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let body: RazorpayEntity;
  try {
    body = JSON.parse(raw) as RazorpayEntity;
  } catch {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const event = str(body.event);
  if (!event) return NextResponse.json({ error: "Missing event" }, { status: 400 });

  // Razorpay nests entities under `payload` (payload.subscription.entity etc.).
  const payload = (body.payload as RazorpayEntity | undefined) ?? {};
  const subscription = entityOf(payload, "subscription");
  const payment = entityOf(payload, "payment");

  // Idempotency key: prefer Razorpay's own event id header, else derive a
  // stable fingerprint from the event + entity ids.
  //
  // `created_at` is a NUMBER on real Razorpay payloads, and `str()` only
  // accepts strings, so it silently collapsed to "-" and the fingerprint was
  // never actually timestamped. Accept either representation. This only
  // affects deliveries missing the event-id header (Razorpay normally sends
  // it), so re-hashing existing rows is bounded to that fallback.
  const headerEventId = request.headers.get("x-razorpay-event-id");
  const createdAt = body.created_at;
  const createdAtPart =
    typeof createdAt === "string" || typeof createdAt === "number" ? String(createdAt) : "-";
  const derivedId = [
    event,
    str(subscription?.id) ?? "-",
    str(payment?.id) ?? "-",
    createdAtPart,
  ].join(":");
  const providerEventId = headerEventId || createHmac("sha256", secret).update(derivedId).digest("hex");

  let claimed = false;
  try {
    claimed = await claimProviderEvent(SOURCE, providerEventId, body);
  } catch (err) {
    console.error("[razorpay] claim failed", err);
    return NextResponse.json({ error: "Processing error" }, { status: 500 });
  }
  if (!claimed) {
    // Duplicate delivery: acknowledge without repeating any business effect.
    return NextResponse.json({ ok: true, duplicate: true });
  }

  try {
    // Disputes/chargebacks deliberately change NO subscription state on their
    // own: the payload shape differs from subscription events and auto-revoking
    // on it risks bricking paid users over provider noise. Instead the event
    // is journaled (idempotent, like everything else here), paged to the
    // billing channel, and left for manual review  -  the reviewer revokes via
    // the admin panel, which writes the audited apply_plan_event transition.
    if (event.startsWith("dispute.")) {
      await settleProviderEvent(SOURCE, providerEventId, `dispute logged for manual review: ${event}`);
      await logSecurityEvent("payment_disputed", "main", "razorpay", {
        event,
        subscription: str(subscription?.id),
        payment: str(payment?.id),
      }).catch(() => {});
      return NextResponse.json({ ok: true, disputed: true });
    }
    const transition = transitionFor(event, subscription ?? {});
    if (transition.kind === "ignore") {
      await settleProviderEvent(SOURCE, providerEventId);
      return NextResponse.json({ ok: true, ignored: event });
    }
    if (transition.kind === "reject") {
      // Recorded (not resolved silently) so reconciliation can surface a plan
      // id we do not recognise. Never activates anything.
      await settleProviderEvent(SOURCE, providerEventId, transition.reason);
      await logSecurityEvent("plan_transition_rejected", "main", "razorpay", {
        reason: transition.reason,
        event,
      }).catch(() => {});
      return NextResponse.json({ ok: true, rejected: "unconfigured_plan" });
    }

    // Resolve the local user via planRef only. We do NOT fall back to notes
    // because those are client-controlled and could be forged to attach a
    // payment to the wrong account. The subscription must have been created
    // through our server-side checkout flow to have a planRef binding.
    //
    // Razorpay refund payloads carry `refund` + `payment` but NO top-level
    // `subscription` entity, so the payment's own provider-assigned
    // subscription_id is the fallback identifier. It is assigned by Razorpay,
    // not supplied by the customer, so it carries the same trust as the
    // subscription entity id  -  and resolution still goes through planRef only.
    const subscriptionId =
      str(subscription?.id) ?? str(payment?.subscription_id);

    let userId: string | null = null;
    let byRef: { userId: string; plan: string; status: string } | null = null;
    if (subscriptionId) {
      byRef = await findUserByPlanRef(subscriptionId);
      if (byRef) userId = byRef.userId;
    }

    // FIRST ACTIVATION. planRef is written by apply_plan_event(), so on the very
    // first event it is still NULL  -  the binding the lookup above wants cannot
    // exist yet. Without this fallback every new customer's subscription.activated
    // resolved to nobody, was settled as "no user for subscription ...", answered
    // 200 and never retried: the payment was taken and the plan never turned on.
    // (Observed live 2026-10-14: 8 such dropped events, planEventsLast24h = 0.)
    // The pending checkout row is the binding that DOES exist at that moment, and
    // only our own service-role routes ever write it  -  see
    // findUserByPendingSubscriptionId() for why that is safe to trust.
    if (!userId && subscriptionId) {
      const pendingOwner = await findUserByPendingSubscriptionId(subscriptionId);
      if (pendingOwner) userId = pendingOwner.userId;
    }

    if (!userId) {
      await settleProviderEvent(SOURCE, providerEventId, `no user for subscription ${subscriptionId ?? "?"}`);
      console.error("[razorpay] could not resolve user", { event, subscriptionId });
      return NextResponse.json({ ok: true, unresolved: true });
    }

    // Amount + currency validation against OUR catalog. Only enforced when we
    // can see a payment. `subscription.activated` arrives WITHOUT a payment
    // entity, so there is no amount to compare and the check is a deliberate
    // no-op there  -  the entitlement it would protect still holds, because the
    // plan is derived from OUR catalog keyed on OUR plan id, never from the
    // payload. Unconfigured plan ids are still rejected upstream in
    // transitionFor(). The first cycle is re-validated on the matching
    // subscription.charged.
    if (payment && transition.toPlan && transition.toPlan !== "FREE") {
      const planId = str(subscription?.plan_id);
      const config = planId ? configForPlan(planId) : null;
      if (!config) {
        await settleProviderEvent(SOURCE, providerEventId, `unconfigured plan ${planId ?? "?"}`);
        return NextResponse.json({ ok: true, rejected: "unconfigured_plan" });
      }
      const amount = num(payment.amount);
      const currency = str(payment.currency);
      // Exactly the configured amounts are ever accepted: the standard price and,
      // when present, the introductory first-cycle price. Never a client value.
      // The intro price is a FIRST-CYCLE amount: accepting it on a renewal of an
      // already-ACTIVE subscription let a mispriced renewal silently extend the
      // paid period. byRef is non-null here (userId resolved above implies it), but
      // is typed nullable, so read it defensively  -  a null simply means "not an
      // active renewal", which keeps the intro price eligible.
      const isActiveRenewal = byRef?.status === "ACTIVE";
      const acceptedAmounts = [
        config.amountPaise,
        isActiveRenewal ? undefined : config.introAmountPaise,
      ].filter((v): v is number => typeof v === "number");
      if (amount === null || !acceptedAmounts.includes(amount) || currency !== config.currency) {
        await settleProviderEvent(
          SOURCE,
          providerEventId,
          `amount/currency mismatch: got ${amount} ${currency}, expected ${acceptedAmounts.join(
            " or "
          )} ${config.currency}`
        );
        await logSecurityEvent("payment_mismatch", "main", "razorpay", {
          expected: acceptedAmounts,
          got: amount,
          currency,
        }).catch(() => {});
        // Never activate on inconsistent payment data.
        return NextResponse.json({ ok: true, rejected: "amount_mismatch" });
      }
    }

    // First activation of a NEW subscription while another plan is still
    // active: stop the old subscription at its cycle end so two plans never
    // charge in parallel. Only on ACTIVATED  -  a RENEWED arriving from a stale
    // old subscription must never cancel the plan the customer is on now.
    if (transition.event === "ACTIVATED" && subscriptionId) {
      const current = await getUserSubscriptionStatus(userId);
      if (current.planStatus === "ACTIVE" && current.planRef && current.planRef !== subscriptionId) {
        const oldCancelled = await cancelSubscriptionAtCycleEnd(current.planRef);
        if (!oldCancelled) {
          await logSecurityEvent("subscription_activated", "main", "razorpay", {
            reason: "old_plan_cycle_end_cancel_failed",
            userId,
            detail: current.planRef,
          }).catch(() => {});
        }
      }
    }

    // Approval gate (BUG-002), first activation only.
    //
    // The webhook is the PRIMARY activation path, and Razorpay's hosted
    // subscription links never pass through our checkout at all - so this is
    // where an unapproved buyer would otherwise be handed a paid plan that
    // `gateVideoUpload` still refuses to let them use. `byRef.status === "ACTIVE"`
    // means this subscription already activated once: that is a renewal, and
    // holding it up would revoke access from a customer who already paid for
    // the period, which is worse than anything the gate protects against.
    const isFirstActivation =
      transition.toStatus === "ACTIVE" &&
      transition.toPlan !== "FREE" &&
      byRef?.status !== "ACTIVE";
    if (isFirstActivation) {
      const gate = await gateBillingPurchase(userId);
      if (!gate.ok) {
        await settleProviderEvent(SOURCE, providerEventId, gate.code);
        await logSecurityEvent("plan_transition_rejected", "main", "razorpay", {
          reason: gate.code,
          event,
          userId,
          subscriptionId,
        }).catch(() => {});
        return NextResponse.json({ ok: true, rejected: "creator_approval_required" });
      }
    }

    // Use atomic function that clears pending state in same transaction as plan event.
    // This ensures: subscription is active AND pending columns are cleared together,
    // preventing the edge case where pending columns would remain after a successful
    // subscription activation (blocking future checkouts).
    await applySubscriptionEventWithPendingClear({
      userId,
      event: transition.event,
      toPlan: transition.toPlan ?? null,
      toStatus: transition.toStatus,
      reason: event,
      actor: "razorpay",
      providerRef: subscriptionId,
      meta: { razorpayEvent: event, providerEventId, billingCycle: transition.billingCycle },
    });

    if (
      transition.event === "ACTIVATED" ||
      transition.event === "RENEWED" ||
      transition.event === "CANCELLED" ||
      transition.event === "REFUNDED"
    ) {
      // Build payment details for receipt (only for payment_success, and only if we have payment data)
      const paymentDetails =
        transition.event === "ACTIVATED" || transition.event === "RENEWED"
          ? payment && num(payment.amount) && str(payment.currency) && str(payment.id)
            ? {
                amountPaise: num(payment.amount)!,
                currency: str(payment.currency)!,
                paymentId: str(payment.id)!,
                paidAt: new Date().toISOString(),
              }
            : undefined
          : transition.event === "REFUNDED" && payment && num(payment.amount) && str(payment.currency)
            ? {
                amountPaise: num(payment.amount)!,
                currency: str(payment.currency)!,
                paymentId: str(payment.id)!,
                paidAt: new Date().toISOString(),
              }
            : undefined;

      await notifySubscriptionEvent({
        userId,
        kind:
          transition.event === "CANCELLED"
            ? "cancelled"
            : transition.event === "REFUNDED"
              ? "refunded"
              : "payment_success",
        daysLeft: undefined, // Not needed for these events
        amountPaise: paymentDetails?.amountPaise,
        paymentDetails,
      });
    }

    await settleProviderEvent(SOURCE, providerEventId);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "unknown error";
    await settleProviderEvent(SOURCE, providerEventId, message).catch(() => {});
    console.error("[razorpay] processing failed", message);
    // 500 so Razorpay retries; the event stays claimed and unresolved for
    // reconciliation rather than silently activating anything.
    return NextResponse.json({ error: "Processing error" }, { status: 500 });
  }
}
