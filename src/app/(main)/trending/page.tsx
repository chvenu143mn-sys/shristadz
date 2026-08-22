import type { Metadata } from "next";
import { loadTrending } from "@/features/discover/loadTrending";
import { apiVideo, apiCreatorCard, apiBrandCard, apiProduct } from "@/features/feed/mappers";
import { TrendingClient } from "./TrendingClient";

export const metadata: Metadata = {
  title: "Trending",
};

export default async function TrendingPage() {
  const data = await loadTrending(30);
  return (
    <TrendingClient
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
