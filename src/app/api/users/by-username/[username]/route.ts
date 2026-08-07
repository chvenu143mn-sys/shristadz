import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { applyHeaders, sharedCacheHeaders } from "@/lib/http";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";

const CACHE = sharedCacheHeaders({ ttlSeconds: 300, swrSeconds: 600 });

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ username: string }> }
) {
  try {
    const limit = await rateLimit({
      key: `user:ip:${ipKey(request)}:${request.nextUrl.pathname}`,
      limit: 120,
      windowMs: 60_000,
    });
    if (!limit.ok) return rateLimitedResponse(limit.retryAfterMs ?? 60_000);

    const supabase = await createClient();
    const { username } = await params;

    if (!/^[a-z0-9_]{1,30}$/i.test(username)) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const { data, error } = await supabase.rpc("get_user_profile_by_username", {
      p_username: username,
    });

    if (error) throw error;
    if (!data) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    return applyHeaders(NextResponse.json({ user: data }), CACHE);
  } catch (error) {
    console.error("User by username API error:", error);
    return NextResponse.json({ error: "Failed to fetch profile" }, { status: 500 });
  }
}