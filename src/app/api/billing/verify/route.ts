import { createHmac, timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/session";
import { rateLimit, rateLimitedResponse, BILLING_VERIFY } from "@/lib/rate-limit";
import { logSecurityEvent } from "@/lib/security-log";
import { applyPlanEvent, configForPlan, findUserByPlanRef } from "@/lib/subscriptions";
import { gateBillingPurchase } from "@/lib/billing-gate";
import { cancelSubscriptionAtCycleEnd, getUserSubscriptionStatus } from "@/lib/razorpay";
import { createAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Constant-time hex compare so a bad signature cannot be timed out. */
function safeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  try {
    return timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
  } catch {
    return false;
  }
}

/**
 * Confirm an in-app Razorpay checkout modal payment.
 *
 * SECURITY: the client sends only what checkout.js returned
 * (`payment_id|subscription_id` HMAC proves Razorpay produced it for this
 * pair), then we re-fetch the subscription server-side and re-derive plan,
 * amounts and ownership from OUR catalog and session  -  never from the body.
 * The webhook remains the primary path; both funnel through
 * apply_plan_event(), so applying twice is a no-op (and we skip the apply
 * entirely when the webhook already bound this subscription, because
 * re-applying ACTIVE would re-arm planRenewsAt).
 */
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Sign in to continue" } },
      { status: 401 }
    );
  }

  const rateCheck = await rateLimit({
    key: `billing-verify:user:${user.id}`,
    ...BILLING_VERIFY,
  });
  if (!rateCheck.ok) {
    return rateLimitedResponse(rateCheck.retryAfterMs ?? 60_000, "Too many attempts");
  }

  const secret = process.env.RAZORPAY_KEY_SECRET;
  const keyId = process.env.RAZORPAY_KEY_ID;
  if (!secret || !keyId) {
    // Fail closed: without the key secret we cannot authenticate anything.
    return NextResponse.json({ error: "Payments not configured" }, { status: 503 });
  }

  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const paymentId = typeof body.razorpay_payment_id === "string" ? body.razorpay_payment_id : "";
  const subscriptionId =
    typeof body.razorpay_subscription_id === "string" ? body.razorpay_subscription_id : "";
  const signature = typeof body.razorpay_signature === "string" ? body.razorpay_signature : "";

  if (!paymentId || !subscriptionId || !signature) {
    return NextResponse.json(
      { error: { code: "INVALID_PAYLOAD", message: "Missing payment confirmation fields" } },
      { status: 400 }
    );
  }

  // Validate subscription ID format to prevent path injection. Underscore MUST be
  // allowed: every real Razorpay subscription id is `sub_` + 12 alphanumerics, so
  // excluding it rejected every genuine payment with a 400 before the signature
  // was ever checked. This class still excludes '/', '?', '#', '.' and '%', which
  // are the only characters that could alter the upstream URL path.
  if (!/^[a-zA-Z0-9_-]+$/.test(subscriptionId)) {
    await logSecurityEvent("webhook_signature_invalid", "main", "razorpay", {
      reason: "invalid_subscription_id_format",
      userId: user.id,
      subscriptionId,
    }).catch(() => {});
    return NextResponse.json({ error: "Invalid subscription ID format" }, { status: 400 });
  }

  // Require strict hex format (64 chars for SHA-256) before constant-time compare
  // to prevent timing oracle on malformed inputs.
  if (!/^[0-9a-f]{64}$/.test(signature)) {
    await logSecurityEvent("webhook_signature_invalid", "main", "razorpay", {
      reason: "verify_signature_format_invalid",
      userId: user.id,
    }).catch(() => {});
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  const expected = createHmac("sha256", secret)
    .update(`${paymentId}|${subscriptionId}`, "utf8")
    .digest("hex");
  if (!safeEqualHex(signature, expected)) {
    await logSecurityEvent("webhook_signature_invalid", "main", "razorpay", {
      reason: "verify_signature_invalid",
      userId: user.id,
    }).catch(() => {});
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  // Server-side re-fetch: the client's word for the subscription state is
  // never trusted, only the signature over the ids.
  const auth = Buffer.from(`${keyId}:${secret}`).toString("base64");
  let sub: Record<string, unknown>;
  try {
    const res = await fetch(`https://api.razorpay.com/v1/subscriptions/${subscriptionId}`, {
      headers: { Authorization: `Basic ${auth}` },
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) {
      return NextResponse.json(
        { error: { code: "SUBSCRIPTION_NOT_FOUND", message: "Subscription not found" } },
        { status: 400 }
      );
    }
    sub = (await res.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: { code: "UPSTREAM_ERROR", message: "Could not confirm payment" } },
      { status: 502 }
    );
  }

  const subStatus = typeof sub.status === "string" ? sub.status : "";
  if (subStatus !== "authenticated" && subStatus !== "active") {
    return NextResponse.json(
      { error: { code: "NOT_CONFIRMED", message: "Subscription is not confirmed yet" } },
      { status: 400 }
    );
  }

  // UPI AutoPay can sit in `authenticated` (mandate approved) before the first
  // charge is captured. Do NOT grant ACTIVE in that state: activation is the
  // webhook's job once the charge lands (`charged`/`activated`). Activating
  // before capture hands the customer a paid tier for free if the charge later
  // fails. We still verify ownership below (cheap, and secure), then report
  // `activated: false` so the UI shows the "activates once approved" state.
  const mandatePending = subStatus === "authenticated";

  const planId = typeof sub.plan_id === "string" ? sub.plan_id : null;
  const config = planId ? configForPlan(planId) : null;
  if (!config) {
    await logSecurityEvent("plan_transition_rejected", "main", "razorpay", {
      reason: `unconfigured plan ${planId ?? "?"}`,
      source: "verify",
    }).catch(() => {});
    return NextResponse.json(
      { error: { code: "INVALID_PLAN", message: "Unknown plan" } },
      { status: 400 }
    );
  }

  // Ownership: this session must be the subscriber. Any ONE of the three
  // bindings is sufficient; all three are server-verified.
  const dbStatus = await getUserSubscriptionStatus(user.id);
  const pendingMatch = dbStatus.pendingSubscriptionId === subscriptionId;
  const notes = (sub.notes ?? {}) as Record<string, unknown>;
  const notesMatch = notes.getnayi_user_id === user.id;
  const byRef = await findUserByPlanRef(subscriptionId);
  if (byRef && byRef.userId !== user.id) {
    // A valid signature for someone else's subscription must never activate
    // this session.
    return NextResponse.json({ error: "Not your subscription" }, { status: 403 });
  }
  if (!pendingMatch && !notesMatch && !byRef) {
    await logSecurityEvent("webhook_signature_invalid", "main", "razorpay", {
      reason: "verify_owner_mismatch",
      userId: user.id,
      subscriptionId,
    }).catch(() => {});
    return NextResponse.json({ error: "Not your subscription" }, { status: 403 });
  }

  // The customer was already on a different active plan. We must NOT cancel the
  // old subscription before the new one is safely applied  -  otherwise a failed
  // activation could leave the customer without the expected entitlement.
  // Instead: apply the new plan first, then if it succeeded and there's a
  // different active plan, schedule the old one to end at its cycle end
  // (best-effort).
  let oldPlanRef: string | null = null;
  if (dbStatus.planStatus === "ACTIVE" && dbStatus.planRef && dbStatus.planRef !== subscriptionId) {
    oldPlanRef = dbStatus.planRef;
  }

  let activated = false;
  if (!byRef) {
    // Webhook has not bound this subscription yet  -  apply the same audited
    // transition it would. If it races and fails, the webhook (primary path)
    // still activates; we report `activated: false` honestly.
    //
    // Approval gate (BUG-002) sits immediately before the write. Checkout is
    // already gated, so this should be unreachable, but a subscription started
    // before the gate was armed - or through Razorpay's hosted link, which
    // never passes through our checkout - still lands here, and activating it
    // would hand an unapproved account a paid plan whose uploads
    // `gateVideoUpload` then refuses.
    const gate = await gateBillingPurchase(user.id, user.role);
    if (!gate.ok) {
      await logSecurityEvent("plan_transition_rejected", "main", user.id, {
        reason: gate.code,
        source: "verify",
        userId: user.id,
        subscriptionId,
      }).catch(() => {});
      return NextResponse.json(
        { error: { code: gate.code, message: gate.message } },
        { status: 403 }
      );
    }

    // UPI AutoPay can sit in `authenticated` (mandate approved) before the
    // first charge is captured. Do NOT grant ACTIVE in that state: the
    // webhook completes activation once the charge lands. Activating before
    // capture hands the customer a paid tier for free if the charge later
    // fails. Ownership and the approval gate are already checked above.
    if (mandatePending) {
      return NextResponse.json({
        ok: true,
        activated: false,
        subscriptionStatus: subStatus,
        message: "Payment confirmed but activation is pending",
      });
    }

    try {
      await applyPlanEvent({
        userId: user.id,
        event: "ACTIVATED",
        toPlan: config.plan,
        toStatus: "ACTIVE",
        reason: "checkout_modal",
        actor: "verify",
        providerRef: subscriptionId,
        meta: { razorpayPaymentId: paymentId },
      });
      // Do NOT notify here  -  the webhook is the primary notification path.
      // The verify endpoint is a fallback for the in-app checkout modal; sending
      // a notification here would duplicate the one the webhook fires.
      activated = true;
    } catch (err) {
      activated = false;
      const message = err instanceof Error ? err.message : "unknown error";
      await logSecurityEvent("subscription_activated", "main", user.id, {
        reason: "verify_apply_failed",
        userId: user.id,
        detail: message,
      }).catch(() => {});
    }
  } else {
    // Webhook already bound this subscription  -  it is active. Treat as activated
    // so we proceed to clear the pending row.
    activated = true;
  }

  // Now that the new plan is active, schedule the old one to end at its cycle
  // end so two plans never charge in parallel. Best-effort: if this fails,
  // the old subscription will continue until manually reconciled. We only do
  // this AFTER activation succeeds, preserving the invariant.
  if (activated && oldPlanRef) {
    const oldCancelled = await cancelSubscriptionAtCycleEnd(oldPlanRef);
    if (!oldCancelled) {
      await logSecurityEvent("subscription_activated", "main", user.id, {
        reason: "old_plan_cycle_end_cancel_failed",
        userId: user.id,
        detail: oldPlanRef,
      }).catch(() => {});
    }
  }

  if (activated) {
    // Same equality guard as the webhook: only clear OUR pending row.
    const admin = createAdminClient();
    const { error: clearError } = await admin
      .from("User")
      .update({ pendingSubscriptionId: null, pendingPlanId: null, pendingSinceAt: null })
      .eq("id", user.id)
      .eq("pendingSubscriptionId", subscriptionId);

    if (clearError) {
      await logSecurityEvent("subscription_activated", "main", user.id, {
        reason: "pending_clear_failed",
        userId: user.id,
        detail: clearError.message,
      }).catch(() => {});
    }
  }

  return NextResponse.json({ 
  ok: true, 
  activated, 
  subscriptionStatus: subStatus,
  ...(activated === false && { message: "Payment confirmed but activation is pending" })
});
}
