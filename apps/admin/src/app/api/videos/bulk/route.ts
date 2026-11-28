import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { VIDEO_STATUSES, videoTransitionOk } from "@/lib/validate";
import { parseBulkRequest } from "@/lib/bulk";
import { notifyUsers, videoStatusAlert } from "@/lib/notify";
import { moderationReason } from "@/lib/permissions";
import { bunnyPlaybackReady } from "@/lib/bunny-readiness";
import { mapLimit } from "@/lib/concurrency";

// One Bunny readiness probe per PUBLISHED candidate. Unbounded Promise.all over
// a large selection is how the old bulk path timed out; 8 keeps a 200-id batch
// inside the function budget.
const READINESS_CONCURRENCY = 8;

// Per-video audit rows: bounded so a 200-video judgement does not open 200
// concurrent inserts against `admin_audit_log`.
const AUDIT_CONCURRENCY = 10;

type ExistingVideo = {
  id: string;
  status: string;
  creatorId: string | null;
  title: string | null;
  videoUrl: string | null;
};

type Skipped = { id: string; reason: string };

const MANUAL_DECISIONS: Record<string, string> = {
  PUBLISHED: "MANUAL_APPROVED",
  REJECTED: "MANUAL_REJECTED",
  REMOVED: "MANUAL_REMOVED",
};

/**
 * Bulk transition with PER-ITEM outcomes.
 *
 * The previous version was all-or-nothing: one un-encoded video in a selection
 * of fifty returned 409 and nothing moved, so nobody could clear a queue. Now
 * every id is adjudicated independently and the response says exactly which
 * ones were skipped and why — the console renders that list instead of a
 * terminal-looking error toast.
 */
export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();
    // One id per request: it is the RPC's action key (so a 200-video removal
    // records one strike, not 200) and it still groups the audit rows below.
    const batchId = crypto.randomUUID();
    const body = await request.json().catch(() => ({}));

    const parsed = parseBulkRequest(body, "status", VIDEO_STATUSES, "Valid status is required");
    if (!parsed.ok) return parsed.error;
    const { ids: cleanIds, value: nextStatus } = parsed;

    const parsedReason = moderationReason(body.reason);
    if (parsedReason.invalid) return adminError(request, "Reason must be a non-empty string", 400);
    const reason = parsedReason.reason;

    const { data: existing, error: readError } = await admin
      .from("Video")
      .select('id, status, "creatorId", title, "videoUrl"')
      .in("id", cleanIds);
    if (readError) throw readError;

    const byId = new Map((existing ?? []).map((row) => [(row as ExistingVideo).id, row as ExistingVideo]));
    const skipped: Skipped[] = [];

    // Ids that do not exist are reported, not silently dropped: a stale row in
    // an open tab must not read as success.
    for (const id of cleanIds) {
      if (!byId.has(id)) skipped.push({ id, reason: "Video not found" });
    }

    const candidates: ExistingVideo[] = [];
    for (const row of byId.values()) {
      if (!videoTransitionOk(row.status, nextStatus)) {
        skipped.push({ id: row.id, reason: `Cannot move from ${row.status} to ${nextStatus}` });
      } else {
        candidates.push(row);
      }
    }

    let movable = candidates;
    if (nextStatus === "PUBLISHED") {
      const checks = await mapLimit(candidates, READINESS_CONCURRENCY, async (video) => ({
        video,
        readiness: await bunnyPlaybackReady(video.videoUrl),
      }));
      movable = [];
      for (const check of checks) {
        if (check.readiness.ready) {
          movable.push(check.video);
        } else {
          skipped.push({ id: check.video.id, reason: check.readiness.reason ?? "Not ready to publish" });
        }
      }
    }

    if (movable.length === 0) {
      return NextResponse.json(
        { ok: true, count: 0, updated: [], skipped },
        { status: 200 }
      );
    }

    const decision = MANUAL_DECISIONS[nextStatus] ?? null;
    const expected: Record<string, string> = {};
    for (const video of movable) expected[video.id] = video.status;

    // One definer call journals the verdicts and any strike in the same
    // transaction as the transition. The reply owns the per-item outcome, so
    // the old "Update did not apply" reconciliation loop is gone.
    const { data: reply, error } = await admin.rpc("record_moderation_bulk_verdict", {
      p_video_ids: movable.map((video) => video.id),
      p_expected: expected,
      p_status: nextStatus,
      p_decision: decision,
      p_reason: reason ?? null,
      p_action_key: `bulk:${batchId}`,
      p_actor_id: auth.user.id,
    });
    if (error) throw error;

    const bulk = reply as
      | { ok?: boolean; error?: string; updated?: string[]; skipped?: Skipped[] }
      | null;
    if (bulk?.ok !== true) {
      throw new Error(`record_moderation_bulk_verdict failed: ${bulk?.error ?? "unknown"}`);
    }

    const updatedIds = Array.isArray(bulk.updated) ? bulk.updated : [];
    for (const item of bulk.skipped ?? []) {
      if (item && typeof item.id === "string") skipped.push(item);
    }

    const updatedSet = new Set(updatedIds);
    const moved = movable.filter((video) => updatedSet.has(video.id));
    const alerts = moved
      .filter((video) => video.creatorId)
      .map((video) => {
        const alert = videoStatusAlert(nextStatus, video.title);
        if (!alert) return null;
        return {
          userId: video.creatorId as string,
          type: "MODERATION" as const,
          title: alert.title,
          body: reason && nextStatus !== "PUBLISHED" ? `${alert.body}\n\nReason: ${reason}` : alert.body,
          data:
            nextStatus === "PUBLISHED"
              ? { action: nextStatus, videoId: video.id }
              : { action: nextStatus },
        };
      })
      .filter((a): a is NonNullable<typeof a> => a !== null);
    if (alerts.length > 0) await notifyUsers(alerts);

    // One audit row per video, not one row with `resourceId: ids.join(",")`.
    // The per-video trail on /videos/[id] reads `resource_id = <video id>`, so
    // the joined form made every bulk judgement invisible on exactly the screen
    // a moderator opens to explain a takedown. `batchId` keeps the rows of a
    // single click groupable; `adminId` is passed so 200 rows cost 200 inserts
    // rather than 200 extra auth lookups. `logAdminAction` never throws, so a
    // failed row cannot un-succeed an update that already committed.
    await mapLimit(moved, AUDIT_CONCURRENCY, (video) =>
      logAdminAction({
        action: "video.bulk_status_update",
        resourceType: "Video",
        resourceId: video.id,
        before: { status: video.status },
        after: {
          status: nextStatus,
          decision,
          reason,
          bulk: true,
          batchId,
        },
        request,
        adminId: auth.user.id,
      })
    );

    return NextResponse.json({
      ok: true,
      count: updatedIds.length,
      updated: updatedIds,
      skipped,
    });
  } catch (error) {
    console.error("Admin video bulk update error:", error);
    return adminError(request, "Failed to update videos", 500);
  }
}
