import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { isInSet, VIDEO_STATUSES, videoTransitionOk } from "@/lib/validate";
import { notifyUser, videoStatusAlert } from "@/lib/notify";
import { isPriorityCreator } from "@/lib/priority";
import { moderationPermissionDenied, moderationReason } from "@/lib/permissions";
import { mayActOn } from "@/lib/super-admin";
import { bunnyPlaybackReady } from "@/lib/bunny-readiness";
import { getBunnySignedAssetUrls } from "@/lib/bunny-signed-assets";
import { mapLimit } from "@/lib/concurrency";
import {
  encodeReportCursor,
  encodeVideoCursor,
  parseReportCursor,
  parseVideoCursor,
  reportAfterFilter,
  videoAfterFilter,
} from "@/lib/review-cursor";
import { isVideoFilterActive, parseVideoFilter, videoStatusList } from "@/lib/review-filter";

export async function GET(request: Request) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();

    const { searchParams } = new URL(request.url);
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get("limit") ?? "50", 10) || 50));

    const parsedVideoCursor = parseVideoCursor(searchParams.get("videoCursor"));
    if (!parsedVideoCursor.ok) return adminError(request, "Invalid videoCursor", 400);
    const parsedReportCursor = parseReportCursor(searchParams.get("reportCursor"));
    if (!parsedReportCursor.ok) return adminError(request, "Invalid reportCursor", 400);
    const videoCursor = parsedVideoCursor.value;
    const reportCursor = parsedReportCursor.value;

    const parsedFilter = parseVideoFilter(searchParams);
    if (!parsedFilter.ok) return adminError(request, parsedFilter.error, 400);
    const filter = parsedFilter.value;

    // ONE review queue: an upload awaiting first review and a flagged upload are
    // the same job for an operator. Splitting them was why PENDING backlogs went
    // unseen on /moderation.
    //
    // Keyset paging, not offset: judging a row removes it from the set, so
    // `page=2` would skip a video. `limit + 1` is fetched to learn whether a
    // next page exists without a count of the filtered window.
    //
    // Narrowing belongs in the query, not the browser: filtering rows after
    // paging would page over a set the operator cannot see and reintroduce the
    // skips the cursor exists to prevent. The cursor predicate is applied on
    // top of these, so a page boundary stays valid while the set shrinks.
    // A filter that replaces the status predicate (`auto-published`,
    // `reupload`) returns `null`; `sampledOnly` only exists on the
    // auto-published view, and parsing enforces that.
    const statusList = videoStatusList(filter);
    let videoQuery = admin
      .from("Video")
      .select(`
        id, title, description, thumbnailUrl, videoUrl, status, viewCount, createdAt,
        "riskScore", "moderationDecision", "moderationReasons", "moderatedAt",
        creator:User!Video_creatorId_fkey(id, name, username, image, plan, "planStatus")
      `);
    if (statusList) videoQuery = videoQuery.in("status", statusList);
    if (filter.status === "auto-published") {
      videoQuery = videoQuery.not("autoPublishedAt", "is", null);
    }
    if (filter.status === "reupload") videoQuery = videoQuery.eq("reuploadMatch", true);
    if (filter.sampledOnly) videoQuery = videoQuery.eq("autoPublishSample", true);
    if (filter.minRisk > 0) videoQuery = videoQuery.gte("riskScore", filter.minRisk);
    if (filter.duplicatesOnly) {
      videoQuery = videoQuery.eq("moderationDecision", "AUTO_DUPLICATE");
    }
    if (videoCursor) videoQuery = videoQuery.or(videoAfterFilter(videoCursor));

    let reportQuery = admin
      .from("Report")
      .select(`
        id, reason, description, status, createdAt,
        reporter:User!Report_reporterId_fkey(id, name, username, image),
        video:Video(id, title, description, thumbnailUrl, creator:User!Video_creatorId_fkey(plan, "planStatus"))
      `)
      .eq("status", "OPEN");
    if (reportCursor) reportQuery = reportQuery.or(reportAfterFilter(reportCursor));

    const [{ data: videoRows, error: videoError }, { data: reportRows, error: reportError }] =
      await Promise.all([
        videoQuery
          .order("riskScore", { ascending: false })
          .order("createdAt", { ascending: true })
          .order("id", { ascending: true })
          .limit(limit + 1),
        reportQuery
          .order("createdAt", { ascending: false })
          .order("id", { ascending: false })
          .limit(limit + 1),
      ]);
    if (videoError) throw videoError;
    if (reportError) throw reportError;

    const reviewVideos = (videoRows ?? []).slice(0, limit);
    const reports = (reportRows ?? []).slice(0, limit);
    const videoHasMore = (videoRows?.length ?? 0) > limit;
    const reportHasMore = (reportRows?.length ?? 0) > limit;

    // The backlog counts stay global -- they are the header's "awaiting
    // review". The pager, though, has to show the size of the set it is
    // actually walking, which only differs once a filter narrows it. Counting
    // an unfiltered queue for a filtered pager would read "50 of 3000" on a
    // filter matching 60 rows.
    const countFilteredVideos = async (): Promise<number | null> => {
      let query = admin.from("Video").select("id", { count: "exact", head: true });
      if (statusList) query = query.in("status", statusList);
      if (filter.status === "auto-published") {
        query = query.not("autoPublishedAt", "is", null);
      }
      if (filter.status === "reupload") query = query.eq("reuploadMatch", true);
      if (filter.sampledOnly) query = query.eq("autoPublishSample", true);
      if (filter.minRisk > 0) query = query.gte("riskScore", filter.minRisk);
      if (filter.duplicatesOnly) query = query.eq("moderationDecision", "AUTO_DUPLICATE");
      const { count, error } = await query;
      // A failed count must not read as "0 matches": the pager would claim the
      // filter is empty while rows are on screen. Fall back to the backlog.
      return error ? null : count ?? 0;
    };

    const [{ count: pendingTotal }, { count: flaggedTotal }, { count: reportsTotal }] = await Promise.all([
      admin.from("Video").select("id", { count: "exact", head: true }).eq("status", "PENDING"),
      admin.from("Video").select("id", { count: "exact", head: true }).eq("status", "FLAGGED"),
      admin.from("Report").select("id", { count: "exact", head: true }).eq("status", "OPEN"),
    ]);
    // Deliberately after the backlog counts: one extra round-trip only when a
    // filter is on, instead of paying for a filtered count on every page load.
    const videoFilteredTotal = isVideoFilterActive(filter) ? await countFilteredVideos() : null;

    // The database already returned the rows in `(riskScore desc, createdAt
    // asc, id asc)` order, and the next cursor is derived from the last row of
    // this slice. Re-sorting here would desync the cursor from the ordering the
    // next request filters on, so the server order is authoritative. Creator
    // priority is a badge, not a sort key: it cannot be expressed in a
    // PostgREST `order()` and would have to become a computed column to break
    // ties without skipping rows.
    const signedThumbs = await mapLimit(reviewVideos, 6, async (v: any) => {
      if (!v?.videoUrl) return null;
      try {
        const assets = await getBunnySignedAssetUrls(v.videoUrl);
        return assets?.thumbnailUrl ?? null;
      } catch {
        return null;
      }
    });

    const flagged = reviewVideos.map((v: any, index: number) => {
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

    const openReports = reports.map((r: any) => {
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

    const lastVideo = reviewVideos[reviewVideos.length - 1];
    const videoNext =
      videoHasMore && lastVideo?.createdAt
        ? encodeVideoCursor({
            riskScore: typeof lastVideo.riskScore === "number" ? lastVideo.riskScore : 0,
            createdAt: lastVideo.createdAt,
            id: lastVideo.id,
          })
        : null;

    const lastReport = reports[reports.length - 1];
    const reportNext =
      reportHasMore && lastReport?.createdAt
        ? encodeReportCursor({ createdAt: lastReport.createdAt, id: lastReport.id })
        : null;

    return NextResponse.json({
      flagged,
      openReports,
      totalFlagged: flaggedTotal ?? 0,
      totalPending: pendingTotal ?? 0,
      totalReview: (pendingTotal ?? 0) + (flaggedTotal ?? 0),
      totalReports: reportsTotal ?? 0,
      videoFilteredTotal,
      videoNext,
      reportNext,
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
        const mayAct = await mayActOn(admin, auth.user.id, creator.id);
        const denied = moderationPermissionDenied(auth.user, creator, mayAct);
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

    const decision = MANUAL_DECISIONS[nextStatus] ?? null;
    const { data: result, error } = await admin.rpc("record_moderation_verdict", {
      p_video_id: id,
      p_expected_status: before?.status ?? null,
      p_status: nextStatus,
      p_decision: decision,
      p_reason: takedownReason,
      p_action_key: `single:${id}:${before?.status}->${nextStatus}`,
      p_actor_id: auth.user.id,
    });
    if (error) throw error;

    const reply = result as
      | { ok?: boolean; error?: string; verdictWritten?: boolean; strikeWritten?: boolean }
      | null;
    if (reply?.ok !== true) {
      if (reply?.error === "NOT_FOUND") return adminError(request, "Video not found", 404);
      if (reply?.error === "STATUS_CHANGED") {
        return adminError(request, "This video was just updated by another operator", 409);
      }
      throw new Error(`record_moderation_verdict failed: ${reply?.error ?? "unknown"}`);
    }
    if (reply.verdictWritten || reply.strikeWritten) {
      console.info("[moderation] verdict", {
        id,
        verdictWritten: reply.verdictWritten === true,
        strikeWritten: reply.strikeWritten === true,
      });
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
