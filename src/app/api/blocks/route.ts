import { NextResponse } from "next/server";
import { jsonError } from "@/lib/http";
import { createClient } from "@/lib/supabase/server";
import { rateLimitForCaller, rateLimitedResponse } from "@/lib/rate-limit";
import type { Json } from "@/types/database.types";

export async function GET(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return jsonError("Unauthorized", 401);

  const rl = await rateLimitForCaller(request, "blocks-get", { limit: 60, windowMs: 60_000 }, user.id);
  if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);

  const { data, error } = await supabase.rpc("get_my_blocked_users");
  if (error) {
    console.error("get_my_blocked_users error:", error);
    return jsonError("Failed to load blocked users", 500);
  }

  const blocked = (Array.isArray(data) ? data : []).map((b: Json) => {
    const row = b as { id?: unknown; name?: unknown; username?: unknown; image?: unknown; blockedAt?: unknown };
    return {
      id: row.id,
      name: row.name,
      username: row.username,
      avatarUrl: row.image ?? "",
      blockedAt: row.blockedAt,
    };
  });

  return NextResponse.json({ blocked });
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return jsonError("Unauthorized", 401);

  const rl = await rateLimitForCaller(request, "blocks-post", { limit: 20, windowMs: 60_000 }, user.id);
  if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);

  const body = await request.json().catch(() => ({}));
  const userId = typeof body.userId === "string" ? body.userId.trim() : "";
  if (!userId) {
    return jsonError("Missing user", 400, "INVALID");
  }

  const { error } = await supabase.rpc("block_user", { p_blocked_id: userId });
  if (error) {
    // block_user raises: Unauthorized | Invalid user | Cannot block yourself |
    // User not found. Unauthorized and Invalid user are already handled above,
    // so self-block is the one case a user can actually reach and act on.
    const message =
      typeof error.message === "string" && error.message.includes("Cannot block yourself")
        ? "You can't block yourself"
        : "Could not block this user";
    return jsonError(message, 400, "BLOCK_FAILED");
  }

  return NextResponse.json({ ok: true });
}