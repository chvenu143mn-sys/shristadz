import "server-only";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { cachedJson } from "@/lib/redis";
import { withTimeout } from "@/lib/with-timeout";

export type TrendingProduct = {
  id: string;
  title: string;
  url: string;
  price: string;
  imageUrl: string;
  brand: string;
  videoId: string;
};

export type TrendingResult = {
  videos: unknown[];
  products: TrendingProduct[];
  topCreators: unknown[];
  topBrands: unknown[];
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
    try {
      const { data, error } = await withTimeout(
        supabase.rpc("get_trending_data", { p_limit: limit }),
        8000
      );
      if (error) throw error;

      const payload = data ?? {};
      const videos: any[] = payload.videos ?? [];

      const seen = new Set<string>();
      const products: TrendingProduct[] = videos
        .flatMap((v) => {
          const videoProducts: any[] = v.products ?? [];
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
        topCreators: payload.topCreators ?? [],
        topBrands: payload.topBrands ?? [],
      };
    } catch (error) {
      console.error("Trending load error:", error);
      return { videos: [], products: [], topCreators: [], topBrands: [] };
    }
  };
  if (user) return fetchTrending();
  return cachedJson(`trending:v1:${limit}`, 60, fetchTrending);
}
