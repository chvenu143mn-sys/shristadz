import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const ip = ipKey(request);
  const rl = await rateLimit({ key: `waitlist:${ip}`, limit: 5, windowMs: 3600_000 });
  if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 3600_000);

  let body: { email?: string; source?: string; variant?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 254) {
    return NextResponse.json({ ok: false, error: "Invalid email" }, { status: 400 });
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("join_waitlist", {
    p_email: email,
    p_source: typeof body.source === "string" ? body.source.slice(0, 100) : null,
    p_variant: typeof body.variant === "string" ? body.variant.slice(0, 50) : null,
  });

  if (error) {
    return NextResponse.json({ ok: false }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
