import { NextRequest, NextResponse } from "next/server";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse } from "@/lib/session";
import { isInSet, REPORT_STATUSES } from "@/lib/validate";

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");

    let query = admin
      .from("Report")
      .select(`
        id, reason, description, status, createdAt,
        reporter:User!Report_reporterId_fkey(id, name, username, image),
        video:Video(id, title, description)
      `)
      .order("createdAt", { ascending: false })
      .limit(200);
    if (status && status !== "all") query = query.eq("status", status.toUpperCase());

    const { data: reports, error } = await query;
    if (error) throw error;

    const rows = (reports ?? []).map((r: any) => {
      const reporter = Array.isArray(r.reporter) ? r.reporter[0] : r.reporter;
      const video = Array.isArray(r.video) ? r.video?.[0] : r.video;
      return {
        id: r.id,
        reporter: reporter?.name || reporter?.username || "Unknown",
        target: video?.title || video?.description || "Account reported",
        targetType: video?.id ? "video" : "account",
        reason: r.reason,
        status: r.status.toLowerCase(),
        date: r.createdAt ? new Date(r.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "",
      };
    });

    return NextResponse.json({ reports: rows, total: rows.length });
  } catch (error) {
    console.error("Admin reports API error:", error);
    return NextResponse.json({ error: "Failed to fetch reports" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { id, status } = await request.json();
    if (!id || !status) return NextResponse.json({ error: "id and status are required" }, { status: 400 });
    if (!isInSet(status, REPORT_STATUSES)) {
      return NextResponse.json({ error: "Invalid status" }, { status: 400 });
    }
    const nextStatus = status.toUpperCase();
    const { data: before } = await admin.from("Report").select("status").eq("id", id).maybeSingle();
    const { error } = await admin.from("Report").update({ status: nextStatus }).eq("id", id);
    if (error) throw error;
    await logAdminAction({
      action: "report.status.update",
      resourceType: "Report",
      resourceId: id,
      before: { status: before?.status },
      after: { status: nextStatus },
      request,
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Admin report update error:", error);
    return NextResponse.json({ error: "Failed to update report" }, { status: 500 });
  }
}
