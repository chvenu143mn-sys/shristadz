import { NextRequest, NextResponse } from "next/server";
import { loadFeed } from "@/features/feed/loadFeed";
import { applyHeaders, sharedCacheHeaders } from "@/lib/http";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";

const CACHE = sharedCacheHeaders({ ttlSeconds: 60, swrSeconds: 300, varyCookie: true });

export async function GET(request: NextRequest) {
  try {
    const limit = await rateLimit({
      key: `feed:ip:${ipKey(request)}:${request.nextUrl.pathname}`,
      limit: 300,
      windowMs: 60_000,
    });
    if (!limit.ok) return rateLimitedResponse(limit.retryAfterMs ?? 60_000);

    const params = new URLSearchParams(request.nextUrl.searchParams);
    const hasSessionCookie = request.cookies.getAll().some((c) => c.name.startsWith("sb-"));
    if (hasSessionCookie && !params.has("viewerRequired")) {
      params.set("viewerRequired", "1");
    }

    const result = await loadFeed(params);
    return applyHeaders(NextResponse.json(result), CACHE);
  } catch (error) {
    console.error("Feed API error:", error);
    return NextResponse.json({ error: "Failed to fetch feed" }, { status: 500 });
  }
}
