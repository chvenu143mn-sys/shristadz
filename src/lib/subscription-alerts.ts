import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/email";
import { planDisplayName } from "@/lib/plan-presentation";
import type { PlanId } from "@/lib/entitlements";

export const SUBSCRIPTION_NOTIFICATION_TYPE = "SUBSCRIPTION";

export type SubscriptionAlertKind = "payment_success" | "cancelled" | "expiring" | "refunded";

export const EXPIRY_EMAIL_DAYS = [7, 3, 1] as const;

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const ONE_HOUR_MS = 60 * 60 * 1000;
// 24 hours: covers Razorpay's webhook retry window (up to 9 retries over ~24h).
// Without this, a delayed webhook retry could fire a duplicate payment_success email.
const PAYMENT_SUCCESS_WINDOW_MS = 24 * 60 * 60 * 1000;
export const BILLING_CTA_URL = "https://getnayi.com/settings/billing";

export function istDayNumber(ms: number): number {
  return Math.floor((ms + IST_OFFSET_MS) / DAY_MS);
}

export function istDayStartMs(now: number = Date.now()): number {
  return istDayNumber(now) * DAY_MS - IST_OFFSET_MS;
}

export function daysUntilRenewal(
  renewsAt: string | number | Date,
  now: number = Date.now()
): number {
  const t =
    typeof renewsAt === "string"
      ? Date.parse(renewsAt)
      : renewsAt instanceof Date
        ? renewsAt.getTime()
        : renewsAt;
  if (!Number.isFinite(t)) return Number.NaN;
  return istDayNumber(t) - istDayNumber(now);
}

export function shouldEmailExpiry(daysLeft: number): boolean {
  return (EXPIRY_EMAIL_DAYS as readonly number[]).includes(daysLeft);
}

export type AlertContext = {
  planName: string;
  renewsAt?: string | null;
  daysLeft?: number;
  endsWord: boolean;
  amountPaise?: number;
};

export type AlertCopy = {
  title: string;
  body: string;
  emailSubject: string;
  emailHeading: string;
  emailLines: string[];
};

function formatDate(iso?: string | null): string {
  if (!iso) return "";
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "";
  return new Date(t).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function buildAlert(kind: SubscriptionAlertKind, ctx: AlertContext): AlertCopy {
  const date = formatDate(ctx.renewsAt);

  if (kind === "payment_success") {
    const body = date
      ? `You're on ${ctx.planName}. Renews on ${date}.`
      : `You're on ${ctx.planName}. Thanks for your payment.`;
    return {
      title: "Payment successful",
      body,
      emailSubject: `Your Getnayi payment  -  ${ctx.planName}`,
      emailHeading: "Payment successful",
      emailLines: [body, "Your subscription is active."],
    };
  }

  if (kind === "refunded") {
    const body = date
      ? `We've refunded ${ctx.planName}. ₹${(ctx.amountPaise! / 100).toLocaleString("en-IN")} has been returned to your original payment method. You can resubscribe anytime.`
      : `We've refunded ${ctx.planName}. Access remains active until the paid period ends. You can resubscribe anytime.`;
    return {
      title: "Refund processed",
      body,
      emailSubject: `Your Getnayi refund  -  ${ctx.planName}`,
      emailHeading: "Refund processed",
      emailLines: [body],
    };
  }

  if (kind === "cancelled") {
    const body = date
      ? `Your ${ctx.planName} won't renew. You keep access until ${date}.`
      : `Your ${ctx.planName} won't renew.`;
    return {
      title: "Subscription cancelled",
      body,
      emailSubject: "Your Getnayi subscription is cancelled",
      emailHeading: "Subscription cancelled",
      emailLines: [body],
    };
  }

  const d = Math.max(0, Math.trunc(ctx.daysLeft ?? 0));
  const title = ctx.endsWord
    ? d === 1
      ? "Your access ends tomorrow"
      : `Your access ends in ${d} days`
    : d === 1
      ? "Your plan renews tomorrow"
      : `Your plan renews in ${d} days`;
  const body = ctx.endsWord
    ? `Access ends ${date || "soon"}.`
    : `Renews ${date}. No action needed  -  it renews automatically.`;
  return {
    title,
    body,
    emailSubject: title,
    emailHeading: title,
    emailLines: [body],
  };
}

function escapeHtml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string
  );
}

function formatRupees(paise: number): string {
  return `₹${(paise / 100).toLocaleString("en-IN")}`;
}

