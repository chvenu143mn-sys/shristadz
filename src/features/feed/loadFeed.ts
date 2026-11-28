import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { clampLimit } from "@/lib/validate";
import { isStreamConfigured, signedEmbedUrl, signedStreamUrl } from "@/lib/bunny";
import { getBunnySignedAssetUrls } from "@/lib/bunny-signed-assets";
import { cachedJson } from "@/lib/redis";
import { withTimeout } from "@/lib/with-timeout";
import { signFeedCursor, verifyFeedCursor } from "@/lib/feed-cursor";

const FOLLOWING_IDS_LIMIT = 100;

function feedEmbedUrl(videoUrl: string): string {
  if (!isStreamConfigured()) return "";
  try {
    const guid = new URL(videoUrl).pathname.split("/").filter(Boolean)[0] ?? "";
    if (!/^[a-zA-Z0-9-]{8,64}$/.test(guid)) return "";
    return signedEmbedUrl(guid, { ttlSeconds: 2 * 60 * 60 });
  } catch {
    return "";
  }
}

export type FeedResult = {
  videos: unknown[];
  nextCursor: string | undefined;
  viewerId: string | null;
};

export function formatFeedVideos(rows: unknown[]): any[] {
  return (rows as any[])
    // A row whose creator join came back empty has no author to render, follow
    // or share, and FeedVideo.creator is non-nullable by contract. Emitting it
    // as null crashed every unguarded consumer, so the row never leaves here.
    .filter((v) => v?.creator)
    .map((v) => ({
      id: v.id,
      title: v.title,
      description: v.description,
      videoUrl: signedStreamUrl(v.videoUrl, 2 * 60 * 60),
      embedUrl: feedEmbedUrl(v.videoUrl),
      thumbnailUrl: v.thumbnailUrl ? signedStreamUrl(v.thumbnailUrl, 24 * 60 * 60) : v.thumbnailUrl,
      fastStartUrl: v.fastStartUrl ?? null,
      fastStartFallbackUrl: v.fastStartFallbackUrl ?? null,
      duration: v.duration,
      contentType: v.contentType,
      disclosure: v.disclosure ?? null,
      viewCount: v.viewCount,
      likeCount: v.likeCount ?? 0,
      commentCount: v.commentCount ?? 0,
      saveCount: v.saveCount ?? 0,
      isLiked: v.isLiked ?? false,
      isSaved: v.isSaved ?? false,
      createdAt: v.createdAt,
      creator: {
        id: v.creator.id,
        username: v.creator.username,
        name: v.creator.name,
        image: v.creator.image,
        isVerified: v.creator.isVerified,
        followerCount: v.creator.followerCount,
        followingCount: v.creator.followingCount,
        isFollowing: v.creator.isFollowing ?? false,
        displayName: v.creator.displayName ?? v.creator.creatorProfile?.displayName ?? null,
        tagline: v.creator.tagline ?? v.creator.creatorProfile?.tagline ?? null,
      },
      products: (v.products ?? []).map((p: any) => ({
        id: p.id,
        title: p.title,
        url: p.url,
        price: p.price,
        mrp: p.mrp ?? null,
        discountPercent: p.discountPercent ?? null,
        couponCode: p.couponCode ?? null,
        couponLabel: p.couponLabel ?? null,
        description: p.description ?? null,
        variant: p.variant ?? null,
        quantity: p.quantity ?? null,
        imageUrl: p.imageUrl,
        realImageUrl: p.realImageUrl,
        isAffiliate: p.isAffiliate ?? false,
        storeName: p.storeName ?? null,
        goodFor: p.goodFor ?? null,
        skipIf: p.skipIf ?? null,
        urlCheckedAt: p.urlCheckedAt ?? null,
      })),
      category: typeof v.category === "string" ? v.category : (v.category?.name ?? v.category?.slug ?? null),
    }));
}

