import { NextResponse } from "next/server";
import { jsonError } from "@/lib/http";
import { createClient } from "@/lib/supabase/server";
import { rateLimitForCaller, rateLimitedResponse } from "@/lib/rate-limit";
import { isIdString } from "@/lib/validate";

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return jsonError("Unauthorized", 401);

  const rl = await rateLimitForCaller(request, "blocks-delete", { limit: 30, windowMs: 60_000 }, user.id);
  if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);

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