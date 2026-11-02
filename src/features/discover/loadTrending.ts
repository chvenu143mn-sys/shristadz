import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { cachedJson } from "@/lib/redis";
import { withTimeout } from "@/lib/with-timeout";
import type { RawBrand, RawCreator, RawProduct, RawVideo } from "@/features/feed/mappers";

export type TrendingProduct = {
  id: string;
  title: string;
  url: string;
  price: string | null;
  imageUrl: string | null;
  brand: string;
  videoId: string;
};

export type TrendingResult = {
  videos: RawVideo[];
  products: TrendingProduct[];
  topCreators: RawCreator[];
  topBrands: RawBrand[];
};

export async function loadTrending(limit = 30): Promise<TrendingResult> {
  const supabase = await createClient();
  let user = null;
  try {
    user = await getCurrentUser(supabase);
  } catch (error) {
    console.error("Trending user resolve error:", error);
    user = null;
  }
  const fetchTrending = async (): Promise<TrendingResult> => {
    // RPC failure must THROW, never resolve empty: a resolved-empty result
    // renders a misleading "Nothing trending yet" state and (for anonymous
    // visitors) gets cached into the shared trending:v1 key for 60s  -  one
    // Supabase blip blanks the page for every anon user.
    const { data, error } = await withTimeout(
      supabase.rpc("get_trending_data", { p_limit: limit }),
      8000
    );
    if (error) throw error;

    const payload = (data as { videos?: unknown; topCreators?: unknown; topBrands?: unknown } | null) ?? {};
    const videos = (Array.isArray(payload.videos) ? payload.videos : []) as RawVideo[];

    const seen = new Set<string>();
    const products: TrendingProduct[] = videos
      .flatMap((v) => {
        const videoProducts: RawProduct[] = v.products ?? [];
        return videoProducts.map((p) => ({
          id: p.id,
          title: p.title,
          url: p.url,
          price: p.price,
          imageUrl: p.imageUrl,
          brand: v.creator?.creatorProfile?.displayName || v.creator?.name || v.creator?.username || "",
          videoId: v.id,
        }));
      })
      .filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)));

    return {
      videos,
      products,
      topCreators: (Array.isArray(payload.topCreators) ? payload.topCreators : []) as RawCreator[],
      topBrands: (Array.isArray(payload.topBrands) ? payload.topBrands : []) as RawBrand[],
    };
  };
  if (user) return fetchTrending();
  return cachedJson(`trending:v1:${limit}`, 60, fetchTrending);
}
