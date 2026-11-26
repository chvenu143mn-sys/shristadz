import { createAdminClient } from "@/lib/supabase/admin";
import { assessVideoRisk, type RiskAssessment, type RiskLabel } from "@/lib/moderation-risk";

/**
 * Re-run the deterministic scorer against a row that is already in the table.
 *
 * The publish hook scores a video once, at the moment it is created. That is
 * the right time for the first pass, but it leaves two gaps an operator can
 * see in the console:
 *
 *   - rows created before the scorer existed still carry `riskScore = 0` and a
 *     null `moderationDecision`, so they read as "unscored" forever and sort
 *     last in a queue ordered by risk;
 *   - a row's context can change after scoring (earlier videos get removed,
 *     the duplicate window closes), so the stored score stops describing it.
 *
 * Re-scoring is therefore an explicit operator action, not a background job.
 * It is deliberately NOT an auto-publish signal: nothing here can publish,
 * approve or take down a live video.
 */

const DUPLICATE_WINDOW_MS = 24 * 60 * 60 * 1000;

/** Statuses an exact re-upload can collide with (mirrors the publish path). */
const REVIEWABLE_STATUSES = ["PENDING", "PUBLISHED", "FLAGGED"];

/** Bounded because prior history is only ever used as a small additive weight. */
const PRIOR_LIMIT = 100;

export type RescoreSubject = {
  id: string;
  title: string | null;
  description: string | null;
  status: string;
  moderationDecision: string | null;
  creatorId: string;
};

export type RescoreWrite = {
  riskScore: number;
  moderationLabels: RiskLabel[];
  moderationReasons: string[];
  moderationDecision?: string;
  moderatedAt?: string;
  status?: string;
};

export type RescoreResult = {
  assessment: RiskAssessment;
  write: RescoreWrite;
  /** True when a human verdict was present and left untouched. */
  decisionPreserved: boolean;
  /**
   * Where the decision on the row came from after the re-score:
   *  - `existing`  a verdict was already recorded and was left alone;
   *  - `status`    the row's terminal status implies a judgement that predates
   *                the decision column, so that verdict was recorded;
   *  - `automatic` nobody has judged the row, so the scorer's verdict was used.
   */
  decisionSource: "existing" | "status" | "automatic";
};

/**
 * Statuses that are themselves a human judgement.
 *
 * A row can reach a terminal status without a recorded `moderationDecision`:
 * the four live videos removed before the decision column existed are exactly
 * that. Stamping the scorer's verdict on such a row (`AUTO_PASS` on a video a
 * human removed) would tell the audit trail that nobody ever looked at it, which
 * is the lie this module exists to avoid. The status is the record, so re-derive
 * the verdict it implies rather than inventing a conflicting one.
 */
const TERMINAL_STATUS_DECISIONS: Record<string, string> = {
  PUBLISHED: "MANUAL_APPROVED",
  REJECTED: "MANUAL_REJECTED",
  REMOVED: "MANUAL_REMOVED",
};

/**
 * The write a re-score performs. Pure, so the rule is testable without a DB.
 *
 * `moderationDecision` is the record of who judged a row, so it is only ever
 * written when nobody has: overwriting a `MANUAL_APPROVED` with `AUTO_PASS`
 * would make the audit trail claim an operator never looked at a video they
 * approved. A re-score on an already-judged row refreshes the score and the
 * reasons only.
 */
export function rescoreWrite(
  subject: RescoreSubject,
  assessment: RiskAssessment,
  now: Date
): { write: RescoreWrite; decisionSource: RescoreResult["decisionSource"] } {
  const write: RescoreWrite = {
    riskScore: assessment.score,
    moderationLabels: assessment.labels,
    moderationReasons: assessment.reasons,
  };

  if (subject.moderationDecision) return { write, decisionSource: "existing" };

  // A terminal status with nothing recorded is a judgement made before the
  // decision column existed. Record the verdict the status implies, and do NOT
  // set `moderatedAt`: the moment of that judgement is unknown, and claiming it
  // happened now would be a second, quieter falsehood.
  const impliedDecision = TERMINAL_STATUS_DECISIONS[subject.status];
  if (impliedDecision) {
    write.moderationDecision = impliedDecision;
    return { write, decisionSource: "status" };
  }

  // FLAGGED was set by the scorer because it saw a duplicate. Restate that only
  // while the scorer still sees one; otherwise the row keeps its status and no
  // decision, rather than pairing FLAGGED with an AUTO_PASS that contradicts it.
  if (subject.status === "FLAGGED" && assessment.decision !== "AUTO_DUPLICATE") {
    return { write, decisionSource: "automatic" };
  }

  write.moderationDecision = assessment.decision;
  write.moderatedAt = now.toISOString();

  // An unassessed submission that is an exact duplicate is exactly the state the
  // publish hook would have produced, so reproduce it. Never for anything but
  // PENDING: a re-score is not a takedown, and pulling a PUBLISHED video out of
  // the feed is a destructive action only a human may take.
  if (assessment.decision === "AUTO_DUPLICATE" && subject.status === "PENDING") {
    write.status = "FLAGGED";
  }

  return { write, decisionSource: "automatic" };
}

/**
 * Score `subject` from the current database state and persist the result.
 *
 * The duplicate lookup excludes the subject itself: at publish time the row is
 * brand new and cannot match another row with its own id, but on a re-score a
 * naive `title = ...` query would match the row being scored and every such
 * video would look like a duplicate of itself. The prior-removal count excludes
 * it for the same reason: re-scoring a REMOVED video must not count that
 * removal as history.
 */
export async function rescoreVideo(subject: RescoreSubject, now: Date = new Date()): Promise<RescoreResult> {
  const admin = createAdminClient();
  const since = new Date(now.getTime() - DUPLICATE_WINDOW_MS).toISOString();

  const [creatorResult, priorResult, duplicateResult] = await Promise.all([
    admin.from("User").select('"createdAt"').eq("id", subject.creatorId).maybeSingle(),
    admin
      .from("Video")
      .select("status")
      .eq("creatorId", subject.creatorId)
      .neq("id", subject.id)
      .in("status", ["REMOVED", "REJECTED"])
      .limit(PRIOR_LIMIT),
    subject.title
      ? admin
          .from("Video")
          .select("id")
          .eq("creatorId", subject.creatorId)
          .eq("title", subject.title)
          .gte("createdAt", since)
          .neq("id", subject.id)
          .in("status", REVIEWABLE_STATUSES)
          .limit(1)
      : Promise.resolve({ data: [] as Array<{ id: string }>, error: null }),
  ]);

  const priorStatuses = (priorResult.data ?? []).map((row) => (row as { status: string }).status);
  const duplicate = (duplicateResult.data ?? [])[0] as { id?: string } | undefined;

  const assessment = assessVideoRisk({
    title: subject.title ?? "",
    description: subject.description ?? "",
    creatorCreatedAt: (creatorResult.data as { createdAt?: string } | null)?.createdAt ?? null,
    priorRemovals: priorStatuses.filter((status) => status === "REMOVED").length,
    priorRejections: priorStatuses.filter((status) => status === "REJECTED").length,
    duplicateOf: duplicate?.id ?? null,
    now,
  });

  const { write, decisionSource } = rescoreWrite(subject, assessment, now);
  const { error } = await admin.from("Video").update(write).eq("id", subject.id);
  if (error) throw error;

  return { assessment, write, decisionPreserved: decisionSource === "existing", decisionSource };
}
