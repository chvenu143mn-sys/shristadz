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

    await logAdminAction({ action: "counts.view", request });

    const weekStart = new Date();
    weekStart.setDate(weekStart.getDate() - 6);
    weekStart.setHours(0, 0, 0, 0);

    // Canonical creator count, mirroring the creators-list endpoint: CREATOR
    // role plus converted brands (BRAND with an APPROVED CreatorApplication).
    // Admins are staff, not counted creators — matching the list view.
    const { data: approvedCreators } = await admin
      .from("CreatorApplication")
      .select("userId")
      .eq("status", "APPROVED");
    const approvedCreatorIds = [...new Set((approvedCreators ?? []).map((r) => r.userId as string))];

    const [
      { count: totalVideos },
      { count: totalUsers },
      { count: openReports },
      { count: creatorBase },
      { count: convertedBrands },
      { data: videos },
      { data: totalViewsRaw },
      { data: users },
      { data: reports },
    ] = await Promise.all([
      admin.from("Video").select("id", { count: "exact", head: true }).eq("status", "PUBLISHED"),
      admin.from("User").select("id", { count: "exact", head: true }),
      admin.from("Report").select("id", { count: "exact", head: true }).eq("status", "OPEN"),
      admin.from("User").select("id", { count: "exact", head: true }).eq("role", "CREATOR"),
      approvedCreatorIds.length
        ? admin.from("User").select("id", { count: "exact", head: true }).eq("role", "BRAND").in("id", approvedCreatorIds)
        : Promise.resolve({ count: 0 }),
      admin.from("Video").select("title, createdAt").gte("createdAt", weekStart.toISOString()).order("createdAt", { ascending: false }),
      admin.rpc("admin_total_view_count"),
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

    const totalViews = Number(totalViewsRaw ?? 0);
    const creatorCount = (creatorBase ?? 0) + (convertedBrands ?? 0);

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
    return adminError(request, "Failed to fetch counts", 500);
  }
}
