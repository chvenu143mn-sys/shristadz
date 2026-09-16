import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * The single authoritative source of plan entitlements.
 *
 * Nothing else may compute limits. The client may DISPLAY these values but
 * must never be trusted to supply them: no request body, query param, cookie,
 * localStorage value or React state is ever accepted as authoritative for
 * plan, quota, or feature access.
 */

export type PlanId = "FREE" | "PRO" | "ELITE";

export type PlanStatus =
  | "NONE"
  | "ACTIVE"
  | "PAST_DUE"
  | "CANCELLED"
  | "EXPIRED"
  | "REFUNDED"
  | "CHARGEBACK";

export type Entitlements = {
  /** Max video uploads per calendar month (UTC). */
  videoLimit: number;
  /** Whether creator analytics are readable. */
  analytics: boolean;
  /** Max upload resolution tier. */
  maxResolution: "720p" | "1080p";
  /** Priority moderation queue. */
  priorityModeration: boolean;
  /** Verified creator badge. */
  verifiedBadge: boolean;
};

export type Subscription = {
  plan: PlanId;
  status: PlanStatus;
  startedAt: string | null;
  renewsAt: string | null;
  providerRef: string | null;
};

/**
 * Plan configuration. ONE place. If a limit changes, it changes here and
 * nowhere else — this is what prevents entitlement drift between the upload
 * gate, the UI, and the admin panel.
 */
const PLAN_ENTITLEMENTS: Record<PlanId, Entitlements> = {
  FREE: {
    videoLimit: 4,
    analytics: false,
    maxResolution: "720p",
    priorityModeration: false,
    verifiedBadge: false,
  },
  PRO: {
    videoLimit: 20,
    analytics: true,
    maxResolution: "1080p",
    priorityModeration: true,
    verifiedBadge: true,
  },
  ELITE: {
    videoLimit: 1000,
    analytics: true,
    maxResolution: "1080p",
    priorityModeration: true,
    verifiedBadge: true,
  },
};

/** Statuses that grant paid entitlements. Everything else falls back to FREE. */
const ENTITLED_STATUSES: ReadonlySet<PlanStatus> = new Set<PlanStatus>(["ACTIVE"]);

export function planEntitlements(plan: PlanId): Entitlements {
  return PLAN_ENTITLEMENTS[plan] ?? PLAN_ENTITLEMENTS.FREE;
}

export function isPlanId(value: unknown): value is PlanId {
  return value === "FREE" || value === "PRO" || value === "ELITE";
}

/**
 * Resolve a user's subscription from the database. Server-only.
 *
 * Entitlement is derived from BOTH plan and status: a PRO plan whose status is
 * PAST_DUE / CANCELLED / EXPIRED / REFUNDED / CHARGEBACK grants FREE
 * entitlements, so access ends according to authoritative state rather than
 * merely the last plan written.
 */
export async function getSubscription(userId: string): Promise<Subscription> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("User")
    .select('plan, "planStatus", "planStartedAt", "planRenewsAt", "planRef"')
    .eq("id", userId)
    .maybeSingle();

  if (error) throw error;

  const plan = isPlanId(data?.plan) ? data.plan : "FREE";
  const status = (data?.planStatus as PlanStatus) ?? "NONE";

  return {
    plan,
    status,
    startedAt: (data?.planStartedAt as string | null) ?? null,
    renewsAt: (data?.planRenewsAt as string | null) ?? null,
    providerRef: (data?.planRef as string | null) ?? null,
  };
}

/** Entitlements for a resolved subscription, downgrading non-entitled statuses. */
export function entitlementsFor(sub: Subscription): Entitlements {
  if (!ENTITLED_STATUSES.has(sub.status)) return PLAN_ENTITLEMENTS.FREE;
  return planEntitlements(sub.plan);
}

export async function getEntitlements(userId: string): Promise<Entitlements> {
  return entitlementsFor(await getSubscription(userId));
}

export async function canViewAnalytics(userId: string): Promise<boolean> {
  return (await getEntitlements(userId)).analytics;
}

