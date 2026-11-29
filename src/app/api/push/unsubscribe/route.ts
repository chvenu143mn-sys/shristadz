import { NextResponse } from "next/server";
import { jsonError } from "@/lib/http";
import { createClient } from "@/lib/supabase/server";
import { rateLimit, rateLimitedResponse, ipKey } from "@/lib/rate-limit";

export async function POST(request: Request) {
  const rl = await rateLimit({ key: `push_unsub:${ipKey(request)}`, limit: 20, windowMs: 60_000 });
  if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return jsonError("Unauthorized", 401);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON", 400);
  }

  const { endpoint } = body;
  if (!endpoint || typeof endpoint !== "string") {
    return jsonError("Missing endpoint", 400);
  }

  const { error } = await supabase.rpc("revoke_push_subscription", {
    p_endpoint: endpoint,
  });

  if (error) {
    return jsonError("Failed to revoke subscription", 500);
  }

  return NextResponse.json({ ok: true });
}
