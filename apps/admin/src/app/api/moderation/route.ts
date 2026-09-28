import { NextRequest, NextResponse } from "next/server";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminOrResponse } from "@/lib/session";
import { isInSet, VIDEO_STATUSES } from "@/lib/validate";
import { notifyUser, videoStatusAlert } from "@/lib/notify";
import { isPriorityCreator, sortByPriority } from "@/lib/priority";

export async function GET(request: Request) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();

    const [{ data: flaggedVideos }, { data: reports }] = await Promise.all([
      admin
        .from("Video")
        .select(`
          id, title, description, thumbnailUrl, status, viewCount, createdAt,
          creator:User!Video_creatorId_fkey(id, name, username, image, plan, "planStatus")
        `)
        .eq("status", "FLAGGED")
        .order("createdAt", { ascending: false })
        .limit(50),
      admin
        .from("Report")
        .select(`
          id, reason, description, status, createdAt,
          reporter:User!Report_reporterId_fkey(id, name, username, image),
          video:Video(id, title, description, thumbnailUrl, creator:User!Video_creatorId_fkey(plan, "planStatus"))
        `)
        .eq("status", "OPEN")
        .order("createdAt", { ascending: false })
        .limit(50),
    ]);

    const flaggedSorted = sortByPriority(
      flaggedVideos ?? [],
      (v: any) => {
        const c = Array.isArray(v.creator) ? v.creator[0] : v.creator;
        return isPriorityCreator(c?.plan, c?.planStatus);
      },
      (v: any) => v.createdAt ?? ""
    );

    const flagged = flaggedSorted.map((v: any) => {
      const creator = Array.isArray(v.creator) ? v.creator[0] : v.creator;
      return {
        id: v.id,
        caption: v.title || v.description || "Untitled",
        creator: creator?.name || creator?.username || "Unknown",
        views: v.viewCount ?? 0,
        status: v.status.toLowerCase(),
        flagReason: "Flagged by moderation",
        priority: isPriorityCreator(creator?.plan, creator?.planStatus),
        reportCount: reports?.filter((r: any) => r.video?.id === v.id).length ?? 0,
      };
    });

    const reportsSorted = sortByPriority(
      reports ?? [],
      (r: any) => {
        const video = Array.isArray(r.video) ? r.video?.[0] : r.video;
        const c = video?.creator;
        return isPriorityCreator(c?.plan, c?.planStatus);
      },
      (r: any) => r.createdAt ?? ""
    );

    const openReports = reportsSorted.map((r: any) => {
      const reporter = Array.isArray(r.reporter) ? r.reporter[0] : r.reporter;
      const video = Array.isArray(r.video) ? r.video?.[0] : r.video;
      const targetCreator = video?.creator;
      return {
        id: r.id,
        reason: r.reason,
        description: r.description ?? "",
        reporter: reporter?.name || reporter?.username || "Unknown",
        target: video?.title || video?.description || "Unknown content",
        targetType: video?.id ? "video" : "account",
        priority: isPriorityCreator(targetCreator?.plan, targetCreator?.planStatus),
        date: r.createdAt ? new Date(r.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "",
      };
    });

    return NextResponse.json({ flagged, openReports });
  } catch (error) {
    console.error("Admin moderation API error:", error);
    return NextResponse.json({ error: "Failed to fetch moderation queue" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireAdminOrResponse(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { id, status } = await request.json();
    if (!id || !status) return NextResponse.json({ error: "id and status are required" }, { status: 400 });
    if (!isInSet(status, VIDEO_STATUSES)) {
      return NextResponse.json({ error: "Invalid status" }, { status: 400 });
    }
    const nextStatus = status.toUpperCase();
    const { data: before } = await admin
      .from("Video")
      .select('status, "creatorId", title')
      .eq("id", id)
      .maybeSingle();
    const { data: updated, error } = await admin.from("Video").update({ status: nextStatus }).eq("id", id).select("id");
    if (error) throw error;
    if (!updated || updated.length === 0) {
      return NextResponse.json({ error: "Video not found" }, { status: 404 });
    }
    await logAdminAction({
      action: "video.status.update",
      resourceType: "Video",
      resourceId: id,
      before: { status: before?.status },
      after: { status: nextStatus },
      request,
    });
    if (before?.creatorId && before.status !== nextStatus) {
      const alert = videoStatusAlert(nextStatus, before.title);
      if (alert) {
        await notifyUser({
          userId: before.creatorId,
          type: "MODERATION",
          title: alert.title,
          body: alert.body,
          data:
            nextStatus === "PUBLISHED"
              ? { action: nextStatus, videoId: id }
              : { action: nextStatus },
        });
      }
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Admin moderation update error:", error);
    return NextResponse.json({ error: "Failed to update" }, { status: 500 });
  }
}
