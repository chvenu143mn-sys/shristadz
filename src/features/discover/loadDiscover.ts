import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { cachedJson } from "@/lib/redis";
import { withTimeout } from "@/lib/with-timeout";
import { formatFeedVideos } from "@/features/feed/loadFeed";
import { loadTrending, type TrendingProduct } from "./loadTrending";
import type { RawBrand, RawCreator, RawVideo } from "@/features/feed/mappers";

export type DiscoverResult = {
  videos: RawVideo[];
  newest: RawVideo[];
  products: TrendingProduct[];
  topCreators: RawCreator[];
  topBrands: RawBrand[];
  categories: { id: string; label: string; imageUrl: string | null }[];
};

export async function loadDiscover(): Promise<DiscoverResult> {
  const supabase = await createClient();
  let user = null;
  try {
    user = await getCurrentUser(supabase);
  } catch (error) {
    console.error("Discover user resolve error:", error);
    user = null;
  }
  const fetchDiscover = async (): Promise<DiscoverResult> => {
    const newestPromise = (async (): Promise<any[]> => {
      const r = await withTimeout(supabase.rpc("get_feed_videos", { p_limit: 10 }), 8000);
      if (r.error) return [];
      const feedVideos = (r.data as { videos?: unknown } | null)?.videos;
      return Array.isArray(feedVideos) ? feedVideos : [];
    })().catch(() => [] as any[]);

    // Trending failure must PROPAGATE  -  resolving empty turns an outage
    // into a cached "Discover is empty" for every anonymous visitor
    // (QA-1, audit 2026-09-13).
    const [trending, categoriesResult, newestRaw] = await Promise.all([
      loadTrending(30),
      supabase
        .from("Category")
        .select("id, name, slug, icon, imageUrl, videos:Video(count)")
        .order("name", { ascending: true }),
      newestPromise,
    ]);
    if (categoriesResult.error) throw categoriesResult.error;

    return {
      videos: formatFeedVideos(trending.videos),
      newest: formatFeedVideos(newestRaw),
      products: trending.products,
      topCreators: trending.topCreators,
      topBrands: trending.topBrands,
      categories: ((categoriesResult.data ?? []) as any[]).map((c) => ({ id: c.slug, label: c.name, imageUrl: c.imageUrl ?? null })),
    };
  };
  if (user) return fetchDiscover();
  return cachedJson("discover:v1", 120, fetchDiscover);
}
