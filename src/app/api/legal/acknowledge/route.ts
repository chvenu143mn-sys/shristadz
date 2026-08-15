import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAuth } from "@/lib/session";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { acknowledgeLegalUpdate } from "@/lib/legal";

export async function POST(request: NextRequest) {
  try {
    const ip = ipKey(request);
    const rl = await rateLimit({ key: `legal-ack:${ip}`, limit: 20, windowMs: 60_000 });
    if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);

    const user = await requireAuth();
    const supabase = await createClient();

    const body = await request.json().catch(() => null);
    const notificationId = body?.notificationId;

    if (typeof notificationId !== "string" || notificationId.length === 0) {
      return NextResponse.json({ error: "notificationId required" }, { status: 400 });
    }

    const result = await acknowledgeLegalUpdate(supabase, notificationId);

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Legal acknowledge API error:", error);
    return NextResponse.json({ error: "Failed to acknowledge legal update" }, { status: 500 });
  }
}
