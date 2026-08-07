import "server-only";
import { createClient } from "@/lib/supabase/server";
import { formatFeedVideos } from "@/features/feed/loadFeed";

export type DiscoverResult = {
  videos: unknown[];
  products: unknown[];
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
    const seen = new Set<string>();
    const products = rawVideos
      .flatMap((v) => v.products ?? [])
      .filter((p: any) => (seen.has(p.id) ? false : (seen.add(p.id), true)));

    return {
      videos: formatFeedVideos(rawVideos),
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
