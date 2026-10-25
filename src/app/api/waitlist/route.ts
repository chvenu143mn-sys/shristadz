import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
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
    return NextResponse.json({ ok: true });
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || email.length > 254) {
    return NextResponse.json({ ok: true });
  }

  // join_waitlist is service_role-only (SEC-007): this route stays public, and the
// 5/hour per-IP budget above is the only throttle  -  the anon key must not reach
// the RPC directly and inject arbitrary addresses into the waitlist.
  const { error } = await createAdminClient().rpc("join_waitlist", {
    p_email: email,
    p_source: typeof body.source === "string" ? body.source.slice(0, 100) : undefined,
    p_variant: typeof body.variant === "string" ? body.variant.slice(0, 50) : undefined,
  });

  if (error) {
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ ok: true });
}
