import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { rateLimit, rateLimitedResponse } from "@/lib/rate-limit";

export async function GET(request: Request) {
  const rl = await rateLimit({ key: `blocks:${request.headers.get("x-real-ip") || "anon"}`, limit: 60, windowMs: 60_000 });
  if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { data, error } = await supabase.rpc("get_my_blocked_users");
  if (error) {
    console.error("get_my_blocked_users error:", error);
    return NextResponse.json({ error: "Failed to load blocked users" }, { status: 500 });
  }

  const blocked = (Array.isArray(data) ? data : []).map((b: Record<string, unknown>) => ({
    id: b.id,
    name: b.name,
    username: b.username,
    avatarUrl: b.image ?? "",
    blockedAt: b.blockedAt,
  }));

  return NextResponse.json({ blocked });
}

export async function POST(request: Request) {
  const rl = await rateLimit({ key: `blocks:${request.headers.get("x-real-ip") || "anon"}`, limit: 20, windowMs: 60_000 });
  if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const userId = typeof body.userId === "string" ? body.userId.trim() : "";
  if (!userId) {
    return NextResponse.json({ error: { code: "INVALID", message: "Missing user" } }, { status: 400 });
  }

  const { error } = await supabase.rpc("block_user", { p_blocked_id: userId });
  if (error) {
    const message =
      typeof error.message === "string" && error.message.includes("Invalid")
        ? "Could not block this user"
        : "Could not block this user";
    return NextResponse.json({ error: { code: "BLOCK_FAILED", message } }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}