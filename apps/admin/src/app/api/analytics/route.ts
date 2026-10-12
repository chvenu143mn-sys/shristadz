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

    const [{ data: users }, { data: activeRows }, { data: videos }, { data: categories }] = await Promise.all([
      admin.from("User").select("createdAt").gte("createdAt", startIso).order("createdAt", { ascending: false }),
      // True DAU: distinct users with any interaction event per day.
      admin
        .from("interaction_events")
        .select("viewer_id, created_at")
        .gte("created_at", startIso)
        .order("created_at", { ascending: false })
        .limit(50_000),
      admin.from("Video").select("title, description, viewCount, likeCount, createdAt, category:Category(name)").eq("status", "PUBLISHED").order("likeCount", { ascending: false }).limit(5),
      // Category histogram source: the (small) Category table, not an unbounded
      // Video row download. Per-category published counts come from bounded
      // head-counts below (see categoryVideoCounts).
      admin.from("Category").select("id, name").order("name", { ascending: true }),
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

    const categoryList = (categories ?? []) as Array<{ id: string; name: string | null }>;

    const categoryVideoCounts = await Promise.all(
      categoryList.map(async (c) => {
        const { count } = await admin
          .from("Video")
          .select("id", { count: "exact", head: true })
          .eq("status", "PUBLISHED")
          .eq("categoryId", c.id);
        return { id: c.id, name: c.name, count: count ?? 0 };
      }),
    );

    const totalVideos = categoryVideoCounts.reduce((sum, c) => sum + c.count, 0);
    const topCategories = categoryVideoCounts
      .slice()
      .sort((a, b) => b.count - a.count)
      .slice(0, 6)
      .map((c) => ({ name: c.name ?? c.id, share: totalVideos ? Math.round((c.count / totalVideos) * 100) : 0 }));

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