export async function canUploadVideo(userId: string): Promise<boolean> {
  const { remaining } = await getRemainingVideoQuota(userId);
  return remaining > 0;
}

/** Current month key (UTC), matching reserve_video_upload() in SQL. */
export function currentPeriod(now: Date = new Date()): string {
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
}

/**
 * Remaining uploads this month. Reads the authoritative counter row; a missing
 * row means zero used (the counter is only created on first reservation).
 */
export async function getRemainingVideoQuota(
  userId: string
): Promise<{ used: number; limit: number; remaining: number }> {
  const sub = await getSubscription(userId);
  const limit = entitlementsFor(sub).videoLimit;

  const admin = createAdminClient();
  const { data, error } = await admin
    .from("UsageCounter")
    .select("used")
    .eq("userId", userId)
    .eq("period", currentPeriod())
    .eq("metric", "video_upload")
    .maybeSingle();

  if (error) throw error;

  const used = typeof data?.used === "number" ? data.used : 0;
  return { used, limit, remaining: Math.max(0, limit - used) };
}

/**
 * Atomically reserve one upload slot. Returns false when the plan limit is
 * already reached — callers must not proceed.
 *
 * The limit is passed from here (the single config source) into the SQL
 * function, which performs the check-and-increment under a row lock so
 * concurrent requests cannot both consume the last slot.
 */
export async function reserveVideoUpload(userId: string): Promise<boolean> {
  const { limit } = await getRemainingVideoQuota(userId);
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("reserve_video_upload", {
    p_user_id: userId,
    p_limit: limit,
  });
  if (error) throw error;
  return data === true;
}

/** Release a reserved slot when the upload produced no video. */
export async function releaseVideoUpload(userId: string): Promise<void> {
  const admin = createAdminClient();
  await admin.rpc("release_video_upload", { p_user_id: userId });
}

/**
 * Creator approval gate.
 *
 * Controlled by the `creator_approval_required` AppSetting so enabling
 * approval is a config change, not a deploy. When the row is absent the gate
 * is OFF, preserving existing behaviour. On a read error the gate fails
 * CLOSED: "only approved creators upload" is the intent, and a DB error would
 * break the subsequent upload-session RPC anyway.
 */
async function creatorApprovalRequired(): Promise<boolean> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("AppSetting")
    .select("value")
    .eq("key", "creator_approval_required")
    .maybeSingle();

  if (error) {
    console.error("[entitlements] creator_approval_required read failed", error.message);
    return true;
  }
  return data?.value === true || data?.value === "true";
}

export async function isApprovedCreator(userId: string): Promise<boolean> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("User")
    .select("role")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw error;
  return data?.role === "CREATOR";
}

export type UploadGateResult =
  | { ok: true; remaining: number }
  | {
      ok: false;
      code: "CREATOR_APPROVAL_REQUIRED" | "UPLOAD_LIMIT_REACHED";
      message: string;
    };

/**
 * The single gate every upload path must pass. Server-side only.
 *
 * Order matters: approval first (cheap, no reservation), then the atomic
 * quota reservation. A caller that reserves and then fails must call
 * releaseVideoUpload() so an abandoned upload does not consume the slot.
 */
export async function gateVideoUpload(userId: string): Promise<UploadGateResult> {
  if (await creatorApprovalRequired()) {
    if (!(await isApprovedCreator(userId))) {
      return {
        ok: false,
        code: "CREATOR_APPROVAL_REQUIRED",
        message: "Only approved creators can upload. Apply to become a creator.",
      };
    }
  }

  const reserved = await reserveVideoUpload(userId);
  if (!reserved) {
    const { limit } = await getRemainingVideoQuota(userId);
    return {
      ok: false,
      code: "UPLOAD_LIMIT_REACHED",
      message: `You have used all ${limit} uploads for this month. Upgrade to Pro for more.`,
    };
  }

  const { remaining } = await getRemainingVideoQuota(userId);
  return { ok: true, remaining };
}
