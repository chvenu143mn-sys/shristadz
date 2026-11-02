import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { rateLimit, rateLimitedResponse, ipKey } from "@/lib/rate-limit";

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
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const { error } = await supabase.rpc("unblock_user", { p_blocked_id: id });
  if (error) {
    return NextResponse.json({ error: "Failed to unblock user" }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}