import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { rateLimit, rateLimitedResponse } from "@/lib/rate-limit";

export async function POST(request: Request) {
  const rl = await rateLimit({ key: `push_unsub:${request.headers.get("x-real-ip") || "anon"}`, limit: 20, windowMs: 60_000 });
  if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const { endpoint } = body;
  if (!endpoint || typeof endpoint !== "string") {
    return NextResponse.json({ error: "Missing endpoint" }, { status: 400 });
  }

  const { error } = await supabase.rpc("revoke_push_subscription", {
    p_endpoint: endpoint,
  });

  if (error) {
    return NextResponse.json({ error: "Failed to revoke subscription" }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
