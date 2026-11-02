import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Referral landing capture. record_referral_visit is service_role-only
// (SEC-007); it used to be called straight from the browser with the public anon
// key, which made the referral_events table an unbounded write sink for anyone.
export async function POST(request: NextRequest) {
  const ip = ipKey(request);
  const rl = await rateLimit({ key: `referral:visit:ip:${ip}`, limit: 10, windowMs: 60_000 });
  if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);

  let ref = "";
  try {
    const body = await request.json();
    ref = typeof body?.ref === "string" ? body.ref : "";
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }

  ref = ref.trim();
  if (ref.length < 4 || ref.length > 20) return NextResponse.json({ ok: false }, { status: 400 });

  const { error } = await createAdminClient().rpc("record_referral_visit", {
    p_ref_code: ref,
  });
  if (error) console.error("[referral] visit record failed:", error.message);

  // Never reveal whether the code resolved  -  the client's only contract is that
  // the capture attempt was accepted.
  return NextResponse.json({ ok: true });
}