import { loadDiscover } from "@/features/discover/loadDiscover";
import { apiVideo, apiCreatorCard, apiBrandCard, apiProduct } from "@/features/feed/mappers";
import { DiscoverNext } from "@/features/discover/DiscoverNext";
import { getFlowState } from "@/lib/flow/server";
import type { Metadata } from "next";
import "@/features/discover/discover.css";

export const metadata: Metadata = {
  title: "Trending Reviews & Tutorials | Product Discovery – Getnay Discover",
  description:
    "Discover trending products, creators, and brands on Getnay — India's video-first social commerce platform. Find authentic product reviews, tutorials, and demos from real creators. Save time with video-first product discovery.",
  keywords: [
    "product discovery",
    "trending products India",
    "product reviews",
    "tutorial videos",
    "creator recommendations",
    "Indian brands",
    "shopping platform",
    "video reviews",
  ],
  alternates: { canonical: "/discover" },
  openGraph: {
    title: "Trending Reviews & Tutorials | Product Discovery – Getnay Discover",
    description:
      "Explore trending products, creators, and brands on India's video-first social commerce platform.",
    type: "website",
    siteName: "Getnayi",
    locale: "en_IN",
  },
};

export default async function DiscoverPage() {
  // Request-cached: the (main) layout's enforceFlow() already resolved this.
  const flow = await getFlowState();
  // Trending RPC failure renders an explicit error state with retry — never
  // a misleading "Discover is empty" (QA-1, audit 2026-09-13).
  let data;
  let loadError = false;
  try {
    data = await loadDiscover();
  } catch (error) {
    console.error("[discover] load failed:", error);
    data = { videos: [], newest: [], products: [], topCreators: [], topBrands: [], categories: [] };
    loadError = true;
  }
  const mapProduct = (p: (typeof data.products)[number]) => {
    const mapped = apiProduct(
      { id: p.id, title: p.title, url: p.url, price: p.price, imageUrl: p.imageUrl },
      null
    );
    return { ...mapped, brand: p.brand, videoId: p.videoId };
  };
  return (
    <DiscoverNext
      loadError={loadError}
      videos={data.videos.map(apiVideo)}
      newest={data.newest.map(apiVideo)}
      products={data.products.map(mapProduct)}
      creators={data.topCreators.map(apiCreatorCard)}
      brands={data.topBrands.map(apiBrandCard)}
      categories={data.categories}
      canUpload={flow.canUpload}
    />
  );
}
