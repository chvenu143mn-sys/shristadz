import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { VIDEO_STATUSES, videoTransitionOk } from "@/lib/validate";
import { parseBulkRequest } from "@/lib/bulk";
import { notifyUsers, videoStatusAlert } from "@/lib/notify";
import { bunnyPlaybackReady } from "@/lib/bunny-readiness";

export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    const body = await request.json().catch(() => ({}));

    const parsed = parseBulkRequest(body, "status", VIDEO_STATUSES, "Valid status is required");
    if (!parsed.ok) return parsed.error;
    const { ids: cleanIds, value: nextStatus } = parsed;

    const { data: existing } = await admin
      .from("Video")
      .select('id, status, "creatorId", title, "videoUrl"')
      .in("id", cleanIds);

    // Only rows whose current state permits the transition move; the rest are
    // skipped (same semantics as the deals bulk path).
    const movable = (existing ?? []).filter((v: { status: string }) =>
      videoTransitionOk(v.status, nextStatus)
    );
    if (movable.length === 0) {
      return adminError(request, `No videos can be moved to ${nextStatus}`, 400);
    }
    const ids = movable.map((v: { id: string }) => v.id);

    if (nextStatus === "PUBLISHED") {
      const checks = await Promise.all(
        movable.map(async (v: { id: string; videoUrl: string | null }) => ({
          id: v.id,
          readiness: await bunnyPlaybackReady(v.videoUrl),
        }))
      );
      const blocked = checks.filter((c) => !c.readiness.ready);
      if (blocked.length > 0) {
        return adminError(
          request,
          `${blocked.length} video(s) are not ready to publish: ${blocked[0].readiness.reason}`,
          409
        );
      }
    }

    const { error } = await admin
      .from("Video")
      .update({ status: nextStatus })
      .in("id", ids);

    if (error) throw error;

    const alerts = movable
      .filter(
        (v: { status: string; creatorId: string | null }) =>
          v.status !== nextStatus && v.creatorId
      )
      .map((v: { id: string; creatorId: string; title: string | null }) => {
        const alert = videoStatusAlert(nextStatus, v.title);
        if (!alert) return null;
        return {
          userId: v.creatorId,
          type: "MODERATION" as const,
          title: alert.title,
          body: alert.body,
          data:
            nextStatus === "PUBLISHED"
              ? { action: nextStatus, videoId: v.id }
              : { action: nextStatus },
        };
      })
      .filter((a): a is NonNullable<typeof a> => a !== null);
    await notifyUsers(alerts);

    await logAdminAction({
      action: "video.bulk_status_update",
      resourceType: "Video",
      resourceId: ids.join(","),
      after: { status: nextStatus, count: ids.length, adminId: auth.user.id },
      request,
    });

    return NextResponse.json({ ok: true, count: ids.length });
  } catch (error) {
    console.error("Admin video bulk update error:", error);
    return adminError(request, "Failed to update videos", 500);
  }
}