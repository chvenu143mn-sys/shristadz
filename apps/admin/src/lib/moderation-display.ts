/**
 * Display rules for the risk columns.
 *
 * `moderationDecision` — not `riskScore` — decides whether a row was ever
 * assessed. The publish hook always writes a decision (AUTO_PASS / AUTO_HELD /
 * AUTO_DUPLICATE) and a human judgement writes MANUAL_*, so a score of 0 with a
 * decision is a genuinely clean upload, while a null decision means the
 * assessment never ran (rows that predate the migration, or a publish-time
 * failure that was swallowed). Rendering both as "Risk 0" hides that
 * difference from the moderator.
 */
export type RiskLevel = "high" | "medium" | "low" | "unscored";

export type RiskPresentation = {
  scored: boolean;
  score: number | null;
  level: RiskLevel;
  /** Short badge/column text: "Risk 42" or "Not scored". */
  label: string;
  /** Hover explanation, including why a row carries no score. */
  title: string;
};

export const UNSCORED_RISK_TITLE =
  "No automated assessment on record: this upload predates risk scoring or the publish-time assessment did not run.";

/**
 * Text colour for a risk level. Lives here so the queue and the videos table
 * cannot drift apart; a surface that wants a distinct "clean" colour (the
 * detail page uses success) handles `low` itself.
 */
export function riskToneClass(level: RiskLevel): string {
  if (level === "high") return "text-error";
  if (level === "medium") return "text-warning";
  if (level === "unscored") return "text-ink-3";
  return "text-ink-2";
}

export function riskPresentation(
  riskScore: number | null | undefined,
  moderationDecision: string | null | undefined,
): RiskPresentation {
  const decision = typeof moderationDecision === "string" ? moderationDecision.trim() : "";
  if (decision === "") {
    return {
      scored: false,
      score: null,
      level: "unscored",
      label: "Not scored",
      title: UNSCORED_RISK_TITLE,
    };
  }

  const score =
    typeof riskScore === "number" && Number.isFinite(riskScore) ? Math.max(0, Math.round(riskScore)) : 0;

  return {
    scored: true,
    score,
    level: score >= 60 ? "high" : score >= 30 ? "medium" : "low",
    label: `Risk ${score}`,
    title: `${decision} · score ${score}/100`,
  };
}
