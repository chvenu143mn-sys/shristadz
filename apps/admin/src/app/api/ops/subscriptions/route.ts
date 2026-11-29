import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";

const PLANS = ["FREE", "PRO", "GOLD", "ELITE"] as const;
const PLAN_STATUSES = ["NONE", "ACTIVE", "PAST_DUE", "CANCELLED", "EXPIRED", "REFUNDED", "CHARGEBACK"] as const;

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();

    // Bounded: one head-count per (plan, status) pair rather than reading every
    // user row and aggregating in app code. The status set is constrained by
    // User_planStatus_check, so the fan-out stays at 4 plans x 7 statuses.
    const [countPairs, { count: totalUsers }, { data: upcomingRenewals }] = await Promise.all([
      Promise.all(
        PLANS.flatMap((plan) =>
          PLAN_STATUSES.map(async (status) => {
            const { count, error } = await admin
              .from("User")
              .select("id", { count: "exact", head: true })
              .eq("plan", plan)
              .eq("planStatus", status);
            if (error) throw error;
            return { plan, status, count: count ?? 0 };
          })
        )
      ),
      admin.from("User").select("id", { count: "exact", head: true }),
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
    let known = 0;
    for (const row of countPairs) {
      if (row.count === 0) continue;
      known += row.count;
      byPlan[row.plan].total += row.count;
      byPlan[row.plan].byStatus[row.status] = row.count;
    }

    return NextResponse.json({
      byPlan,
      unknownPlans: Math.max(0, (totalUsers ?? 0) - known),
      totalUsers: totalUsers ?? 0,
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
