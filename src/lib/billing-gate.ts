import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { creatorApprovalRequired, hasCreatorCapability } from "@/lib/entitlements";
import { canSeeBilling, type ApplicationBrief } from "@/lib/account-paths";

export type BillingGateResult =
  | { ok: true }
  | { ok: false; code: "CREATOR_APPROVAL_REQUIRED"; message: string };

/** The one refusal every gated purchase path returns. */
export const BILLING_APPROVAL_DENIED = {
  code: "CREATOR_APPROVAL_REQUIRED",
  message:
    "Creator plans open once your application is approved. Submit your application and we will unlock checkout.",
} as const;

/**
 * The server-side purchasing gate  -  the same question the billing page asks
 * before it renders a Buy button, asked again before any money can move.
 *
 * `gateVideoUpload` has always blocked an unapproved account FIRST and only
 * then counted quota, so an unapproved account that paid was charged for
 * capacity it could not use (billing QA 2026-11-01, BUG-001/BUG-002). The page
 * gated the UI, but `/api/billing/checkout`, `/api/billing/verify` and the
 * Razorpay webhook each applied a plan without ever consulting approval, so a
 * direct API call - or Razorpay's own hosted subscription link, which never
 * touches this server - completed a real purchase.
 *
 * Rules:
 *  - `creator_approval_required` OFF means the gate is off entirely: no reads
 *    are issued, so an ungated deployment pays nothing for this check.
 *  - The predicate is `canSeeBilling`, shared with the settings nav and the
 *    billing route, so the page and the API can never disagree about who may
 *    buy (a UI-only gate is exactly the bug being fixed).
 *  - A read error DENIES. This is the one place where failing closed is right:
 *    at checkout no money has moved, so the customer simply retries, and a
 *    paid plan granted by accident is far harder to unwind than a checkout
 *    that was refused. The error is logged loudly.
 */
export async function gateBillingPurchase(
  userId: string,
  roleHint?: string | null
): Promise<BillingGateResult> {
  try {
    if (!(await creatorApprovalRequired())) return { ok: true };

    const admin = createAdminClient();

    let role = roleHint ?? null;
    if (!role) {
      const { data, error } = await admin
        .from("User")
        .select("role")
        .eq("id", userId)
        .maybeSingle();
      if (error) throw error;
      role = (data as { role?: string } | null)?.role ?? null;
    }

    // Only a non-brand needs the application lookup: `canSeeBilling` admits
    // every BRAND outright (spec A10), so reading one would be a wasted query
    // on a row that can never change the answer.
    let brandApplication: ApplicationBrief = null;
    if (role !== "BRAND") {
      const { data, error } = await admin
        .from("BrandApplication")
        .select("status, rejectionReason, createdAt")
        .eq("userId", userId)
        .order("createdAt", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      brandApplication = (data as unknown as ApplicationBrief) ?? null;
    }

    const creatorCapability = await hasCreatorCapability(userId, role);
    if (canSeeBilling({ role: role ?? "", creatorCapability, brandApplication })) {
      return { ok: true };
    }
    return { ok: false, ...BILLING_APPROVAL_DENIED };
  } catch (err) {
    console.error(
      "[billing-gate] purchase gate read failed:",
      err instanceof Error ? err.message : String(err)
    );
    return { ok: false, ...BILLING_APPROVAL_DENIED };
  }
}
