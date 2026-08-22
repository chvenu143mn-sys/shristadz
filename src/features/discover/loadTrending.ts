import "server-only";
import { createClient } from "@/lib/supabase/server";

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
  try {
    const { data, error } = await supabase.rpc("get_trending_data", { p_limit: limit });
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
}
