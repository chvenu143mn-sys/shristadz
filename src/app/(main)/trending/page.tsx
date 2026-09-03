import type { Metadata } from "next";
import { loadTrending } from "@/features/discover/loadTrending";
import { apiVideo, apiCreatorCard, apiBrandCard, apiProduct } from "@/features/feed/mappers";
import { TrendingNext } from "@/features/trending/TrendingNext";
import "@/features/trending/trending.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Trending",
};

export default async function TrendingPage() {
  const data = await loadTrending(30);
  return (
    <TrendingNext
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
