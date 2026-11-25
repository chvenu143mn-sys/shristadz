import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { clampInt, clampLimit, escapeIlike, isInSet, VIDEO_STATUSES, videoTransitionOk } from "@/lib/validate";
import { notifyUser, videoStatusAlert } from "@/lib/notify";
import { isPriorityCreator, sortByPriority } from "@/lib/priority";
import { bunnyPlaybackReady } from "@/lib/bunny-readiness";

// Ceiling on how many matching creators a single `q` may OR into the Video
// predicate. Past this the search degrades to caption-only rather than growing
// an unbounded `in.()` list.
const CREATOR_MATCH_LIMIT = 100;

export async function GET(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const q = searchParams.get("q")?.toLowerCase();
    const page = clampInt(searchParams.get("page"), 1);
    const pageSize = clampLimit(searchParams.get("limit"), 100, 50);
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    let query = admin
      .from("Video")
      .select(
        `
        id, title, description, thumbnailUrl, status, viewCount, likeCount, commentCount, createdAt,
        creator:User!Video_creatorId_fkey(id, name, username, image, plan, "planStatus"),
        category:Category(name)
      `,
        { count: "exact" }
      )
      .order("createdAt", { ascending: false })
      .range(from, to);
    if (status && status !== "all") query = query.eq("status", status.toUpperCase());
    // The WHOLE predicate runs in the query  -  caption AND creator  -  so `count`
    // and the returned page describe the same set. PostgREST cannot filter on
    // an embedded table without `!inner`, which would drop every video whose
    // creator row is missing, so matching creators are resolved to ids first
    // and OR-ed in on `creatorId`. A post-fetch filter instead shrinks the page
    // below pageSize while `total`/`hasMore` still describe the wider match
    // set, and hides matches that fell outside the fetched window entirely.
    if (q) {
      const safe = escapeIlike(q).slice(0, 100);
      if (safe) {
        const { data: creators } = await admin
          .from("User")
          .select("id")
          .or(`name.ilike.%${safe}%,username.ilike.%${safe}%`)
          .limit(CREATOR_MATCH_LIMIT);
        const creatorIds = (creators ?? [])
          .map((c) => (c as { id?: string }).id)
          .filter((cid): cid is string => typeof cid === "string" && cid.length > 0);
        const parts = [`title.ilike.%${safe}%,description.ilike.%${safe}%`];
        if (creatorIds.length > 0) parts.push(`creatorId.in.(${creatorIds.join(",")})`);
        query = query.or(parts.join(","));
      }
    }

    const { data: videos, error, count } = await query;
    if (error) throw error;

    const reviewQueue =
      status?.toLowerCase() === "pending" || status?.toLowerCase() === "flagged";
    const ordered = reviewQueue
      ? sortByPriority(
          videos ?? [],
          (v: any) => {
            const creator = Array.isArray(v.creator) ? v.creator[0] : v.creator;
            return isPriorityCreator(creator?.plan, creator?.planStatus);
          },
          (v: any) => v.createdAt ?? ""
        )
      : (videos ?? []);

    const rows = ordered
      .map((v: any) => {
        const creator = Array.isArray(v.creator) ? v.creator[0] : v.creator;
        const category = Array.isArray(v.category) ? v.category?.[0] : v.category;
        return {
          id: v.id,
          caption: v.title || v.description || "Untitled",
          creator: creator?.name || creator?.username || "Unknown",
          creatorId: creator?.id,
          priority: isPriorityCreator(creator?.plan, creator?.planStatus),
          category: category?.name ?? null,
          views: v.viewCount ?? 0,
          likes: v.likeCount ?? 0,
          status: v.status.toLowerCase(),
          uploaded: v.createdAt ? new Date(v.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "",
        };
      });

    return NextResponse.json({
      videos: rows,
      total: typeof count === "number" ? count : rows.length,
      page,
      pageSize,
      hasMore: typeof count === "number" ? from + rows.length < count : false,
    });
  } catch (error) {
    console.error("Admin videos API error:", error);
    return adminError(request, "Failed to fetch videos", 500);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const { id, status } = await request.json();
    if (!id || !status) return adminError(request, "id and status are required", 400);
    if (!isInSet(status, VIDEO_STATUSES)) {
      return adminError(request, "Invalid status", 400);
    }

    const nextStatus = status.toUpperCase();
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
    // `.select("id")` so a mistyped/stale id answers 404 instead of a green
    // "updated" toast and an audit row for a write that touched 0 rows.
    const { data: updated, error } = await admin
      .from("Video")
      .update({ status: nextStatus })
      .eq("id", id)
      .select("id");
    if (error) throw error;
    if (!updated || updated.length === 0) {
      return adminError(request, "Video not found", 404);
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
    console.error("Admin video update error:", error);
    return adminError(request, "Failed to update video", 500);
  }
}
