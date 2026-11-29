import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAuth } from "@/lib/session";
import { clampLimit, isValidGuid } from "@/lib/validate";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { applyHeaders, noStoreHeaders } from "@/lib/http";

export async function GET(request: NextRequest) {
  try {
    const ip = ipKey(request);
    const rl = await rateLimit({ key: `notifications-get:${ip}`, limit: 30, windowMs: 60_000 });
    if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);

    const user = await requireAuth();
    const supabase = await createClient();
    const { searchParams } = new URL(request.url);
    const cursor = searchParams.get("cursor");
    const limit = clampLimit(searchParams.get("limit"));
    const enriched = searchParams.get("enriched") === "1";

    let cursorTs: string | null = null;
    let cursorId: string | null = null;
    if (cursor) {
      // "<timestamp>|<id>"; a malformed cursor must not reach PostgREST (4xx
      // surfaced as a generic 500), so it degrades to the first page.
      const [ts, id] = cursor.split("|");
      if (ts && id && !Number.isNaN(Date.parse(ts)) && isValidGuid(id)) {
        cursorTs = ts;
        cursorId = id;
      }
    }

    // Enriched feed (activity page): actor avatars + video thumbnails for
    // Instagram-style rows. Falls back to the plain RPC on older deployments.
    if (enriched) {
      const { data, error } = await supabase.rpc("get_notifications_feed", {
        p_cursor_ts: cursorTs ?? undefined,
        p_cursor_id: cursorId ?? undefined,
        p_limit: limit,
      });
      if (!error) {
        const feed = data as { notifications?: unknown; nextCursor?: unknown } | null;
        return applyHeaders(
          NextResponse.json({
            notifications: Array.isArray(feed?.notifications) ? feed.notifications : [],
            nextCursor: typeof feed?.nextCursor === "string" ? feed.nextCursor : undefined,
          }),
          noStoreHeaders()
        );
      }
      if (!/nonexistent|does not exist|PGRST202/i.test(error.message)) throw error;
    }

    const { data, error } = await supabase.rpc("get_notifications_page", {
      p_cursor_ts: cursorTs ?? undefined,
      p_cursor_id: cursorId ?? undefined,
      p_limit: limit,
    });
    if (error) throw error;

    const page = data as { notifications?: unknown; nextCursor?: unknown } | null;
    return applyHeaders(
      NextResponse.json({
        notifications: Array.isArray(page?.notifications) ? page.notifications : [],
        nextCursor: typeof page?.nextCursor === "string" ? page.nextCursor : undefined,
      }),
      noStoreHeaders()
    );
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Notifications API error:", error);
    return NextResponse.json({ error: "Failed to fetch notifications" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const ip = ipKey(request);
    const rl = await rateLimit({ key: `notifications-patch:${ip}`, limit: 20, windowMs: 60_000 });
    if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);

    const user = await requireAuth();
    const supabase = await createClient();
    const body = await request.json().catch(() => null);

    // Mark-all-read: same owner-scoped update without an id list, so the
    // activity page no longer has to enumerate up to 50 ids per call.
    if (body?.markAllRead === true) {
      const { data: updatedRows, error } = await supabase
        .from("Notification")
        .update({ isRead: true })
        .eq("userId", user.id)
        .eq("isRead", false)
        .select("id");

      if (error) throw error;

      return NextResponse.json({ success: true, markAllRead: true, updated: updatedRows?.length ?? 0 });
    }

    const rawIds = body?.notificationIds;

    if (!Array.isArray(rawIds) || rawIds.length === 0 || rawIds.length > 50) {
      return NextResponse.json({ error: "notificationIds required" }, { status: 400 });
    }
    // Notification.id is a text column, NOT a uuid: every live row happens to
    // be uuid-shaped (140/140, all length 36) but the column itself is text, so
    // nothing in the database enforces the format. Rejecting a value outside
    // the [a-zA-Z0-9-] charset is therefore an application-level invariant, not
    // a cast guard. Keep it: an out-of-charset id is a bug or a probe, never a
    // value a legitimate caller sends.
    const notificationIds = rawIds.filter(
      (id): id is string => typeof id === "string" && id.length > 0 && id.length <= 64 && isValidGuid(id)
    );

    if (notificationIds.length === 0) {
      return NextResponse.json({ error: "notificationIds required" }, { status: 400 });
    }

    const { data: updatedRows, error } = await supabase
      .from("Notification")
      .update({ isRead: true })
      .eq("userId", user.id)
      .in("id", notificationIds)
      .select("id");

    if (error) throw error;

    return NextResponse.json({ success: true, updated: updatedRows?.length ?? 0 });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Notifications PATCH error:", error);
    return NextResponse.json({ error: "Failed to mark notifications read" }, { status: 500 });
  }
}