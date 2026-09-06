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
    const search = searchParams.get("search");
    const page = parseInt(searchParams.get("page") || "1");
    const limit = Math.min(parseInt(searchParams.get("limit") || "20"), 100);
    const offset = (page - 1) * limit;

    let query = admin
      .from("Report")
      .select(`
        id, reason, description, status, createdAt,
        reporter:User!Report_reporterId_fkey(id, name, username, image),
        video:Video(id, title, description),
        product:Product(id, title),
        comment:Comment(id, text),
        profile:User!Report_profileId_fkey(id, username, name, image),
        creator:User!Report_creatorId_fkey(id, username, name, image)
      `, { count: "exact" })
      .order("createdAt", { ascending: false })
      .range(offset, offset + limit - 1);

    if (status && status !== "all") query = query.eq("status", status.toUpperCase());

    if (search) {
      query = query.or(`reason.ilike.%${search}%,description.ilike.%${search}%`);
    }

    const { data: reports, error, count } = await query;
    if (error) throw error;

    const rows = (reports ?? []).map((r: any) => {
      const reporter = Array.isArray(r.reporter) ? r.reporter[0] : r.reporter;
      const video = Array.isArray(r.video) ? r.video?.[0] : r.video;
      const product = Array.isArray(r.product) ? r.product?.[0] : r.product;
      const comment = Array.isArray(r.comment) ? r.comment?.[0] : r.comment;
      const profile = Array.isArray(r.profile) ? r.profile?.[0] : r.profile;
      const creator = Array.isArray(r.creator) ? r.creator?.[0] : r.creator;

      let target = "Unknown";
      let targetType = "unknown";

      if (video?.id) {
        target = video.title || video.description || "Video";
        targetType = "video";
      } else if (product?.id) {
        target = product.title || "Product";
        targetType = "product";
      } else if (comment?.id) {
        target = comment.text?.slice(0, 100) || "Comment";
        targetType = "comment";
      } else if (profile?.id) {
        target = profile.name || profile.username || "Profile";
        targetType = "profile";
      } else if (creator?.id) {
        target = creator.name || creator.username || "Creator";
        targetType = "creator";
      } else {
        target = "Account reported";
        targetType = "account";
      }

      return {
        id: r.id,
        reporter: reporter?.name || reporter?.username || "Unknown",
        target,
        targetType,
        reason: r.reason,
        status: r.status.toLowerCase(),
        date: r.createdAt ? new Date(r.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "",
      };
    });

    return NextResponse.json({ reports: rows, total: count ?? 0 });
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
    const { id, status, adminNote } = await request.json();
    if (!id || !status) return NextResponse.json({ error: "id and status are required" }, { status: 400 });
    if (!isInSet(status, REPORT_STATUSES)) {
      return NextResponse.json({ error: "Invalid status" }, { status: 400 });
    }
    const nextStatus = status.toUpperCase();
    const { data: before } = await admin.from("Report").select("status").eq("id", id).maybeSingle();
    
    const updateData: Record<string, any> = { status: nextStatus };
    if (adminNote) {
      updateData.admin_note = adminNote;
      updateData.reviewed_by = auth.user.id;
      updateData.reviewed_at = new Date().toISOString();
    }
    
    const { error } = await admin.from("Report").update(updateData).eq("id", id);
    if (error) throw error;
    await logAdminAction({
      action: "report.status.update",
      resourceType: "Report",
      resourceId: id,
      before: { status: before?.status },
      after: { status: nextStatus, adminNote },
      request,
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Admin report update error:", error);
    return NextResponse.json({ error: "Failed to update report" }, { status: 500 });
  }
}