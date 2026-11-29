import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAuth } from "@/lib/session";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { applyHeaders, noStoreHeaders } from "@/lib/http";

export async function GET(request: NextRequest) {
  try {
    const ip = ipKey(request);
    const rl = await rateLimit({ key: `quiet-hours-get:${ip}`, limit: 30, windowMs: 60_000 });
    if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);

    const user = await requireAuth();
    const userRl = await rateLimit({ key: `quiet-hours-get:user:${user.id}`, limit: 30, windowMs: 60_000 });
    if (!userRl.ok) return rateLimitedResponse(userRl.retryAfterMs ?? 60_000);

    const supabase = await createClient();
    const { data, error } = await supabase.rpc("get_my_quiet_hours");
    if (error) throw error;

    return applyHeaders(NextResponse.json(data ?? {}), noStoreHeaders());
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Quiet hours GET error:", error);
    return NextResponse.json({ error: "Failed to load quiet hours" }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    const ip = ipKey(request);
    const rl = await rateLimit({ key: `quiet-hours-put:${ip}`, limit: 20, windowMs: 60_000 });
    if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);

    await requireAuth();
    const body = await request.json().catch(() => ({}));
    const enabled = body?.enabled === true;
    const timezone = typeof body?.timezone === "string" ? body.timezone.slice(0, 64) : "UTC";
    const startMinute = Number.isInteger(body?.startMinute) ? Math.min(Math.max(body.startMinute, 0), 1439) : 1320;
    const endMinute = Number.isInteger(body?.endMinute) ? Math.min(Math.max(body.endMinute, 0), 1439) : 480;
    const days = Array.isArray(body?.days)
      ? body.days.filter((d: number) => Number.isInteger(d) && d >= 0 && d <= 6)
      : [0, 1, 2, 3, 4, 5, 6];
    const exemptTypes = Array.isArray(body?.exemptTypes)
      ? body.exemptTypes.filter((t: string) => typeof t === "string" && t.length <= 64)
      : [];

    const supabase = await createClient();
    const { error } = await supabase.rpc("set_my_quiet_hours", {
      p_enabled: enabled,
      p_timezone: timezone,
      p_start_minute: startMinute,
      p_end_minute: endMinute,
      p_days: days,
      p_exempt_types: exemptTypes,
    });
    if (error) throw error;

    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof Error && error.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("Quiet hours PUT error:", error);
    return NextResponse.json({ error: "Failed to save quiet hours" }, { status: 500 });
  }
}
