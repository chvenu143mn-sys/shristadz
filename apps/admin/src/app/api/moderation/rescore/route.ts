import { NextRequest, NextResponse } from "next/server";
import { adminError } from "@/lib/api-error";
import { logAdminAction } from "@/lib/audit";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdminWithRateLimit } from "@/lib/session";
import { rescoreVideo, type RescoreSubject } from "@/lib/moderation-rescore";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Re-run the deterministic risk scorer against one existing video.
 *
 * A POST, not a PATCH on `/api/moderation`: that surface is a status
 * transition (it enforces `videoTransitionOk` and notifies the creator), while
 * this only refreshes the scorer's columns. Conflating them would let a
 * "re-score" button apply a moderation transition.
 *
 * The response returns the columns that were written so the detail page can
 * patch its own state instead of refetching the whole review payload.
 */
export async function POST(request: NextRequest) {
  try {
    const auth = await requireAdminWithRateLimit(request);
    if ("error" in auth) return auth.error;
    const admin = createAdminClient();

    const body = await request.json().catch(() => ({}));
    const id = typeof body?.id === "string" ? body.id.trim() : "";
    if (!UUID_RE.test(id)) return adminError(request, "Invalid video id", 400);

    const { data: video, error } = await admin
      .from("Video")
      .select('id, title, description, status, "moderationDecision", "riskScore", "creatorId"')
      .eq("id", id)
      .maybeSingle();
    if (error) throw error;
    if (!video) return adminError(request, "Video not found", 404);

    const subject = video as RescoreSubject & { riskScore: number };
    const { assessment, write, decisionPreserved, decisionSource } = await rescoreVideo(subject);

    await logAdminAction({
      action: "video.risk.rescore",
      resourceType: "Video",
      resourceId: id,
      before: {
        riskScore: subject.riskScore,
        moderationDecision: subject.moderationDecision,
        status: subject.status,
      },
      after: {
        riskScore: write.riskScore,
        moderationDecision: write.moderationDecision ?? subject.moderationDecision,
        status: write.status ?? subject.status,
        labels: assessment.labels,
        decisionPreserved,
        decisionSource,
      },
      request,
      adminId: auth.user.id,
    });

    return NextResponse.json({
      ok: true,
      riskScore: write.riskScore,
      moderationLabels: assessment.labels,
      moderationReasons: assessment.reasons,
      moderationDecision: write.moderationDecision ?? subject.moderationDecision,
      moderatedAt: write.moderatedAt ?? null,
      status: write.status ?? subject.status,
      decisionPreserved,
      decisionSource,
    });
  } catch (error) {
    console.error("Admin video rescore error:", error);
    return adminError(request, "Failed to re-score video", 500);
  }
}
