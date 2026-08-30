import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { rateLimit, rateLimitedResponse } from "@/lib/rate-limit";

const ALLOWED_EVENTS = new Set(["shown", "opened", "clicked", "dismissed"]);

export async function POST(request: Request) {
  const rl = await rateLimit({ key: `notif_track:${request.headers.get("x-real-ip") || "anon"}`, limit: 120, windowMs: 60_000 });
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
    return NextResponse.json({ error: "Failed to record event" }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
