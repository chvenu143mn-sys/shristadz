import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { PlanId, PlanStatus, Entitlements, Subscription } from "@/lib/entitlements/types";
import { PlanEntitlements, planEntitlements, isPlanId, PLAN_ORDER, PAID_PLAN_IDS } from "@/lib/entitlements/types";
import { DAILY_UPLOAD_LIMIT, parseAllowance, type UploadAllowance } from "@/lib/upload-policy";

export type { PlanId, PlanStatus, Entitlements, Subscription };
export { planEntitlements, isPlanId, PLAN_ORDER, PAID_PLAN_IDS };

/** Statuses that grant paid entitlements. Everything else falls back to FREE. */
const ENTITLED_STATUSES: ReadonlySet<PlanStatus> = new Set<PlanStatus>(["ACTIVE"]);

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
  if (!ENTITLED_STATUSES.has(sub.status)) return PlanEntitlements.FREE;
  return planEntitlements(sub.plan);
}

/**
 * Build the subscription from an ALREADY-READ `User` row, without a query.
 *
 * Same normalisation getSubscription() applies, so a caller already holding the
 * plan columns  -  get_my_flow_state is SECURITY DEFINER and returns the true
 * `User.plan` / `User.planStatus`  -  gets identical entitlements without paying a
 * second round-trip for a row it is literally holding.
 *
 * The three provider fields are not part of the plan decision surface and are
 * left null: pass this only where plan/status/limits are needed, never where
 * plan dates or a Razorpay reference are rendered.
 */
export function subscriptionFromPlanRow(plan: unknown, planStatus: unknown): Subscription {
  return {
    plan: isPlanId(plan) ? plan : "FREE",
    status: (planStatus as PlanStatus) ?? "NONE",
    startedAt: null,
    renewsAt: null,
    providerRef: null,
  };
}

export async function canViewAnalytics(userId: string): Promise<boolean> {
  return entitlementsFor(await getSubscription(userId)).analytics;
}

/** Current month key (UTC), matching reserve_video_upload() in SQL. */
export function currentPeriod(now: Date = new Date()): string {
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
}

/**
 * Raw used-count for the current month.
 *
 * Split out from getRemainingVideoQuota because the counter row does NOT
 * depend on the plan - only the LIMIT does. That makes the read eligible to
 * run in parallel with the plan lookup instead of queueing behind it, which
 * takes one round trip off the serial path of every authenticated page render.
 */
export async function readVideoUploadUsage(userId: string): Promise<number> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("UsageCounter")
    .select("used")
    .eq("userId", userId)
    .eq("period", currentPeriod())
    .eq("metric", "video_upload")
    .maybeSingle();

  if (error) throw error;
  return typeof data?.used === "number" ? data.used : 0;
}

/** UsageCounter row for the current month; a missing row means zero used. */
async function videoUploadUsage(userId: string, limit: number): Promise<{ used: number; limit: number; remaining: number }> {
  const used = await readVideoUploadUsage(userId);
  return { used, limit, remaining: Math.max(0, limit - used) };
}

/**
 * Remaining uploads this month. Reads the authoritative counter row; a missing
 * row means zero used (the counter is only created on first reservation).
 */
export async function getRemainingVideoQuota(
  userId: string,
  subscription?: Subscription
): Promise<{ used: number; limit: number; remaining: number }> {
  const sub = subscription ?? (await getSubscription(userId));
  return videoUploadUsage(userId, entitlementsFor(sub).videoLimit);
}

/**
 * Pre-check the upload allowance: the block reason, the monthly and daily
 * counters, the live strike count and the latest enforcing hold.
 *
 * A `null` result means "no opinion": the caller proceeds. That is the correct
 * direction for a pre-check, because the authoritative refusal lives inside
 * `create_upload_session`, which fails closed. A pre-check that failed closed
 * would turn one transient RPC error into a total upload outage.
 */
