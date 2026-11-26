/**
 * Deterministic moderation risk scoring.
 *
 * This is deliberately NOT a classifier and NOT an auto-publish signal. It is a
 * pure, explainable function so that two things become possible on a platform
 * with thousands of uploads:
 *
 *   1. the review queue can be ordered by risk instead of raw recency;
 *   2. an operator can see WHY a row is at the top instead of guessing.
 *
 * Nothing here decides that a video may go live. Uploads still land in PENDING
 * and a human still approves them. The one hard rule is `duplicate_content`:
 * an exact re-upload of the same title by the same creator inside 24 hours is
 * flagged for duplicate review rather than entering the normal queue.
 *
 * Pure on purpose: no DB, no network, no clock of its own (`now` is injected),
 * so the score is reproducible and unit-testable.
 */

export const RISK_LABELS = [
  "duplicate_content",
  "contact_info",
  "spam_phrase",
  "shouting",
  "hashtag_stuffing",
  "short_caption",
  "new_account",
  "prior_removals",
  "prior_rejections",
] as const;

export type RiskLabel = (typeof RISK_LABELS)[number];

export type RiskDecision = "AUTO_PASS" | "AUTO_HELD" | "AUTO_DUPLICATE";

export type RiskInput = {
  title: string;
  description?: string | null;
  hashtags?: string[] | null;
  /** Creator account creation timestamp (ISO). */
  creatorCreatedAt?: string | null;
  /** How many of the creator's earlier videos were removed by moderation. */
  priorRemovals?: number | null;
  /** How many of the creator's earlier videos were rejected by moderation. */
  priorRejections?: number | null;
  /** True when an exact same-creator title duplicate exists in the last 24h. */
  duplicateOf?: string | null;
  /** Injectable clock so the function stays pure. */
  now?: Date;
};

export type RiskAssessment = {
  score: number;
  labels: RiskLabel[];
  reasons: string[];
  decision: RiskDecision;
};

const SPAM_PHRASES = [
  "whatsapp",
  "telegram",
  "dm me",
  "link in bio",
  "click here",
  "buy now",
  "free money",
  "giveaway",
  "loan approved",
  "instant loan",
  "casino",
  "betting",
  "satta",
  "porn",
  "nude",
  "sex video",
  "18+ only",
  "work from home",
  "earn from home",
  "no investment",
  "guaranteed returns",
] as const;

const PHONE_RE = /(?:\+?\d{1,3}[\s-]?)?(?:\d[\s-]?){9,12}\d/;
const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i;
const URL_RE = /\b(?:https?:\/\/|www\.)\S+/i;
const BARE_DOMAIN_RE = /\b[a-z0-9-]+\.(?:com|in|net|org|co|io|me|link|shop|store)\b/i;
const HASHTAG_RE = /#[a-z0-9_]+/gi;

const clamp = (value: number) => Math.max(0, Math.min(100, Math.round(value)));

function normalise(value: string): string {
  // Zero-width characters are a common way to smuggle a phrase past a text
  // filter ("buy\u200bnow"). They become a space so the phrase still matches.
  return value
    .replace(/[\u200b-\u200d\ufeff]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function upperRatio(text: string): number {
  const letters = text.replace(/[^a-z]/gi, "");
  if (letters.length < 12) return 0;
  const upper = letters.replace(/[^A-Z]/g, "").length;
  return upper / letters.length;
}

/**
 * Score a single submission. Weights are additive and capped, so a single
 * weak signal cannot bury a clean upload, and two independent strong signals
 * always reach the review-first band (>= 50).
 */
export function assessVideoRisk(input: RiskInput): RiskAssessment {
  const title = normalise(input.title ?? "");
  const description = normalise(input.description ?? "");
  const text = `${title}\n${description}`;
  const lowered = text.toLowerCase();
  const hashtags = (input.hashtags ?? []).filter(Boolean);
  const now = input.now ?? new Date();

  const labels: RiskLabel[] = [];
  const reasons: string[] = [];
  let score = 0;

  const add = (label: RiskLabel, weight: number, reason: string) => {
    if (labels.includes(label)) return;
    labels.push(label);
    reasons.push(reason);
    score += weight;
  };

  if (input.duplicateOf) {
    add(
      "duplicate_content",
      70,
      `Exact title re-uploaded by the same creator within 24h (matches ${input.duplicateOf.slice(0, 8)}…)`
    );
  }

  if (PHONE_RE.test(lowered) || EMAIL_RE.test(lowered) || URL_RE.test(lowered) || BARE_DOMAIN_RE.test(lowered)) {
    add("contact_info", 35, "Caption contains a phone number, email address or external link");
  }

  const matchedPhrases = SPAM_PHRASES.filter((phrase) => lowered.includes(phrase));
  if (matchedPhrases.length > 0) {
    add(
      "spam_phrase",
      Math.min(50, 20 + (matchedPhrases.length - 1) * 10),
      `Promotional or prohibited phrasing: ${matchedPhrases.slice(0, 3).join(", ")}`
    );
  }

  if (upperRatio(title) >= 0.7) {
    add("shouting", 10, "Title is almost entirely capital letters");
  }

  const hashtagCount = Math.max(hashtags.length, (text.match(HASHTAG_RE) ?? []).length);
  if (hashtagCount > 10) {
    add("hashtag_stuffing", 10, `${hashtagCount} hashtags — likely keyword stuffing`);
  }

  if (title.length > 0 && title.length < 3) {
    add("short_caption", 10, "Caption is shorter than 3 characters");
  }

  if (input.creatorCreatedAt) {
    const created = new Date(input.creatorCreatedAt).getTime();
    if (Number.isFinite(created) && now.getTime() - created < 24 * 60 * 60 * 1000) {
      add("new_account", 15, "Creator account is less than 24 hours old");
    }
  }

  const removals = Math.max(0, input.priorRemovals ?? 0);
  if (removals > 0) {
    add("prior_removals", Math.min(30, removals * 15), `${removals} earlier video(s) removed by moderation`);
  }

  const rejections = Math.max(0, input.priorRejections ?? 0);
  if (rejections > 0) {
    add("prior_rejections", Math.min(15, rejections * 5), `${rejections} earlier video(s) rejected at review`);
  }

  score = clamp(score);

  const decision: RiskDecision = input.duplicateOf
    ? "AUTO_DUPLICATE"
    : score >= 50
      ? "AUTO_HELD"
      : "AUTO_PASS";

  return { score, labels, reasons, decision };
}
