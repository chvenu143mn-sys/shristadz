import { NextResponse } from "next/server";
import { jsonError } from "@/lib/http";
import { createClient } from "@/lib/supabase/server";
import { rateLimit, rateLimitedResponse, ipKey } from "@/lib/rate-limit";
import { isIdString } from "@/lib/validate";

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const [rl, supabase] = await Promise.all([
    rateLimit({ key: `blocks:${ipKey(request)}`, limit: 30, windowMs: 60_000 }),
    createClient(),
  ]);
  if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return jsonError("Unauthorized", 401);

  const { id } = await params;
  // User ids are uuids, but the column is text: the shape check keeps a
  // multi-kilobyte param out of the RPC comparison and turns a hand-typed URL
  // into a 400 instead of an opaque Postgres error.
  if (!isIdString(id)) return jsonError("Invalid user id", 400);

  const { error } = await supabase.rpc("unblock_user", { p_blocked_id: id });
  if (error) {
    return jsonError("Failed to unblock user", 400);
  }

  return NextResponse.json({ ok: true });
}