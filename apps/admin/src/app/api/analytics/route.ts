import { NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { logAdminAction } from "@/lib/audit";

export async function GET(request: Request) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();

    await logAdminAction({ action: "analytics.view", request });

    const start14 = new Date();
    start14.setDate(start14.getDate() - 13);
    start14.setHours(0, 0, 0, 0);
    const startIso = start14.toISOString();

    const [{ data: users }, { data: dauRows }, { data: videos }, { data: categories }] = await Promise.all([
      admin.from("User").select("createdAt").gte("createdAt", startIso).order("createdAt", { ascending: false }),
      // True DAU: distinct users with any interaction event per day.
      // PERF-010: aggregated in SQL (admin_dau_by_day) instead of downloading
      // up to 50,000 event rows to build 14 Sets here.
      admin.rpc("admin_dau_by_day", { p_start: startIso }),
      admin.from("Video").select("title, description, viewCount, likeCount, createdAt, category:Category(name), creator:User(name, username)").eq("status", "PUBLISHED").order("likeCount", { ascending: false }).limit(5),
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
    // admin_dau_by_day returns only days that had activity, so the 14-slot axis
    // is zero-filled here  -  the same default the previous Set-based loop had.
    const activeByDay = new Map<string, number>();
    for (const row of (dauRows ?? []) as Array<{ day: string | null; dau: number | null }>) {
      if (row?.day) activeByDay.set(String(row.day).slice(0, 10), Number(row.dau ?? 0));
    }
    const dailyActiveUsers = days.map((d) => activeByDay.get(d) ?? 0);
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

    const topVideos = (videos ?? []).map((v: any) => {
      const owner = Array.isArray(v.creator) ? v.creator?.[0] : v.creator;
      const category = Array.isArray(v.category) ? v.category?.[0]?.name ?? " - " : v.category?.name ?? " - ";
      return {
        caption: v.title || v.description || "Untitled",
        creator: owner?.name ? { name: owner.name } : null,
        category,
        views: v.viewCount ?? 0,
      };
    });

    return NextResponse.json({ dailyActiveUsers, dailySignups, topCategories, topVideos });
  } catch (error) {
    console.error("Admin analytics API error:", error);
    return adminError(request, "Failed to fetch analytics", 500);
  }
}
