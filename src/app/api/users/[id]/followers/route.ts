import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { applyHeaders, sharedCacheHeaders, noStoreHeaders } from "@/lib/http";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { isValidGuid } from "@/lib/validate";

// Follower lists are public data keyed by user GUID, but get_followers() now
// gates private accounts on auth.uid(), so a response produced for a signed-in
// viewer must never enter the shared CDN cache. Only the anonymous answer  -
// identical for every anonymous visitor  -  is shareable. The CDN does not vary
// on Cookie, so a warm anonymous entry can still be served to a signed-in
// viewer; that is acceptable only because the anonymous branch holds nothing
// viewer-specific. Never personalize the shared branch.
const CACHE = sharedCacheHeaders({ ttlSeconds: 300, swrSeconds: 600 });
// The /me shorthand resolves to a different user per session  -  never shared.
const ME_CACHE = noStoreHeaders();

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const [limit, supabase, { id }] = await Promise.all([
    rateLimit({
      key: `user-followers:ip:${ipKey(request)}:${request.nextUrl.pathname}`,
      limit: 120,
      windowMs: 60_000,
    }),
    createClient(),
    params,
  ]);
  if (!limit.ok) return rateLimitedResponse(limit.retryAfterMs ?? 60_000);
  let userId = id;
  let isMe = false;
  if (id === "me") {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    userId = user.id;
    isMe = true;
  } else if (!isValidGuid(id)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const cursor = request.nextUrl.searchParams.get("cursor");
  if (cursor && Number.isNaN(Date.parse(cursor))) {
    return NextResponse.json({ error: "Invalid cursor" }, { status: 400 });
  }

  const { data, error } = await supabase.rpc("get_followers", {
    p_user_id: userId,
    p_limit: 50,
    p_cursor: cursor ?? undefined,
  });
  if (error) {
    console.error("Followers list error:", error);
    return NextResponse.json({ error: "Failed to load followers" }, { status: 500 });
  }

  const result = data as { items?: unknown[]; nextCursor?: string | null } | null;
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return applyHeaders(
    NextResponse.json({ users: result?.items ?? [], nextCursor: result?.nextCursor ?? null }),
    isMe || session ? ME_CACHE : CACHE
  );
}
