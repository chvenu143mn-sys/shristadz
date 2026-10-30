import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";

export async function GET(request: Request) {
  const auth = await requireAdminWithRateLimit(request);
  if ("error" in auth) return auth.error;
  const admin = createAdminClient();
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  try {
    const [{ data: views }, { data: waits }] = await Promise.all([
      admin.from("interaction_events").select("target_id, meta").eq("event_type", "landing_view").gte("created_at", since).limit(5000),
      admin.from("interaction_events").select("target_id, meta").eq("event_type", "waitlist_started").gte("created_at", since).limit(5000),
    ]);
    const variantOf = (r: { target_id?: string | null; meta?: unknown }): string => {
      const meta = (r.meta ?? {}) as { variant?: unknown };
      if (typeof meta.variant === "string" && meta.variant) return meta.variant;
      if (typeof r.target_id === "string" && r.target_id) return r.target_id;
      return "a";
    };
    const byVar = new Map<string, { views: number; waitlists: number }>();
    for (const r of (((views as Array<{ target_id?: string | null; meta?: unknown }> | null) ?? []))) {
      const v = variantOf(r);
      byVar.set(v, { views: (byVar.get(v)?.views ?? 0) + 1, waitlists: byVar.get(v)?.waitlists ?? 0 });
    }
    for (const r of (((waits as Array<{ target_id?: string | null; meta?: unknown }> | null) ?? []))) {
      const v = variantOf(r);
      byVar.set(v, { views: byVar.get(v)?.views ?? 0, waitlists: (byVar.get(v)?.waitlists ?? 0) + 1 });
    }
    const rows = Array.from(byVar.entries()).map(([variant, { views: vw, waitlists }]) => ({
      variant,
      views: vw,
      waitlists,
      conv: vw ? Math.round((waitlists / vw) * 1000) / 10 : 0,
    }));
    // also try landing_tests table if event table missing. That table stores
    // individual answers (variant, test_type, answer), not pre-aggregated
    // views/conversions, so count rows by variant.
    if (rows.length === 0) {
      const { data: lt } = await admin.from("landing_tests").select("variant").limit(5000);
      if (lt && lt.length) {
        const counts = new Map<string, number>();
        for (const r of lt as Array<{ variant: string | null }>) {
          const v = r.variant ?? "a";
          counts.set(v, (counts.get(v) ?? 0) + 1);
        }
        return NextResponse.json({
          rows: Array.from(counts.entries()).map(([variant, views]) => ({
            variant,
            views,
            waitlists: 0,
            conv: 0,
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
