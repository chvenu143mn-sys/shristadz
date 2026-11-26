import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { isInSet, VIDEO_STATUSES, videoTransitionOk } from "@/lib/validate";
import { notifyUser, videoStatusAlert } from "@/lib/notify";
import { isPriorityCreator, sortByPriority } from "@/lib/priority";
import { moderationPermissionDenied, moderationReason } from "@/lib/permissions";
import { bunnyPlaybackReady } from "@/lib/bunny-readiness";
import { getBunnySignedAssetUrls } from "@/lib/bunny-signed-assets";
import { mapLimit } from "@/lib/concurrency";

export async function GET(request: Request) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();

    const { searchParams } = new URL(request.url);
    const page = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") ?? "50", 10) || 50));
    const from = (page - 1) * limit;
    const to = from + limit - 1;

    // ONE review queue: an upload awaiting first review and a flagged upload are
    // the same job for an operator. Splitting them was why PENDING backlogs went
    // unseen on /moderation.
    const [{ data: reviewVideos }, { data: reports }] = await Promise.all([
      admin
        .from("Video")
        .select(`
          id, title, description, thumbnailUrl, videoUrl, status, viewCount, createdAt,
          "riskScore", "moderationDecision", "moderationReasons", "moderatedAt",
          creator:User!Video_creatorId_fkey(id, name, username, image, plan, "planStatus")
        `)
        .in("status", ["PENDING", "FLAGGED"])
        .order("riskScore", { ascending: false })
        .order("createdAt", { ascending: true })
        .range(from, to),
      admin
        .from("Report")
        .select(`
          id, reason, description, status, createdAt,
          reporter:User!Report_reporterId_fkey(id, name, username, image),
          video:Video(id, title, description, thumbnailUrl, creator:User!Video_creatorId_fkey(plan, "planStatus"))
        `)
        .eq("status", "OPEN")
        .order("createdAt", { ascending: false })
        .range(from, to),
    ]);

    const [{ count: pendingTotal }, { count: flaggedTotal }, { count: reportsTotal }] = await Promise.all([
      admin.from("Video").select("id", { count: "exact", head: true }).eq("status", "PENDING"),
      admin.from("Video").select("id", { count: "exact", head: true }).eq("status", "FLAGGED"),
      admin.from("Report").select("id", { count: "exact", head: true }).eq("status", "OPEN"),
    ]);

    // Risk leads the queue; creator priority only breaks ties between equally
    // risky rows, then oldest first so nothing can starve.
    const reviewSorted = [...(reviewVideos ?? [])].sort((a: any, b: any) => {
      const riskA = a.riskScore ?? 0;
      const riskB = b.riskScore ?? 0;
      if (riskB !== riskA) return riskB - riskA;
      const creatorA = Array.isArray(a.creator) ? a.creator[0] : a.creator;
      const creatorB = Array.isArray(b.creator) ? b.creator[0] : b.creator;
      const priorityA = isPriorityCreator(creatorA?.plan, creatorA?.planStatus);
      const priorityB = isPriorityCreator(creatorB?.plan, creatorB?.planStatus);
      if (priorityA !== priorityB) return priorityA ? -1 : 1;
      return String(a.createdAt ?? "").localeCompare(String(b.createdAt ?? ""));
    });

    const signedThumbs = await mapLimit(reviewSorted, 6, async (v: any) => {
      if (!v?.videoUrl) return null;
      try {
        const assets = await getBunnySignedAssetUrls(v.videoUrl);
        return assets?.thumbnailUrl ?? null;
      } catch {
        return null;
      }
    });

    const flagged = reviewSorted.map((v: any, index: number) => {
      const creator = Array.isArray(v.creator) ? v.creator[0] : v.creator;
      const reasons: string[] = Array.isArray(v.moderationReasons) ? v.moderationReasons : [];
      return {
        id: v.id,
        caption: v.title || v.description || "Untitled",
        creator: creator?.name || creator?.username || "Unknown",
        creatorId: creator?.id,
        views: v.viewCount ?? 0,
        status: v.status.toLowerCase(),
        flagReason:
          v.moderationDecision === "AUTO_DUPLICATE"
            ? "Auto-flagged: duplicate upload"
            : reasons[0] ?? (v.status === "FLAGGED" ? "Flagged by moderation" : "Awaiting first review"),
        priority: isPriorityCreator(creator?.plan, creator?.planStatus),
        reportCount: reports?.filter((r: any) => r.video?.id === v.id).length ?? 0,
        thumbnailUrl: signedThumbs[index] ?? v.thumbnailUrl ?? null,
        riskScore: v.riskScore ?? 0,
        moderationDecision: v.moderationDecision ?? null,
        moderationReasons: reasons,
        createdAt: v.createdAt ?? null,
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

    return NextResponse.json({
      flagged,
      openReports,
      totalFlagged: flaggedTotal ?? 0,
      totalPending: pendingTotal ?? 0,
      totalReview: (pendingTotal ?? 0) + (flaggedTotal ?? 0),
      totalReports: reportsTotal ?? 0,
      page,
      limit,
    });
  } catch (error) {
    console.error("Admin moderation API error:", error);
    return adminError(request, "Failed to fetch moderation queue", 500);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { id, status, reason } = await request.json();
    if (!id || !status) return adminError(request, "id and status are required", 400);
    if (!isInSet(status, VIDEO_STATUSES)) {
      return adminError(request, "Invalid status", 400);
    }
    const nextStatus = status.toUpperCase();
    const parsedReason = moderationReason(reason);
    if (parsedReason.invalid) return adminError(request, "Invalid reason", 400);
    const takedownReason = parsedReason.reason;
    const { data: before } = await admin
      .from("Video")
      .select('status, "creatorId", title, "videoUrl"')
      .eq("id", id)
      .maybeSingle();
    if (before && !videoTransitionOk(before.status, nextStatus)) {
      return adminError(request, `Cannot move video from ${before.status} to ${nextStatus}`, 400);
    }
    if (nextStatus === "PUBLISHED" && before?.status !== "PUBLISHED") {
      const readiness = await bunnyPlaybackReady(before?.videoUrl as string | null);
      if (!readiness.ready) {
        return adminError(request, `Cannot publish: ${readiness.reason}`, 409);
      }
    }
    if (before?.creatorId) {
      const { data: creator } = await admin
        .from("User")
        .select("id, role, isAdmin")
        .eq("id", before.creatorId)
        .maybeSingle();
      if (creator) {
        const denied = moderationPermissionDenied(auth.user, creator);
        if (denied) {
          await logAdminAction({
            action: "moderation.permission_denied",
            resourceType: "Video",
            resourceId: id,
            after: { code: denied.code },
            request,
          });
          return adminError(request, denied.message, 403);
        }
      }
    }
    const MANUAL_DECISIONS: Record<string, string> = {
      PUBLISHED: "MANUAL_APPROVED",
      REJECTED: "MANUAL_REJECTED",
      REMOVED: "MANUAL_REMOVED",
    };
    const update: {
      status: string;
      moderationDecision?: string;
      moderatedAt?: string;
      rejectionReason?: string | null;
    } = { status: nextStatus };
    const decision = MANUAL_DECISIONS[nextStatus];
    if (decision) {
      update.moderationDecision = decision;
      update.moderatedAt = new Date().toISOString();
    }
    if (takedownReason && (nextStatus === "REJECTED" || nextStatus === "REMOVED")) {
      update.rejectionReason = takedownReason;
    } else if (nextStatus === "PUBLISHED") {
      update.rejectionReason = null;
    }

    const { data: updated, error } = await admin.from("Video").update(update).eq("id", id).select("id");
    if (error) throw error;
    if (!updated || updated.length === 0) {
      return adminError(request, "Video not found", 404);
    }
    await logAdminAction({
      action: "video.status.update",
      resourceType: "Video",
      resourceId: id,
      before: { status: before?.status },
      after: { status: nextStatus, reason: takedownReason },
      request,
      adminId: auth.user.id,
    });
    if (before?.creatorId && before.status !== nextStatus) {
      const alert = videoStatusAlert(nextStatus, before.title);
      if (alert) {
        await notifyUser({
          userId: before.creatorId,
          type: "MODERATION",
          title: alert.title,
          body: takedownReason && nextStatus === "REMOVED" ? `${alert.body} Reason: ${takedownReason}` : alert.body,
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
    return adminError(request, "Failed to update", 500);
  }
}
