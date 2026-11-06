import type { Metadata } from "next";
import { loadTrending } from "@/features/discover/loadTrending";
import { apiVideo, apiCreatorCard, apiBrandCard, apiProduct } from "@/features/feed/mappers";
import { TrendingNext } from "@/features/trending/TrendingNext";
import "@/features/trending/trending.css";
import { colors as C } from "@/design-system";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Trending Products - Viral Product Videos",
  description:
    "See what's trending on Getnayi: viral product reviews, tutorials, and popular Indian brands right now.",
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
    title: "Trending Products - Viral Product Videos | Getnayi",
    description:
      "What's trending on Getnayi: viral product reviews and popular Indian brands.",
    type: "website",
    siteName: "Getnayi",
    locale: "en_IN",
  },
};

export default async function TrendingPage() {
  // RPC failure must render an explicit error state with retry  -  never a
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
    <div style={{ maxWidth: 1280, margin: "0 auto", padding: "24px 20px 80px", color: C.ink }}>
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
    </div>
  );
}
