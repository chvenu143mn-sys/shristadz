import { NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";

export async function GET(request: Request) {
  const auth = await requireAdminWithRateLimit(request);
  if ("error" in auth) return auth.error;
  const admin = createAdminClient();
  const sevenAgoStart = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toISOString();
  const sevenAgoEnd = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const oneDayAgo = new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString();
  try {
    const { data: cohort, error: cErr } = await admin.from("User").select("id").gte("createdAt", sevenAgoStart).lt("createdAt", sevenAgoEnd);
    if (cErr) throw cErr;
    const ids = (cohort ?? []).map((u) => (u as { id: string }).id);
    if (ids.length === 0) return NextResponse.json({ cohortSize: 0, retained: 0, rate: 0, window: "D7" });
    const { data: events, error: eErr } = await admin.from("interaction_events").select("viewer_id").in("viewer_id", ids).gte("created_at", oneDayAgo);
    if (eErr) {
      const msg = String(eErr.message ?? "");
      if (msg.includes("does not exist") || (eErr as unknown as { code?: string }).code === "42P01") {
        return NextResponse.json({ cohortSize: ids.length, retained: 0, rate: 0, window: "D7" });
      }
      throw eErr;
    }
    const retained = new Set((events ?? []).map((e) => (e as { viewer_id: string }).viewer_id)).size;
    const rate = ids.length ? Math.round((retained / ids.length) * 1000) / 10 : 0;
    return NextResponse.json({ cohortSize: ids.length, retained, rate, window: "D7" });
  } catch (err) {
    console.error("admin cohort d7", err);
    return adminError(request, "Failed", 500);
  }
}
