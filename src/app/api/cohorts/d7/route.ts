import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  // Simple D7: users created 7d ago vs active in last 1d via interaction_events or Video view
  const sevenAgoStart = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toISOString();
  const sevenAgoEnd = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const oneDayAgo = new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString();

  try {
    const { data: cohort, error: cErr } = await supabase
      .from("User")
      .select("id")
      .gte("createdAt", sevenAgoStart)
      .lt("createdAt", sevenAgoEnd);
    if (cErr) throw cErr;
    const cohortIds = (cohort ?? []).map((u) => (u as { id: string }).id);
    const cohortSize = cohortIds.length;
    if (cohortSize === 0) return NextResponse.json({ cohortSize: 0, retained: 0, rate: 0 });

    const { data: events, error: eErr } = await supabase
      .from("interaction_events")
      .select("userId")
      .in("userId", cohortIds)
      .gte("createdAt", oneDayAgo);
    if (eErr) {
      // fallback to 0 if table missing
      const msg = String(eErr.message ?? "");
      if (msg.includes("does not exist") || (eErr as unknown as { code?: string }).code === "42P01") {
        return NextResponse.json({ cohortSize, retained: 0, rate: 0 });
      }
      throw eErr;
    }
    const retainedSet = new Set((events ?? []).map((e) => (e as { userId: string }).userId));
    const retained = retainedSet.size;
    const rate = cohortSize ? Math.round((retained / cohortSize) * 1000) / 10 : 0;
    return NextResponse.json({ cohortSize, retained, rate, window: "D7" });
  } catch (err) {
    console.error("cohort d7", err);
    return NextResponse.json({ error: "Failed" }, { status: 500 });
  }
}
