import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { entitlementsFor, getSubscription, resolveUploadAllowance } from "@/lib/entitlements";
import {
  AUTO_PUBLISH_APPROVALS,
  STRIKE_WINDOW_DAYS,
  STRIKES_BEFORE_HOLD,
  TRUST_COPY,
} from "@/lib/creator-trust";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * The creator's own read of their trust state and upload allowance.
 *
 * The threshold numbers and the copy strings ride the payload: the page is a
 * client component, and the admin tree cannot import this module either, so
 * this response is the single source both surfaces read.
 *
 * `allowance: null` (RPC failure) answers 200, not 500: the page renders
 * "unavailable, try again", which is true, instead of an error page.
 */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: { code: "UNAUTHORIZED", message: "Sign in to continue" } },
      { status: 401 }
    );
  }

  const rl = await rateLimit({ key: `creator-status:${ipKey(request)}`, limit: 60, windowMs: 60_000 });
  if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);

  const sub = await getSubscription(user.id);
  const allowance = await resolveUploadAllowance(user.id, entitlementsFor(sub).videoLimit);

  // The allowance payload carries the approval streak but not whether any
  // moderation verdict exists at all, and "0 of 10" would read as a failure to
  // a creator who has never been reviewed. One head count separates the two.
  let verdictCount: number | null = null;
  try {
    const { count } = await createAdminClient()
      .from("CreatorModerationVerdict")
      .select("id", { count: "exact", head: true })
      .eq("creatorId", user.id);
    verdictCount = count ?? 0;
  } catch (error) {
    console.error("[me/creator-status] verdict count failed", error);
  }

  return NextResponse.json({
    allowance,
    verdictCount,
    thresholds: {
      approvals: AUTO_PUBLISH_APPROVALS,
      strikeWindowDays: STRIKE_WINDOW_DAYS,
      strikesBeforeHold: STRIKES_BEFORE_HOLD,
    },
    copy: {
      eligible: TRUST_COPY.eligible,
      progress: allowance ? TRUST_COPY.progress(allowance.approvalsSinceStrike) : null,
      decay: TRUST_COPY.decay,
    },
  });
}
