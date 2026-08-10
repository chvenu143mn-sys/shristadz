import "server-only";
import { createClient } from "@/lib/supabase/server";
import { formatFeedVideos } from "@/features/feed/loadFeed";

export type DiscoverResult = {
  videos: unknown[];
  products: { id: string; title: string; url: string; price: string; imageUrl: string; brand: string; videoId: string }[];
  topCreators: unknown[];
  topBrands: unknown[];
  categories: { id: string; label: string }[];
};

export async function loadDiscover(): Promise<DiscoverResult> {
  const supabase = await createClient();
  try {
    const [trendingResult, categoriesResult] = await Promise.all([
      supabase.rpc("get_trending_data", { p_limit: 30 }),
      supabase
        .from("Category")
        .select("id, name, slug, icon, videos:Video(count)")
        .order("name", { ascending: true }),
    ]);
    if (trendingResult.error) throw trendingResult.error;
    if (categoriesResult.error) throw categoriesResult.error;

    const data = trendingResult.data ?? {};
    const rawVideos: any[] = data.videos ?? [];
    const formattedVideos = formatFeedVideos(rawVideos);

    const seen = new Set<string>();
    const products = rawVideos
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
      videos: formattedVideos,
      products,
      topCreators: data.topCreators ?? [],
      topBrands: data.topBrands ?? [],
      categories: (categoriesResult.data ?? []).map((c) => ({ id: c.slug, label: c.name })),
    };
  } catch (error) {
    console.error("Discover load error:", error);
    return { videos: [], products: [], topCreators: [], topBrands: [], categories: [] };
  }
}
