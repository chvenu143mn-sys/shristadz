import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { logSecurityEvent } from "@/lib/security-log";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Constant-time bearer compare so the secret cannot be probed byte by byte. */
function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

/**
 * Subscription reconciliation (audit Phase 16/17/42).
 *
 * A missed or failed payment webhook must never leave premium access enabled
 * indefinitely. This sweeps subscriptions whose paid period lapsed (past a
 * grace window) and expires them through apply_plan_event(), so the change is
 * validated and audited.
 *
 * Deliberately one-directional: it only EXPIRES. It never grants access,
 * because granting from local state alone would be "activate without verified
 * payment"  -  the exact failure the audit warns about. Re-granting requires a
 * verified webhook or an explicit admin action.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const auth = request.headers.get("authorization") ?? "";
  if (!safeEqual(auth, `Bearer ${secret}`)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient();

  try {
    const { data: before } = await admin.rpc("subscription_consistency_report");

    const { data: result, error } = await admin.rpc("reconcile_subscriptions", {
      p_grace: "2 days",
      p_limit: 200,
    });
    if (error) throw error;

    const { data: after } = await admin.rpc("subscription_consistency_report");

    const expired = Number((result as { expired?: number } | null)?.expired ?? 0);
    if (expired > 0) {
      await logSecurityEvent("subscription_reconciled", "main", "cron", {
        expired,
        checked: (result as { checked?: number } | null)?.checked ?? 0,
      }).catch(() => {});
    }

    // Abandoned checkouts swept out of the pending columns. Clearing them is
    // what unblocks a customer whose checkout never confirmed  -  without it the
    // pending row blocks every future checkout for that account forever.
    const staleCleared = Number(
      (result as { stalePendingCleared?: number } | null)?.stalePendingCleared ?? 0
    );
    if (staleCleared > 0) {
      console.log(
        `[subscription-reconcile] cleared ${staleCleared} stale pending checkout(s)`
      );
    }

    // Surface remaining drift for an operator. These are counts only  -  no
    // billing or personal data leaves this response.
    const unresolved = Number(
      (after as { unresolvedWebhooks?: number } | null)?.unresolvedWebhooks ?? 0
    );
    if (unresolved > 0) {
      console.error(`[subscription-reconcile] ${unresolved} unresolved webhook(s) need review`);
    }

    return NextResponse.json({
      ok: true,
      result,
      consistency: { before, after },
    });
  } catch (err) {
    console.error("[subscription-reconcile] failed", err);
    return NextResponse.json({ error: "Reconcile failed" }, { status: 500 });
  }
}