export async function loadFeed(
  params: URLSearchParams = new URLSearchParams(),
  skipAuth?: boolean,
  viewer?: { id: string } | null
): Promise<FeedResult> {
  const supabase = await createClient();
  const cursor = params.get("cursor");
  const limit = clampLimit(params.get("limit"), 50, 10);
  const tab = params.get("tab") || "for-you";
  const categorySlug = params.get("category");
  const creatorId = params.get("creatorId");

  // Resolve the viewer for every request that carries a session. get_feed_videos
  // personalizes output (isLiked/isSaved/isFollowing) via auth.uid() internally,
  // so a logged-in viewer must NEVER read or write the shared anonymous cache  - 
  // otherwise their personalized feed poisons it for every anon visitor.
  let user: { id: string } | null = null;
  if (!skipAuth) {
    if (viewer === undefined) {
      try {
        user = await getCurrentUser(supabase);
      } catch (err) {
        console.error("[loadFeed] getCurrentUser failed but continuing:", err);
        user = null; // Public page fallback
      }
    } else {
      user = viewer;
    }
  }

  let creatorIds: string[] | null = null;
  if (tab === "following" && user) {
    const { data: followIds } = await supabase.rpc("get_my_following_ids");
    const ids = Array.isArray(followIds)
      ? (followIds as unknown[]).filter((id): id is string => typeof id === "string")
      : [];
    creatorIds = [...new Set(ids)].sort().slice(0, FOLLOWING_IDS_LIMIT);
    if (creatorIds.length === 0) return { videos: [], nextCursor: undefined, viewerId: user.id };
  }

  let cursorTs: string | null = null;
  let cursorId: string | null = null;
  let cursorScore: number | null = null;
  if (cursor) {
    const decoded = verifyFeedCursor(cursor);
    if (decoded) {
      const [ts, id, score] = decoded.split("|");
      cursorTs = ts || null;
      cursorId = id || null;
      const parsedScore = Number(score);
      cursorScore = score !== undefined && Number.isFinite(parsedScore) ? parsedScore : null;
    }
  }

  const isAnonFeed = !user && !cursor && !creatorId && !categorySlug && !creatorIds && !skipAuth;
  const cacheKey = `feed:anon:${limit}:${tab}:${categorySlug ?? "all"}`;

  const fetchFeed = async () => {
    // RPC failure must THROW, never resolve empty: a resolved-empty result
    // would (a) render the "no videos yet" empty state instead of the retry
    // state, and (b) for anonymous visitors get written into the shared
    // feed:anon cache for 60s  -  one Supabase blip would blank the feed for
    // every anon user. Callers catch and surface their error states.
    const { data, error } = await withTimeout(
      supabase.rpc("get_feed_videos_ranked", {
        p_limit: limit,
        p_cursor_ts: cursorTs ?? undefined,
        p_cursor_id: cursorId ?? undefined,
        p_cursor_score: cursorScore ?? undefined,
        p_creator_id: creatorId ?? undefined,
        p_category_slug: categorySlug ?? undefined,
        p_creator_ids: creatorIds ?? undefined,
        p_viewer_id: user?.id ?? undefined,
      }),
      8000
    );
    if (error) {
      console.error("[loadFeed] RPC error:", error.message);
      throw new Error(`Feed RPC failed: ${error.message}`);
    }
    const feedPayload = data as { videos?: unknown; nextCursor?: string } | null;
    const videos = Array.isArray(feedPayload?.videos) ? feedPayload.videos : [];
    const playable = await Promise.all(
      videos.map(async (video: any) => {
        const assets = await getBunnySignedAssetUrls(video?.videoUrl);
        return assets
          ? {
              ...video,
              videoUrl: assets.videoUrl,
              thumbnailUrl: assets.thumbnailUrl,
              fastStartUrl: assets.fastStartUrl,
              fastStartFallbackUrl: assets.fastStartFallbackUrl,
            }
          : video;
      })
    );
    const rawCursor = feedPayload?.nextCursor ?? undefined;
    const nextCursor = typeof rawCursor === "string" && rawCursor.length > 0 ? signFeedCursor(rawCursor) : undefined;
    return { videos: formatFeedVideos(playable), nextCursor, viewerId: user?.id ?? null };
  };

  if (isAnonFeed) {
    return cachedJson(cacheKey, 60, fetchFeed);
  }
  return fetchFeed();
}
