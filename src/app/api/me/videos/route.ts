import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { signedStreamUrl } from "@/lib/bunny";
import { requireAuth } from "@/lib/session";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { applyHeaders, noStoreHeaders } from "@/lib/http";

const LIST = { limit: 30, windowMs: 60_000 } as const;

export async function GET(request: Request) {
  const rl = await rateLimit({ key: `media-list:${ipKey(request)}`, ...LIST });
  if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? LIST.windowMs);

  let user;
  try {
    user = await requireAuth();
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("get_my_videos");
    if (error) throw error;
    const library = data as { items?: unknown; total?: unknown } | null;
    const items = (Array.isArray(library?.items) ? library.items : []) as Record<string, unknown>[];
    const count = typeof library?.total === "number" ? library.total : items.length;

    // Own library: expose signed thumbnails only  -  no raw stream URLs.
    const videos = items.map(({ videoUrl: _videoUrl, thumbnailUrl, ...rest }) => ({
      ...rest,
      thumbnailUrl: thumbnailUrl
        ? signedStreamUrl(thumbnailUrl as string, 24 * 60 * 60)
        : thumbnailUrl,
    }));

    return applyHeaders(NextResponse.json({ user: user.id, videos, count }), noStoreHeaders());
  } catch (err) {
    console.error("[/api/me/videos GET]", err);
    return NextResponse.json({ error: "Failed to load your videos" }, { status: 500 });
  }
}