export async function resolveUploadAllowance(
  userId: string,
  planLimit: number,
  dailyLimit: number = DAILY_UPLOAD_LIMIT,
): Promise<UploadAllowance | null> {
  try {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("resolve_upload_allowance", {
      p_user_id: userId,
      p_plan_limit: planLimit,
      p_daily_limit: dailyLimit,
    });
    if (error) throw error;
    return parseAllowance(data);
  } catch (error) {
    console.error("[entitlements] resolve_upload_allowance failed", error);
    return null;
  }
}

/** Release a reserved slot when the upload produced no video. */
export async function releaseVideoUpload(userId: string): Promise<void> {
  const admin = createAdminClient();
  await admin.rpc("release_video_upload", { p_user_id: userId });
}

/**
 * Deal limit configuration per plan. FREE brands cannot post deals.
 */
export const DEAL_LIMITS: Record<PlanId, number> = {
  FREE: 0,
  PRO: 10,
  GOLD: 50,
  ELITE: 200,
};

/**
 * Deal slot functions - category-based slot management
 * Admins control slot quotas via DealCategory.slotCount
 * 
 * These functions are now implemented as RPCs in the database.
 * The entitlements.ts file provides helper functions for the main app.
 */

export type DealSlotInfo = {
  available: number;
  total: number;
  brandId: string | null;
};

/**
 * Check available slots for a category
 */
export async function getCategorySlots(categorySlug: string): Promise<DealSlotInfo | null> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("get_category_slots", {
    p_category_slug: categorySlug,
  });
  if (error) throw error;
  if (!data || !Array.isArray(data) || data.length === 0) return null;
  return data[0] as DealSlotInfo;
}

/**
 * Reserve a deal slot for a brand
 * Returns the slot ID if successful, null otherwise
 */
export async function reserveDealSlot(userId: string, categorySlug: string): Promise<string | null> {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("reserve_deal_post", {
    p_user_id: userId,
    p_category_slug: categorySlug,
  });
  if (error) throw error;
  return typeof data === "string" ? data : null;
}

/**
 * Release a reserved deal slot
 */
export async function releaseDealSlot(userId: string, categorySlug: string): Promise<void> {
  const admin = createAdminClient();
  await admin.rpc("release_deal_post", {
    p_user_id: userId,
    p_category_slug: categorySlug,
  });
}

/**
 * Mark a deal slot as used (when deal is published)
 */
export async function markDealSlotUsed(userId: string, categorySlug: string): Promise<void> {
  const admin = createAdminClient();
  await admin.rpc("mark_deal_used", {
    p_user_id: userId,
    p_category_slug: categorySlug,
  });
}

/**
 * Check if user can post deals based on their role
 * Slot availability is checked at reservation time
 */
export async function canPostDeal(userId: string): Promise<{ canPost: boolean; reason?: string }> {
  const admin = createAdminClient();
  
  // Check if user is a BRAND
  const { data: user, error: userError } = await admin
    .from("User")
    .select("role")
    .eq("id", userId)
    .maybeSingle();

  if (userError) throw userError;

  if (user?.role !== "BRAND") {
    return { canPost: false, reason: "Only brand accounts can post deals" };
  }

  return { canPost: true };
}

