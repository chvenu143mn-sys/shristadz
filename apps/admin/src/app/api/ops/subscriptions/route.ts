import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";

const PLANS = ["FREE", "PRO", "GOLD", "ELITE"] as const;

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();

    const [ { data: planRows }, { data: upcomingRenewals } ] = await Promise.all([
      admin.from("User").select("plan, planStatus").limit(20000),
      admin
        .from("User")
        .select("id, email, name, username, plan, planStatus, planRenewsAt")
        .not("planRenewsAt", "is", null)
        .gte("planRenewsAt", new Date().toISOString())
        .order("planRenewsAt", { ascending: true })
        .limit(50),
    ]);

    const byPlan: Record<string, { total: number; byStatus: Record<string, number> }> = {};
    for (const plan of PLANS) byPlan[plan] = { total: 0, byStatus: {} };
    let unknown = 0;
    for (const row of planRows ?? []) {
      const plan = String(row.plan ?? "?");
      const status = String(row.planStatus ?? "unknown");
      const bucket = byPlan[plan];
      if (!bucket) {
        unknown += 1;
        continue;
      }
      bucket.total += 1;
      bucket.byStatus[status] = (bucket.byStatus[status] ?? 0) + 1;
    }

    return NextResponse.json({
      byPlan,
      unknownPlans: unknown,
      upcomingRenewals: (upcomingRenewals ?? []).map((u: any) => ({
        id: u.id,
        email: u.email,
        name: u.name,
        username: u.username,
        plan: u.plan,
        planStatus: u.planStatus,
        renewsAt: u.planRenewsAt,
      })),
    });
  } catch (error) {
    console.error("Admin subscriptions API error:", error);
    return adminError(request, "Failed to fetch subscription data", 500);
  }
}
