import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse } from "@/lib/session";
import { logAdminAction } from "@/lib/audit";

export async function GET(request: Request) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();

    await logAdminAction({ action: "counts.view", request });

    const weekStart = new Date();
    weekStart.setDate(weekStart.getDate() - 6);
    weekStart.setHours(0, 0, 0, 0);

    const [
      { count: totalVideos },
      { count: totalUsers },
      { count: openReports },
      { count: creatorCount },
      { data: videos },
      { data: viewRows },
      { data: users },
      { data: reports },
    ] = await Promise.all([
      admin.from("Video").select("id", { count: "exact", head: true }).eq("status", "PUBLISHED"),
      admin.from("User").select("id", { count: "exact", head: true }),
      admin.from("Report").select("id", { count: "exact", head: true }).eq("status", "OPEN"),
      admin.from("User").select("id", { count: "exact", head: true }).eq("role", "CREATOR"),
      admin.from("Video").select("title, createdAt").gte("createdAt", weekStart.toISOString()).order("createdAt", { ascending: false }),
      // PERF-012 residual: this is still a full row download of every published
      // Video. PostgREST has no SUM primitive and count:"exact", head:true
      // returns a row COUNT (totalVideos), not the viewCount sum, so it cannot
      // be substituted here without changing the totalViews contract. Needs a
      // SQL aggregate — see audit report for the exact proposed function.
      admin.from("Video").select("viewCount").eq("status", "PUBLISHED"),
      admin.from("User").select("id, name, username, role, createdAt").order("createdAt", { ascending: false }).limit(10),
      admin.from("Report").select("id, reason, status, createdAt").order("createdAt", { ascending: false }).limit(10),
    ]);

    const days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (6 - i));
      d.setHours(0, 0, 0, 0);
      return d.toISOString().slice(0, 10);
    });
    const uploadsByDay: Record<string, number> = {};
    for (const v of videos ?? []) {
      const key = (v.createdAt ?? "").slice(0, 10);
      uploadsByDay[key] = (uploadsByDay[key] ?? 0) + 1;
    }
    const weeklyUploads = days.map((d) => uploadsByDay[d] ?? 0);

    const totalViews = (viewRows ?? []).reduce((sum, v) => sum + (v.viewCount ?? 0), 0);

    const activity = [
      ...(videos ?? []).map((v) => ({ type: "video", text: `New video: ${v.title}`, time: v.createdAt, createdAt: v.createdAt })),
      ...(users ?? []).map((u) => ({ type: "user", text: `New ${u.role?.toLowerCase() ?? "user"}: ${u.name || u.username}`, time: u.createdAt, createdAt: u.createdAt })),
      ...(reports ?? []).map((r) => ({ type: "report", text: `New report: ${r.reason}`, time: r.createdAt, createdAt: r.createdAt })),
    ]
      .sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""))
      .slice(0, 10)
      .map(({ createdAt, ...rest }) => ({
        ...rest,
        time: createdAt ? new Date(createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "",
      }));

    return NextResponse.json({
      totalUsers: totalUsers ?? 0,
      totalVideos: totalVideos ?? 0,
      totalCreators: creatorCount ?? 0,
      openReports: openReports ?? 0,
      totalViews,
      weeklyUploads,
      recentActivity: activity,
    });
  } catch (error) {
    console.error("Admin counts API error:", error);
    return NextResponse.json({ error: "Failed to fetch counts" }, { status: 500 });
  }
}