export function renderAlertEmail(copy: AlertCopy, ctaUrl: string, paymentDetails?: NotifySubscriptionInput["paymentDetails"]): string {
  const lines = copy.emailLines
    .map(
      (line) =>
        `<tr><td style="color:rgba(255,255,255,.72);font-size:15px;line-height:1.5;padding-bottom:12px;">${escapeHtml(line)}</td></tr>`
    )
    .join("");

  // Add payment receipt details if available
  const paymentDetailsRow = paymentDetails
    ? `<tr><td style="padding-top:16px;padding-bottom:8px;">
         <hr style="border:none;border-top:1px solid rgba(255,255,255,.08);margin-bottom:12px;">
         <tr><td style="color:#FFFFFF;font-size:14px;font-weight:600;padding-bottom:8px;">Payment Details</td></tr>
         <tr><td style="color:rgba(255,255,255,.72);font-size:14px;line-height:1.4;padding-bottom:4px;">
           <strong>${formatRupees(paymentDetails.amountPaise)}</strong> • ${escapeHtml(paymentDetails.currency)}<br>
           <span style="color:rgba(255,255,255,.48);font-weight:normal;">Payment ID: ${escapeHtml(paymentDetails.paymentId)}</span>
         </td></tr>
       </td></tr>`
    : "";

  return `<!doctype html><html><body style="margin:0;padding:0;background:#000000;font-family:ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#000000;padding:24px 12px;"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#111318;border:1px solid rgba(255,255,255,.08);border-radius:12px;padding:24px;">
<tr><td style="color:#FFFFFF;font-size:18px;font-weight:600;padding-bottom:14px;">${escapeHtml(copy.emailHeading)}</td></tr>
${lines}
${paymentDetailsRow}
<tr><td style="padding-top:6px;padding-bottom:8px;"><a href="${ctaUrl}" style="display:inline-block;background:#C93E17;color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:600;padding:12px 20px;border-radius:12px;">Manage subscription</a></td></tr>
</table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;padding:14px 4px;"><tr><td style="color:rgba(255,255,255,.48);font-size:12px;line-height:1.5;">You're receiving this because you have a Getnayi subscription. Getnayi · getnayi.com</td></tr></table>
</td></tr></table>
</body></html>`;
}

export type AlertUser = {
  email: string | null;
  plan: string;
  planStatus: string;
  planRenewsAt: string | null;
};

export type NotifySubscriptionInput = {
  userId: string;
  kind: SubscriptionAlertKind;
  daysLeft?: number;
  user?: AlertUser;
  amountPaise?: number;
  /** Payment details for rich receipts (amount in paise, currency, payment id) */
  paymentDetails?: {
    amountPaise: number;
    currency: string;
    paymentId: string;
    paidAt: string;
  };
};

export type NotifySubscriptionResult = {
  notified: boolean;
  emailed: boolean;
  skipped?: string;
  error?: string;
};

export async function notifySubscriptionEvent(
  input: NotifySubscriptionInput
): Promise<NotifySubscriptionResult> {
  try {
    const admin = createAdminClient();

    let user: AlertUser | null = input.user ?? null;
    if (!user) {
      const { data, error } = await admin
        .from("User")
        .select('email, plan, "planStatus", "planRenewsAt"')
        .eq("id", input.userId)
        .single();
      if (error || !data) {
        return { notified: false, emailed: false, error: "user_lookup_failed" };
      }
      user = data as AlertUser;
    }

    const isPaymentSuccess = input.kind === "payment_success";
    const windowStart =
      input.kind === "expiring"
        ? new Date(istDayStartMs()).toISOString()
        : new Date(Date.now() - (isPaymentSuccess ? PAYMENT_SUCCESS_WINDOW_MS : ONE_HOUR_MS)).toISOString();

    const plan = (user.plan ?? "FREE") as PlanId;
    const planName = planDisplayName(plan);
    const endsWord = user.planStatus === "CANCELLED" || input.kind === "cancelled";
    const copy = buildAlert(input.kind, {
      planName,
      renewsAt: user.planRenewsAt,
      daysLeft: input.daysLeft,
      endsWord,
      amountPaise: input.amountPaise,
    });

    // Atomic claim: the DB function advisory-locks user+kind, re-checks the
    // dedup window, and inserts  -  all in one transaction. Concurrent callers
    // (webhook retries, parallel providers) serialize on the lock, so only one
    // can ever claim a window; emailing happens only for the winner.
    const { data: claimed, error: claimError } = await admin.rpc("claim_subscription_alert", {
      p_user_id: input.userId,
      p_kind: input.kind,
      p_window_start: windowStart,
      p_title: copy.title,
      p_body: copy.body,
      p_data: {
        kind: input.kind,
        plan: user.plan,
        planName,
        renewsAt: user.planRenewsAt,
        daysLeft: input.daysLeft ?? null,
      },
    });
    if (claimError) {
      return { notified: false, emailed: false, error: claimError.message };
    }
    if (claimed !== true) {
      return { notified: false, emailed: false, skipped: "duplicate" };
    }

    const wantsEmail =
      input.kind === "expiring" ? shouldEmailExpiry(input.daysLeft ?? -1) : true;
    if (!wantsEmail) return { notified: true, emailed: false };
    if (!user.email) return { notified: true, emailed: false, skipped: "no_email" };

    const result = await sendEmail({
      to: user.email,
      subject: copy.emailSubject,
      html: renderAlertEmail(copy, BILLING_CTA_URL, input.paymentDetails),
    });
    return {
      notified: true,
      emailed: result.ok,
      skipped: result.skipped ? "email_skipped" : undefined,
      error: result.ok ? undefined : result.error,
    };
  } catch (err) {
    return {
      notified: false,
      emailed: false,
      error: err instanceof Error ? err.message : "unknown",
    };
  }
}