/** Legacy capacity check for backward compatibility */
export async function checkAndReserveDealSlot(userId: string): Promise<{ success: boolean; code?: string; error?: string }> {
  const { canPost, reason } = await canPostDeal(userId);
  if (!canPost) {
    return { success: false, code: "BRAND_ONLY", error: reason };
  }
  return { success: true };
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
async function creatorApprovalRequiredInternal(): Promise<boolean> {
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
  return String(data?.value ?? "").trim().toLowerCase() === "true";
}

/**
 * CANONICAL creator-capability predicate (spec §6):
 *   role ∈ {CREATOR, ADMIN} OR (role = 'BRAND' AND EXISTS an APPROVED CreatorApplication)
 * The application branch is ANY-ever-approved, NEVER "latest": approval is a
 * permanent grant mirroring role='CREATOR', so a later PENDING/REJECTED row
 * (submit dedupes PENDING/REVIEW only, and the RPC checks no role) must not revoke it.
 * Non-BRAND roles never touch the second query (role short-circuit).
 */
export async function hasCreatorCapability(userId: string, roleHint?: string | null): Promise<boolean> {
  const admin = createAdminClient();
  let role = roleHint ?? null;
  if (!roleHint) {
    const { data, error } = await admin.from("User").select("role").eq("id", userId).maybeSingle();
    if (error) throw error;
    role = data?.role ?? null;
  }
  if (role === "CREATOR" || role === "ADMIN") return true;
  if (role !== "BRAND") return false;
  const { data, error } = await admin
    .from("CreatorApplication").select("id")
    .eq("userId", userId).eq("status", "APPROVED").limit(1);
  if (error) throw error;
  return (data?.length ?? 0) > 0;
}

/** Legacy name kept for existing call sites; identical predicate. */
export async function isApprovedCreator(userId: string): Promise<boolean> {
  return hasCreatorCapability(userId);
}

export type UploadGateResult =
  | { ok: true; remaining: number }
  | {
      ok: false;
      code:
        | "CREATOR_APPROVAL_REQUIRED"
        | "APPLICATION_UNDER_REVIEW"
        | "ACCOUNT_ACTIVATION_PENDING"
        | "UPLOAD_LIMIT_REACHED";
      message: string;
    };

/**
 * The single gate every upload path must pass. Server-side only.
 *
 * Order matters: approval first (cheap, no reservation), then the quota read.
 * The reservation itself lives in `create_upload_session`, which is the only
 * writer of the monthly counter, so this gate never charges a slot.
 */
export async function creatorApprovalRequired(): Promise<boolean> {
  return creatorApprovalRequiredInternal();
}

export async function gateVideoUpload(
  userId: string,
  subscription?: Subscription,
): Promise<UploadGateResult> {
  if (await creatorApprovalRequiredInternal()) {
    if (!(await isApprovedCreator(userId))) {
      // Honest blocked-copy: distinguish never-applied from awaiting-review
      // from approved-but-not-yet-activated. Previously every state got
      // "Apply to become a creator"  -  including users whose application was
      // already approved on paper but whose role had not flipped yet.
      try {
        const admin = createAdminClient();
        const { data } = await admin
          .from("CreatorApplication")
          .select("status")
          .eq("userId", userId)
          .order("createdAt", { ascending: false })
          .limit(1)
          .maybeSingle();
        const appStatus = (data as { status?: unknown } | null)?.status;
        if (appStatus === "PENDING" || appStatus === "REVIEW") {
          return {
            ok: false,
            code: "APPLICATION_UNDER_REVIEW",
            message:
              "Your creator application is under review. You can upload as soon as it is approved.",
          };
        }
        if (appStatus === "APPROVED") {
          return {
            ok: false,
            code: "ACCOUNT_ACTIVATION_PENDING",
            message:
              "Your application was approved  -  creator access is being activated. Try again shortly.",
          };
        }
      } catch {
        // Application lookup is a courtesy; fall through to the default denial.
      }
      return {
        ok: false,
        code: "CREATOR_APPROVAL_REQUIRED",
        message: "Only approved creators can upload. Apply to become a creator.",
      };
    }
  }

  // One plan read serves the limit and the denial message. Callers that
  // already hold the subscription pass it in.
  const sub = subscription ?? (await getSubscription(userId));
  const limit = entitlementsFor(sub).videoLimit;

  const { remaining } = await videoUploadUsage(userId, limit);
  if (remaining <= 0) {
    return {
      ok: false,
      code: "UPLOAD_LIMIT_REACHED",
      message: `You have used all ${limit} uploads for this month. Upgrade to Pro for more.`,
    };
  }

  return { ok: true, remaining };
}