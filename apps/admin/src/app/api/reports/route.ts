import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { clampInt, clampLimit, isInSet, REPORT_STATUSES } from "@/lib/validate";
import { notifyUser, reportStatusAlert } from "@/lib/notify";
import { isPriorityCreator, sortByPriority } from "@/lib/priority";
import type { Database } from "@/types/database.types";

// Whitelist of client-selectable sort keys → Report columns. Anything else
// falls back to createdAt (newest first).
const SORT_COLUMNS: Record<string, string> = {
  date: "createdAt",
  reason: "reason",
  status: "status",
};

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const search = searchParams.get("search");
    const page = clampInt(searchParams.get("page"), 1);
    const limit = clampLimit(searchParams.get("limit"), 100, 20);
    const offset = (page - 1) * limit;
    const sortCol = SORT_COLUMNS[searchParams.get("sort") ?? ""] ?? "createdAt";
    const ascending = searchParams.get("dir") === "asc";

    let query = admin
      .from("Report")
      .select(`
        id, reason, description, status, createdAt, "commentId", "profileId", "creatorId",
        reporter:User!Report_reporterId_fkey(id, name, username, image),
        video:Video(id, title, description, creator:User!Video_creatorId_fkey(plan, "planStatus")),
        product:ProductLink(id, title)
      `, { count: "exact" })
      .order(sortCol, { ascending })
      .range(offset, offset + limit - 1);

    if (status && status !== "all") query = query.eq("status", status.toUpperCase());

    if (search) {
      // Same inline escaper the catalog/waitlist/referrals/push-health/search-misses
      // .or() sites use. Unescaped, a comma or backslash in ?search= breaks out of
      // the PostgREST filter grammar into arbitrary column filters.
      const escaped = search.replace(/[%_\\]/g, "\\$&").replace(/,/g, "");
      query = query.or(`reason.ilike.%${escaped}%,description.ilike.%${escaped}%`);
    }

    const { data: reports, error, count } = await query;
    if (error) throw error;

    const rowsRaw = reports ?? [];
    const commentIds = [...new Set(rowsRaw.map((r: any) => r.commentId).filter(Boolean))];
    const userIds = [
      ...new Set(rowsRaw.flatMap((r: any) => [r.profileId, r.creatorId]).filter(Boolean)),
    ];

    let comments: any[] = [];
    let users: any[] = [];
    if (commentIds.length) {
      const { data, error: cErr } = await admin.from("Comment").select("id, text").in("id", commentIds);
      if (cErr) throw cErr;
      comments = data ?? [];
    }
    if (userIds.length) {
      const { data, error: uErr } = await admin
        .from("User")
        .select('id, username, name, image, plan, "planStatus"')
        .in("id", userIds);
      if (uErr) throw uErr;
      users = data ?? [];
    }
    const commentMap = new Map(comments.map((c: any) => [c.id, c]));
    const userMap = new Map(users.map((u: any) => [u.id, u]));

    const reportPriority = (r: any) => {
      const video = Array.isArray(r.video) ? r.video?.[0] : r.video;
      const profile = r.profileId ? userMap.get(r.profileId) : undefined;
      const creator = r.creatorId ? userMap.get(r.creatorId) : undefined;
      if (video?.creator) return isPriorityCreator(video.creator.plan, video.creator.planStatus);
      if (profile?.id) return isPriorityCreator(profile.plan, profile.planStatus);
      if (creator?.id) return isPriorityCreator(creator.plan, creator.planStatus);
      return false;
    };

    // Priority-first ordering is the legacy review-queue behavior for the
    // default view (newest first). When the operator explicitly picks a
    // non-default sort (reason/status, or ascending date), honor that order
    // exactly instead of re-sorting by creator plan.
    const isDefaultSort = sortCol === "createdAt" && !ascending;
    const ordered = isDefaultSort
      ? sortByPriority(rowsRaw, reportPriority, (r: any) => r.createdAt ?? "")
      : rowsRaw;

    const rows = ordered.map((r: any) => {
      const reporter = Array.isArray(r.reporter) ? r.reporter[0] : r.reporter;
      const video = Array.isArray(r.video) ? r.video?.[0] : r.video;
      const product = Array.isArray(r.product) ? r.product?.[0] : r.product;
      const comment = r.commentId ? commentMap.get(r.commentId) : undefined;
      const profile = r.profileId ? userMap.get(r.profileId) : undefined;
      const creator = r.creatorId ? userMap.get(r.creatorId) : undefined;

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
        priority: reportPriority(r),
        reason: r.reason,
        status: r.status.toLowerCase(),
        date: r.createdAt ? new Date(r.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "",
      };
    });

    return NextResponse.json({ reports: rows, total: count ?? 0 });
  } catch (error) {
    console.error("Admin reports API error:", error);
    return adminError(request, "Failed to fetch reports", 500);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { id, status, adminNote } = await request.json();
    if (!id || !status) return adminError(request, "id and status are required", 400);
    if (!isInSet(status, REPORT_STATUSES)) {
      return adminError(request, "Invalid status", 400);
    }
    const nextStatus = status.toUpperCase();
    const { data: before } = await admin
      .from("Report")
      .select('status, "reporterId", "videoId"')
      .eq("id", id)
      .maybeSingle();
    
    const updateData: Database["public"]["Tables"]["Report"]["Update"] = { status: nextStatus };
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
    if (
      before?.reporterId &&
      before.status !== nextStatus &&
      (nextStatus === "RESOLVED" || nextStatus === "DISMISSED")
    ) {
      const alert = reportStatusAlert(nextStatus);
      await notifyUser({
        userId: before.reporterId,
        type: "REPORT_UPDATE",
        title: alert.title,
        body: alert.body,
        data: {
          action: nextStatus,
          ...(before.videoId ? { videoId: before.videoId } : {}),
        },
      });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Admin report update error:", error);
    return adminError(request, "Failed to update report", 500);
  }
}