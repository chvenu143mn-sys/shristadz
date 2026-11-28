/**
 * Upload policy: the one place the plan upload limits, the daily limit, the
 * block vocabulary and their copy live.
 *
 * This module has no imports so `apps/admin/src/lib/upload-policy.ts` can be a
 * byte-identical copy, which `npm run verify:lib-fork` enforces. The admin app
 * needs `planVideoLimit` and `DAILY_UPLOAD_LIMIT` to pass the two limit
 * arguments to `admin_creator_trust`; without a shared copy it would need its
 * own plan-to-limit map, which is the second authority this module forbids.
 */

/** Plan upload limits. The single plan-to-limit authority. */
export const PLAN_VIDEO_LIMITS = {
  FREE: 4,
  PRO: 20,
  GOLD: 60,
  ELITE: 100,
} as const;

export type UploadPlan = keyof typeof PLAN_VIDEO_LIMITS;

export function planVideoLimit(plan: string | null | undefined): number {
  return PLAN_VIDEO_LIMITS[plan as UploadPlan] ?? PLAN_VIDEO_LIMITS.FREE;
}

/** Videos an account may start per UTC day, independent of plan. */
export const DAILY_UPLOAD_LIMIT = 20;

export type UploadBlockCode =
  | "ACCOUNT_SUSPENDED"
  | "UPLOAD_HOLD"
  | "PLAN_QUOTA_EXHAUSTED"
  | "DAILY_LIMIT_REACHED";

export type UploadAllowance = {
  reason: UploadBlockCode | null;
  holdEndsAt: string | null;
  monthly: { used: number; limit: number; remaining: number };
  daily: { used: number; limit: number; remaining: number };
  liveStrikes: number;
  autoPublishEligible: boolean;
  approvalsSinceStrike: number;
  hold: {
    startsAt: string;
    endsAt: string;
    source: "ADMIN" | "STRIKE_THRESHOLD";
    reason: string;
  } | null;
};

/** HTTP status per block code, matching what the upload route answered before. */
export const UPLOAD_BLOCK_STATUS: Record<UploadBlockCode, number> = {
  ACCOUNT_SUSPENDED: 403,
  UPLOAD_HOLD: 403,
  PLAN_QUOTA_EXHAUSTED: 429,
  DAILY_LIMIT_REACHED: 429,
};

function formatDay(value: string): string {
  return new Date(value).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** One sentence per block code, naming the number or the date. */
export const UPLOAD_BLOCK_MESSAGES: Record<
  UploadBlockCode,
  (allowance: UploadAllowance) => string
> = {
  ACCOUNT_SUSPENDED: () =>
    "Your account is suspended. Contact support to restore uploads.",
  UPLOAD_HOLD: (allowance) =>
    `Uploads are paused until ${formatDay(allowance.holdEndsAt as string)}.`,
  PLAN_QUOTA_EXHAUSTED: (allowance) =>
    `You have used all ${allowance.monthly.limit} uploads included in your plan this month.`,
  DAILY_LIMIT_REACHED: () =>
    `You can upload ${DAILY_UPLOAD_LIMIT} videos per day. Try again tomorrow.`,
};

const BLOCK_CODES: ReadonlySet<string> = new Set<UploadBlockCode>([
  "ACCOUNT_SUSPENDED",
  "UPLOAD_HOLD",
  "PLAN_QUOTA_EXHAUSTED",
  "DAILY_LIMIT_REACHED",
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isBlockCode(value: unknown): value is UploadBlockCode {
  return typeof value === "string" && BLOCK_CODES.has(value);
}

function readCount(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function readBucket(value: unknown): { used: number; limit: number; remaining: number } | null {
  if (!isRecord(value)) return null;
  const used = readCount(value.used);
  const limit = readCount(value.limit);
  const remaining = readCount(value.remaining);
  if (used === null || limit === null || remaining === null) return null;
  return { used, limit, remaining };
}

/**
 * Narrow the untyped `jsonb` that `resolve_upload_allowance` returns.
 *
 * `reason` alone decides behaviour, but the copy reads the other fields, so a
 * half-populated object would render "undefined of undefined". Any shape
 * mismatch returns `null` rather than a partial object.
 */
export function parseAllowance(value: unknown): UploadAllowance | null {
  if (!isRecord(value)) return null;

  const reason = value.reason;
  if (reason !== null && !isBlockCode(reason)) return null;

  const holdEndsAt = value.holdEndsAt;
  if (holdEndsAt !== null && typeof holdEndsAt !== "string") return null;
  if (reason === "UPLOAD_HOLD" && typeof holdEndsAt !== "string") return null;

  const monthly = readBucket(value.monthly);
  const daily = readBucket(value.daily);
  if (!monthly || !daily) return null;

  const liveStrikes = readCount(value.liveStrikes);
  const approvalsSinceStrike = readCount(value.approvalsSinceStrike);
  if (liveStrikes === null || approvalsSinceStrike === null) return null;
  if (typeof value.autoPublishEligible !== "boolean") return null;

  let hold: UploadAllowance["hold"] = null;
  if (value.hold !== null && value.hold !== undefined) {
    if (!isRecord(value.hold)) return null;
    const { startsAt, endsAt, source, reason: holdReason } = value.hold;
    if (typeof startsAt !== "string" || typeof endsAt !== "string") return null;
    if (source !== "ADMIN" && source !== "STRIKE_THRESHOLD") return null;
    if (typeof holdReason !== "string") return null;
    hold = { startsAt, endsAt, source, reason: holdReason };
  }

  return {
    reason,
    holdEndsAt,
    monthly,
    daily,
    liveStrikes,
    autoPublishEligible: value.autoPublishEligible,
    approvalsSinceStrike,
    hold,
  };
}

export type UploadSessionResult = {
  ok: boolean;
  reason?: UploadBlockCode;
  replayed?: boolean;
};

/**
 * Narrow `create_upload_session`'s reply so the route's failure branch cannot
 * read `undefined` as "allowed". A missing `ok` is not-ok.
 */
export function parseUploadSession(value: unknown): UploadSessionResult | null {
  if (!isRecord(value)) return null;

  if (typeof value.ok !== "boolean") return null;

  const reason = value.reason;
  if (reason !== undefined && reason !== null && !isBlockCode(reason)) return null;

  const replayed = value.replayed;
  if (replayed !== undefined && replayed !== null && typeof replayed !== "boolean") {
    return null;
  }

  return {
    ok: value.ok,
    ...(isBlockCode(reason) ? { reason } : {}),
    ...(typeof replayed === "boolean" ? { replayed } : {}),
  };
}
