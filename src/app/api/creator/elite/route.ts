import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { rateLimit, rateLimitedResponse, ELITE_REQUEST } from "@/lib/rate-limit";
import { getSubscription } from "@/lib/entitlements";
import { cancelSubscriptionAtCycleEnd } from "@/lib/razorpay";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Elite is requested, never bought: `checkout` 404s on ELITE by design and must
 * keep doing so. An admin grants it with an explicit duration, and a creator
 * already paying for Silver or Gold keeps that plan until they accept the
 * switch  -  so `accept` is the only action here that can end a paid plan.
 */
type GrantState = "none" | "REQUESTED" | "OFFERED" | "ACTIVE" | "REJECTED" | "DECLINED" | "EXPIRED" | "REVOKED";

// The RPC's generated row type widens `state` to `string`. The DB CHECK
// constrains it to these values, but narrowing instead of casting means an
// unseen value falls back to "none" (shows the request CTA) rather than
// leaking a string the UI has no branch for.
const KNOWN_STATES = new Set<string>([
  "REQUESTED",
  "OFFERED",
  "ACTIVE",
  "REJECTED",
  "DECLINED",
  "EXPIRED",
  "REVOKED",
]);

function asGrantState(raw: unknown): GrantState {
  return typeof raw === "string" && KNOWN_STATES.has(raw) ? (raw as GrantState) : "none";
}

function error(code: string, message: string, status: number) {
  return NextResponse.json({ error: { code, message } }, { status });
}

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) return error("UNAUTHORIZED", "Sign in to continue", 401);

    const supabase = await createClient();
    const { data, error: rpcError } = await supabase.rpc("get_my_elite_grant");
    if (rpcError) throw rpcError;

    const grant = Array.isArray(data) && data.length > 0 ? data[0] : null;
    const state = asGrantState(grant?.state);

    return NextResponse.json({ grant, state });
  } catch (err) {
    console.error("[creator/elite] GET error:", err);
    return error("INTERNAL", "Failed to load Elite status", 500);
  }
}

export async function POST(request: Request) {
  try {
    const user = await getCurrentUser();
    if (!user) return error("UNAUTHORIZED", "Sign in to continue", 401);

    const rateCheck = await rateLimit({ key: `elite:user:${user.id}`, ...ELITE_REQUEST });
    if (!rateCheck.ok) {
      return rateLimitedResponse(rateCheck.retryAfterMs ?? 3_600_000, "Too many attempts, try again later");
    }

    const body = await request.json().catch(() => ({}));
    const action: unknown = body.action;
    if (action !== "request" && action !== "accept" && action !== "decline") {
      return error("VALIDATION", "Unknown action", 400);
    }

    const supabase = await createClient();

    if (action === "request") {
      const note = typeof body.note === "string" ? body.note.slice(0, 500) : null;
      const { data, error: rpcError } = await supabase.rpc("submit_elite_request", {
        p_note: note,
      });
      if (rpcError) {
        const message = String(rpcError.message ?? rpcError);
        if (/already have an open/i.test(message)) return error("CONFLICT", message, 409);
        if (/only approved creators/i.test(message)) return error("FORBIDDEN", message, 403);
        console.error("[creator/elite] request error:", rpcError);
        return error("SUBMIT_FAILED", "Could not submit your Elite request", 500);
      }
      return NextResponse.json({ data }, { status: 201 });
    }

    // accept / decline need the grant row: the id is the caller's, and accept
    // must cancel the Razorpay sub it is surrendering.
    const id = typeof body.id === "string" ? body.id : null;
    if (!id) return error("VALIDATION", "A grant id is required", 400);

    if (action === "decline") {
      const { data, error: rpcError } = await supabase.rpc("decline_elite_offer", { p_id: id });
      if (rpcError) {
        const message = String(rpcError.message ?? rpcError);
        if (/no Elite offer/i.test(message)) return error("NOT_FOUND", message, 404);
        console.error("[creator/elite] decline error:", rpcError);
        return error("SUBMIT_FAILED", "Could not decline the offer", 500);
      }
      return NextResponse.json({ data });
    }

    // Accept. Read the providerRef first: the RPC flips the plan, after which
    // the old subscription id is no longer discoverable from local state.
    const subscription = await getSubscription(user.id);
    const providerRef = subscription?.providerRef ?? null;

    const { data, error: rpcError } = await supabase.rpc("accept_elite_offer", { p_id: id });
    if (rpcError) {
      const message = String(rpcError.message ?? rpcError);
      if (/no Elite offer|expired/i.test(message)) return error("NOT_FOUND", message, 404);
      console.error("[creator/elite] accept error:", rpcError);
      return error("SUBMIT_FAILED", "Could not accept the offer", 500);
    }

    // Best-effort, after the switch has committed. A leaked sub that bills a
    // plan they no longer hold is worse than a loud log, so never fail the
    // accepted switch on a Razorpay error.
    let cancelled: boolean | null = null;
    if (providerRef) {
      cancelled = await cancelSubscriptionAtCycleEnd(providerRef, { immediate: true });
      if (!cancelled) {
        console.error("[creator/elite] accepted but Razorpay cancel FAILED:", {
          userId: user.id,
          grantId: id,
          providerRef,
        });
      }
    }

    return NextResponse.json({ data, razorpayCancelled: cancelled });
  } catch (err) {
    console.error("[creator/elite] POST error:", err);
    return error("INTERNAL", "Failed to update Elite status", 500);
  }
}
