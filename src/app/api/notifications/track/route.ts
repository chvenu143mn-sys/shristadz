import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { rateLimit, rateLimitedResponse, ipKey } from "@/lib/rate-limit";

const ALLOWED_EVENTS = new Set(["shown", "opened", "clicked", "dismissed"]);

/**
 * `record_notification_event` raises these for ids the caller has no business
 * acting on:
 *   'Notification not found' — the row is gone (e.g. GF-04's like-dedupe DELETEs
 *                              the superseded duplicate while the push is still
 *                              in the tray)
 *   'Forbidden'              — the row exists but belongs to another user
 *
 * Both map to the same 404 on purpose. Distinguishing them would make this
 * endpoint an existence oracle: an authenticated caller could tell "this
 * notification id is real, but not mine" (403/500) from "no such id" (404) and
 * confirm ids they have no access to. Returning one answer for both leaks
 * nothing. Treating them as client errors also keeps authorization decisions
 * and stale-row bookkeeping out of the 5xx log stream, where a genuine RPC
 * failure needs to stand out.
 */
const UNREACHABLE_NOTIFICATION_RE = /not found|forbidden/i;

export async function POST(request: Request) {
  const rl = await rateLimit({ key: `notif_track:${ipKey(request)}`, limit: 120, windowMs: 60_000 });
  if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { notificationId?: unknown; eventType?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const notificationId =
    typeof body?.notificationId === "string" && body.notificationId.length > 0
      ? body.notificationId.slice(0, 64)
      : null;
  const eventType = typeof body?.eventType === "string" ? body.eventType : null;

  if (!notificationId || !eventType || !ALLOWED_EVENTS.has(eventType)) {
    return NextResponse.json({ error: "notificationId and eventType required" }, { status: 400 });
  }

  const { error } = await supabase.rpc("record_notification_event", {
    p_notification_id: notificationId,
    p_event_type: eventType,
  });

  if (error) {
    // A notification the caller cannot act on is ordinary, not exceptional —
    // see UNREACHABLE_NOTIFICATION_RE above for why both "gone" and "not yours"
    // answer 404 with a single, non-enumerating message.
    if (UNREACHABLE_NOTIFICATION_RE.test(error.message ?? "")) {
      return NextResponse.json({ error: "Notification not found" }, { status: 404 });
    }
    return NextResponse.json({ error: "Failed to record event" }, { status: 500 });
  }

  // Engagement events also stamp the delivery ledger so per-device
  // opened/clicked stats are driven by real interactions. The ledger has
  // deny-all RLS, so this goes through a SECURITY DEFINER RPC
  // (touch_notification_delivery_engagement) that guards recipient ownership.
  if (eventType === "opened" || eventType === "clicked") {
    try {
      const { error: stampErr } = await supabase.rpc(
        "touch_notification_delivery_engagement",
        {
          p_notification_id: notificationId,
          p_user_id: user.id,
          p_event_type: eventType,
        }
      );
      if (stampErr) {
        console.error("[track] delivery ledger stamp failed:", stampErr);
      }
    } catch (err) {
      // The event record already succeeded; a secondary ledger failure must
      // not fail the acknowledgement.
      console.error("[track] delivery ledger update failed:", err);
    }
  }

  return NextResponse.json({ ok: true });
}
