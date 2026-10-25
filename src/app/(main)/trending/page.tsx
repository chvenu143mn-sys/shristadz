import type { Metadata } from "next";
import { loadTrending } from "@/features/discover/loadTrending";
import { apiVideo, apiCreatorCard, apiBrandCard, apiProduct } from "@/features/feed/mappers";
import { TrendingNext } from "@/features/trending/TrendingNext";
import "@/features/trending/trending.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Trending Products | Viral Product Videos – Getnay Trending",
  description:
    "Check out what's trending on Getnay — India's video-first social commerce platform. Discover viral product reviews, popular tutorials, and trending Indian brands. Find products that are getting lots of views and likes right now.",
  keywords: [
    "trending products India",
    "viral products",
    "popular product reviews",
    "Indian trending",
    "product discovery",
    "short-form videos",
    "creator recommendations",
    "shopping trends",
  ],
  alternates: { canonical: "/trending" },
  openGraph: {
    title: "Trending Products | Viral Product Videos – Getnay Trending",
    description:
      "Discover what's trending on India's video-first social commerce platform — viral product reviews and popular Indian brands.",
    type: "website",
    siteName: "Getnayi",
    locale: "en_IN",
  },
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
