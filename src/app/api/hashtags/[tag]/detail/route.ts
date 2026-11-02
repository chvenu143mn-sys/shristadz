import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ipKey, rateLimit, rateLimitedResponse, SEARCH, SEARCH_HOUR } from "@/lib/rate-limit";
import { applyHeaders, sharedCacheHeaders, noStoreHeaders } from "@/lib/http";
import { cachedJson, cacheKey } from "@/lib/redis";
import { withTimeout } from "@/lib/with-timeout";

const ANON_CACHE = sharedCacheHeaders({ ttlSeconds: 120, swrSeconds: 120 });
const USER_CACHE = noStoreHeaders();

type HashtagDetailData = {
  tag: string | null;
  videoCount: number;
  viewCount: number;
  topCreator: {
    id: string;
    username: string;
    name: string | null;
    image: string | null;
    isVerified: boolean;
    displayName: string | null;
  } | null;
  relatedHashtags: { tag: string; videoCount: number; relatedScore: number }[];
  viewerId?: string | null;
};

export async function GET(request: NextRequest, { params }: { params: Promise<{ tag: string }> }) {
  const supabase = await createClient();
  const tag = decodeURIComponent((await params).tag).replace(/^#/, "");

  if (!tag || tag.length > 100) {
    return NextResponse.json({ error: "Invalid tag" }, { status: 400 });
  }

  try {
    const [minute, hour] = await Promise.all([
      rateLimit({ key: `hashtag-detail:ip:${ipKey(request)}`, ...SEARCH }),
      rateLimit({ key: `hashtag-detail:ip:hour:${ipKey(request)}`, ...SEARCH_HOUR }),
    ]);
    if (!minute.ok) return rateLimitedResponse(minute.retryAfterMs ?? SEARCH.windowMs);
    if (!hour.ok) return rateLimitedResponse(hour.retryAfterMs ?? SEARCH_HOUR.windowMs);

    const {
      data: { user },
    } = await supabase.auth.getUser();
    const viewerKey = user?.id ?? "anon";

    const rKey = cacheKey("hashtags:detail:v1", { tag: tag.toLowerCase(), viewer: viewerKey });
    const result = await cachedJson<HashtagDetailData>(rKey, 120, async () => {
      const { data, error } = await withTimeout(
        supabase.rpc("get_hashtag_detail", { p_tag: tag }),
        8000,
        "get_hashtag_detail"
      );
      if (error) throw error;
      const shaped = data as Partial<HashtagDetailData> | null;
      return {
        tag: typeof shaped?.tag === "string" ? shaped.tag : tag,
        videoCount: typeof shaped?.videoCount === "number" ? shaped.videoCount : 0,
        viewCount: typeof shaped?.viewCount === "number" ? shaped.viewCount : 0,
        topCreator: shaped?.topCreator ?? null,
        relatedHashtags: Array.isArray(shaped?.relatedHashtags) ? shaped.relatedHashtags : [],
      };
    });

    return applyHeaders(
      NextResponse.json({
        tag: result?.tag ?? tag,
        videoCount: result?.videoCount ?? 0,
        viewCount: result?.viewCount ?? 0,
        topCreator: result?.topCreator ?? null,
        relatedHashtags: result?.relatedHashtags ?? [],
      }),
      viewerKey === "anon" ? ANON_CACHE : USER_CACHE
    );
  } catch (error) {
    console.error("Hashtag detail API error:", error);
    return applyHeaders(
      NextResponse.json({ tag, videoCount: 0, viewCount: 0, topCreator: null, relatedHashtags: [] }),
      USER_CACHE
    );
  }
}
