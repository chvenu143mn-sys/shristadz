import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse } from "@/lib/session";

export async function GET(request: Request) {
  const auth = await requireAdminOrResponse(request);
  if ("error" in auth) return auth.error;
  const admin = createAdminClient();
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  try {
    const [{ data: views }, { data: waits }] = await Promise.all([
      admin.from("interaction_events").select("variant").eq("type", "landing_view").gte("createdAt", since).limit(5000),
      admin.from("interaction_events").select("variant").eq("type", "waitlist_started").gte("createdAt", since).limit(5000),
    ]);
    const byVar = new Map<string, { views: number; waitlists: number }>();
    for (const r of ((views as Array<{ variant: string | null }> | null) ?? [])) {
      const v = r.variant ?? "a";
      byVar.set(v, { views: (byVar.get(v)?.views ?? 0) + 1, waitlists: byVar.get(v)?.waitlists ?? 0 });
    }
    for (const r of ((waits as Array<{ variant: string | null }> | null) ?? [])) {
      const v = r.variant ?? "a";
      byVar.set(v, { views: byVar.get(v)?.views ?? 0, waitlists: (byVar.get(v)?.waitlists ?? 0) + 1 });
    }
    const rows = Array.from(byVar.entries()).map(([variant, { views: vw, waitlists }]) => ({
      variant,
      views: vw,
      waitlists,
      conv: vw ? Math.round((waitlists / vw) * 1000) / 10 : 0,
    }));
    // also try landing_tests table if event table missing
    if (rows.length === 0) {
      const { data: lt } = await admin.from("landing_tests").select("variant, views, conversions").limit(10);
      if (lt && lt.length) {
        return NextResponse.json({
          rows: (lt as Array<{ variant: string; views: number; conversions: number }>).map((r) => ({
            variant: r.variant,
            views: r.views ?? 0,
            waitlists: r.conversions ?? 0,
            conv: (r.views ?? 0) ? Math.round(((r.conversions ?? 0) / (r.views ?? 1)) * 1000) / 10 : 0,
          })),
        });
      }
    }
    return NextResponse.json({ rows });
  } catch (err) {
    console.error("landing-tests", err);
    return NextResponse.json({ rows: [] });
  }
}
