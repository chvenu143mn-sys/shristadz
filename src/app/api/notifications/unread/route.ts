import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAuth } from "@/lib/session";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { applyHeaders, noStoreHeaders } from "@/lib/http";

export async function GET(request: NextRequest) {
  try {
    const ip = ipKey(request);
    const rl = await rateLimit({ key: `notifications-unread:${ip}`, limit: 30, windowMs: 60_000 });
    if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);

    await requireAuth();
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("get_unread_notification_count");
    if (error) throw error;

    return applyHeaders(NextResponse.json({ count: Number(data ?? 0) }), noStoreHeaders());
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Unread count API error:", error);
    return NextResponse.json({ error: "Failed to fetch unread count" }, { status: 500 });
  }
}
