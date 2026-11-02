import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { PAID_PLAN_IDS } from "@/lib/entitlements";
import {
  daysUntilRenewal,
  notifySubscriptionEvent,
  type AlertUser,
} from "@/lib/subscription-alerts";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const REMINDER_STATUSES = ["ACTIVE", "CANCELLED"];
const WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a, "utf8");
  const bb = Buffer.from(b, "utf8");
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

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
    const now = Date.now();
    const { data: users, error } = await admin
      .from("User")
      .select('id, email, plan, "planStatus", "planRenewsAt"')
      .in("plan", PAID_PLAN_IDS)
      .in("planStatus", REMINDER_STATUSES)
      .not("planRenewsAt", "is", null)
      .gt("planRenewsAt", new Date(now).toISOString())
      .lte("planRenewsAt", new Date(now + WINDOW_MS).toISOString());
    if (error) throw error;

    let notified = 0;
    let emailed = 0;
    let skipped = 0;
    let failures = 0;

    for (const row of users ?? []) {
      const daysLeft = daysUntilRenewal(row.planRenewsAt as string, now);
      if (!Number.isFinite(daysLeft) || daysLeft < 1 || daysLeft > 7) continue;

      const result = await notifySubscriptionEvent({
        userId: row.id as string,
        kind: "expiring",
        daysLeft,
        user: {
          email: row.email,
          plan: row.plan,
          planStatus: row.planStatus,
          planRenewsAt: row.planRenewsAt,
        } as AlertUser,
      });
      if (result.notified) notified += 1;
      if (result.emailed) emailed += 1;
      if (result.skipped) skipped += 1;
      if (result.error && !result.skipped) {
        failures += 1;
        console.error("[subscription-reminders]", row.id, result.error);
      }
    }

    return NextResponse.json({
      ok: true,
      checked: (users ?? []).length,
      notified,
      emailed,
      skipped,
      failures,
    });
  } catch (err) {
    console.error("[subscription-reminders] failed", err);
    return NextResponse.json({ error: "Reminders failed" }, { status: 500 });
  }
}
