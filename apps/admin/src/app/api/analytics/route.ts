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

    // PERF (F-5): category counts and the signup histogram are aggregated in
    // SQL (admin_category_video_counts / admin_signups_by_day) instead of an
    // N+1 head-count loop and a full User-row download. If the migration has
    // not been applied yet, the RPCs are missing and we degrade to the prior
    // implementations so the dashboard keeps working.
    const fetchCategoryCounts = async () => {
      const { data, error } = await (admin as any).rpc("admin_category_video_counts");
      if (error) {
        const msg = String((error as any).message ?? "");
        const code = (error as any).code;
        const missing = code === "42P01" || code === "PGRST202" || msg.includes("does not exist") || msg.includes("Could not find the function");
        if (!missing) throw error;
        return null;
      }
      return (data ?? []) as Array<{ category_id: string; category_name: string | null; video_count: number | null }>;
    };

    const fetchSignups = async () => {
      const { data, error } = await (admin as any).rpc("admin_signups_by_day", { p_start: startIso });
      if (error) {
        const msg = String((error as any).message ?? "");
        const code = (error as any).code;
        const missing = code === "42P01" || code === "PGRST202" || msg.includes("does not exist") || msg.includes("Could not find the function");
        if (!missing) throw error;
        return null;
      }
      return (data ?? []) as Array<{ day: string | null; signups: number | null }>;
    };

    const [{ data: userRows }, { data: dauRows }, { data: videos }, { data: categories }, rpcCategoryCounts, rpcSignups] = await Promise.all([
      // Only used when the signup RPC is unavailable (fallback path).
      admin.from("User").select("createdAt").gte("createdAt", startIso).order("createdAt", { ascending: false }),
      admin.rpc("admin_dau_by_day", { p_start: startIso }),
      admin.from("Video").select("title, description, viewCount, likeCount, createdAt, category:Category(name), creator:User(name, username)").eq("status", "PUBLISHED").order("likeCount", { ascending: false }).limit(5),
      admin.from("Category").select("id, name").order("name", { ascending: true }),
      fetchCategoryCounts(),
      fetchSignups(),
    ]);

    const days = Array.from({ length: 14 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (13 - i));
      d.setHours(0, 0, 0, 0);
      return d.toISOString().slice(0, 10);
    });

    const dayIndex = new Map(days.map((d, i) => [d, i]));

    const signupsByDay: number[] = new Array(14).fill(0);
    if (rpcSignups) {
      for (const row of rpcSignups) {
        if (!row.day) continue;
        const idx = dayIndex.get(String(row.day).slice(0, 10));
        if (idx !== undefined) signupsByDay[idx] = Number(row.signups ?? 0);
      }
    } else {
      for (const u of userRows ?? []) {
        const key = (u.createdAt ?? "").slice(0, 10);
        const idx = dayIndex.get(key);
        if (idx !== undefined) signupsByDay[idx] += 1;
      }
    }

    // Distinct active users per day (any interaction counts as activity).
    // admin_dau_by_day returns only days that had activity, so the 14-slot axis
    // is zero-filled here  -  the same default the previous Set-based loop had.
    const activeByDay = new Map<string, number>();
    for (const row of dauRows ?? []) {
      if (row?.day) activeByDay.set(String(row.day).slice(0, 10), Number(row.dau ?? 0));
    }
    const dailyActiveUsers = days.map((d) => activeByDay.get(d) ?? 0);
    const dailySignups = signupsByDay;

    const categoryList = categories ?? [];

    let categoryVideoCounts: Array<{ id: string; name: string | null; count: number }>;
    if (rpcCategoryCounts) {
      categoryVideoCounts = rpcCategoryCounts.map((c) => ({
        id: c.category_id,
        name: c.category_name,
        count: Number(c.video_count ?? 0),
      }));
    } else {
      categoryVideoCounts = await Promise.all(
        categoryList.map(async (c) => {
          const { count } = await admin
            .from("Video")
            .select("id", { count: "exact", head: true })
            .eq("status", "PUBLISHED")
            .eq("categoryId", c.id);
          return { id: c.id, name: c.name, count: count ?? 0 };
        }),
      );
    }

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
