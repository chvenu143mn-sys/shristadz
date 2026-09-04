import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse } from "@/lib/session";
import { logAdminAction } from "@/lib/audit";

export async function GET(request: Request) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();

    await logAdminAction({ action: "analytics.view", request });

    const start14 = new Date();
    start14.setDate(start14.getDate() - 13);
    start14.setHours(0, 0, 0, 0);
    const startIso = start14.toISOString();

    const [{ data: users }, { data: activeRows }, { data: videos }, { data: categoryRows }] = await Promise.all([
      admin.from("User").select("createdAt").gte("createdAt", startIso).order("createdAt", { ascending: false }),
      // True DAU: distinct users with any interaction event per day.
      admin
        .from("interaction_events")
        .select("viewer_id, created_at")
        .gte("created_at", startIso)
        .order("created_at", { ascending: false })
        .limit(50_000),
      admin.from("Video").select("title, description, viewCount, likeCount, createdAt, category:Category(name)").eq("status", "PUBLISHED").order("likeCount", { ascending: false }).limit(5),
      admin.from("Video").select("categoryId, category:Category(name)").eq("status", "PUBLISHED"),
    ]);

    const days = Array.from({ length: 14 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (13 - i));
      d.setHours(0, 0, 0, 0);
      return d.toISOString().slice(0, 10);
    });

    const dayIndex = new Map(days.map((d, i) => [d, i]));

    const signupsByDay: number[] = new Array(14).fill(0);
    for (const u of users ?? []) {
      const key = (u.createdAt ?? "").slice(0, 10);
      const idx = dayIndex.get(key);
      if (idx !== undefined) signupsByDay[idx] += 1;
    }

    // Distinct active users per day (any interaction counts as activity).
    const activeSets: Array<Set<string>> = Array.from({ length: 14 }, () => new Set<string>());
    for (const ev of activeRows ?? []) {
      const key = (ev.created_at ?? "").slice(0, 10);
      const idx = dayIndex.get(key);
      if (idx !== undefined && ev.viewer_id) activeSets[idx].add(String(ev.viewer_id));
    }
    const dailyActiveUsers = activeSets.map((s) => s.size);
    const dailySignups = signupsByDay;

    const categoryCount: Record<string, { name: string; count: number }> = {};
    let totalVideos = 0;
    for (const v of (categoryRows ?? []) as any[]) {
      const name = Array.isArray(v.category) ? v.category?.[0]?.name : v.category?.name;
      const key = v.categoryId;
      if (!key) continue;
      totalVideos += 1;
      if (!categoryCount[key]) categoryCount[key] = { name: name ?? key, count: 0 };
      categoryCount[key].count += 1;
    }
    const topCategories = Object.values(categoryCount)
      .sort((a, b) => b.count - a.count)
      .slice(0, 6)
      .map((c) => ({ name: c.name, share: totalVideos ? Math.round((c.count / totalVideos) * 100) : 0 }));

    const topVideos = (videos ?? []).map((v: any) => ({
      caption: v.title || v.description || "Untitled",
      creator: Array.isArray(v.category) ? v.category?.[0]?.name ?? "—" : v.category?.name ?? "—",
      views: v.viewCount ?? 0,
    }));

    return NextResponse.json({ dailyActiveUsers, dailySignups, topCategories, topVideos });
  } catch (error) {
    console.error("Admin analytics API error:", error);
    return NextResponse.json({ error: "Failed to fetch analytics" }, { status: 500 });
  }
}
