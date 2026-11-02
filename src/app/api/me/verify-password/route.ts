import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { applyHeaders, noStoreHeaders } from "@/lib/http";
import { issueReauthTicket } from "@/lib/reauth";

// Re-authentication for destructive actions. Verifies the caller's password
// against the existing session  -  never reveals whether an account exists,
// and rate-limits brute force (global login limits also apply upstream).
// A success mints the short-lived gn_reauth ticket that gates the endpoints
// which return or mutate the whole account (currently GET /api/me/export).
export async function POST(request: Request) {
  const user = await requireAuth().catch(() => null);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const ip = ipKey(request);
  const rl = await rateLimit({ key: `reauth:${user.id}:${ip}`, limit: 5, windowMs: 300_000 });
  if (!rl.ok) return applyHeaders(rateLimitedResponse(rl.retryAfterMs ?? 300_000), noStoreHeaders());

  let password = "";
  try {
    const body = await request.json();
    password = typeof body?.password === "string" ? body.password : "";
  } catch {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  if (!password) return NextResponse.json({ error: "Enter your password." }, { status: 400 });

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: user.email,
    password,
  });
  if (error || !data.session) {
    return applyHeaders(NextResponse.json({ error: "Incorrect password" }, { status: 403 }), noStoreHeaders());
  }
  await issueReauthTicket(user.id);
  return applyHeaders(NextResponse.json({ ok: true }), noStoreHeaders());
}
