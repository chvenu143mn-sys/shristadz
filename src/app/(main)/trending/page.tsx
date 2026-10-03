import type { Metadata } from "next";
import { loadTrending } from "@/features/discover/loadTrending";
import { apiVideo, apiCreatorCard, apiBrandCard, apiProduct } from "@/features/feed/mappers";
import { TrendingNext } from "@/features/trending/TrendingNext";
import "@/features/trending/trending.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Trending",
  alternates: { canonical: "/trending" },
};

export default async function TrendingPage() {
  // RPC failure must render an explicit error state with retry — never a
  // misleading "Nothing trending yet" (QA-1, audit 2026-09-13).
  let data;
  let loadError = false;
  try {
    data = await loadTrending(30);
  } catch (error) {
    console.error("[trending] load failed:", error);
    data = { videos: [], products: [], topCreators: [], topBrands: [] };
    loadError = true;
  }
  return (
    <TrendingNext
      loadError={loadError}
      videos={data.videos.map(apiVideo)}
      products={data.products.map((p) => {
        const mapped = apiProduct(
          { id: p.id, title: p.title, url: p.url, price: p.price, imageUrl: p.imageUrl },
          null
        );
        return { ...mapped, brand: p.brand, videoId: p.videoId };
      })}
      creators={data.topCreators.map(apiCreatorCard)}
      brands={data.topBrands.map(apiBrandCard)}
    />
  );
}
