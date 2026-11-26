import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { assessVideoRisk, type RiskAssessment } from "@/lib/moderation-risk";

const DUPLICATE_WINDOW_MS = 24 * 60 * 60 * 1000;
const REVIEWABLE_STATUSES = ["PENDING", "PUBLISHED", "FLAGGED"] as const;

export type InitialRiskInput = {
  videoId: string;
  creatorId: string;
  title: string;
  hashtags?: string[] | null;
};

/**
 * Compute and persist the deterministic risk assessment for a freshly
 * published upload.
 *
 * Runs AFTER `publish_video` created the PENDING row, so a failure here can
 * never block a publish: the route logs and continues. The only state change
 * beyond the score is `status = FLAGGED` for an unambiguous duplicate
 * (same creator, exact same title, inside 24h) — it leaves the clean queue and
 * lands in front of a human instead of being silently auto-removed.
 *
 * Uses the service-role client because the creator's own RLS policy only
 * permits writes on unpublished rows and never on moderation columns.
 */
export async function applyInitialRiskAssessment(input: InitialRiskInput): Promise<RiskAssessment> {
  const admin = createAdminClient();
  const since = new Date(Date.now() - DUPLICATE_WINDOW_MS).toISOString();

  const [creatorResult, priorResult, duplicateResult] = await Promise.all([
    admin.from("User").select('"createdAt"').eq("id", input.creatorId).maybeSingle(),
    admin
      .from("Video")
      .select("status")
      .eq("creatorId", input.creatorId)
      .in("status", ["REMOVED", "REJECTED"])
      .limit(100),
    admin
      .from("Video")
      .select("id")
      .eq("creatorId", input.creatorId)
      .eq("title", input.title)
      .gte("createdAt", since)
      .neq("id", input.videoId)
      .in("status", REVIEWABLE_STATUSES as unknown as string[])
      .limit(1),
  ]);

  const priorStatuses = (priorResult.data ?? []).map((row) => (row as { status: string }).status);
  const duplicate = (duplicateResult.data ?? [])[0] as { id?: string } | undefined;

  const assessment = assessVideoRisk({
    title: input.title,
    description: input.title,
    hashtags: input.hashtags ?? [],
    creatorCreatedAt: (creatorResult.data as { createdAt?: string } | null)?.createdAt ?? null,
    priorRemovals: priorStatuses.filter((status) => status === "REMOVED").length,
    priorRejections: priorStatuses.filter((status) => status === "REJECTED").length,
    duplicateOf: duplicate?.id ?? null,
  });

  const { error } = await admin
    .from("Video")
    .update({
      riskScore: assessment.score,
      moderationLabels: assessment.labels,
      moderationReasons: assessment.reasons,
      moderationDecision: assessment.decision,
      moderatedAt: new Date().toISOString(),
      ...(assessment.decision === "AUTO_DUPLICATE" ? { status: "FLAGGED" } : {}),
    })
    .eq("id", input.videoId);
  if (error) throw error;

  return assessment;
}
