import type { Metadata } from "next";
import { Suspense } from "react";
import { HashtagExploreNext } from "@/features/hashtags/HashtagExploreNext";
import { LoadingState } from "@/components/states/LoadingState";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Trending Hashtags - Product Discovery",
  description:
    "Explore trending hashtags on Getnayi and discover videos tagged with popular themes. Find products through community-recommended hashtags.",
  keywords: [
    "trending hashtags",
    "popular tags",
    "product discovery",
    "community hashtags",
    "video tags",
    "Indian trends",
  ],
  alternates: { canonical: "/hashtags" },
  openGraph: {
    title: "Trending Hashtags - Product Discovery | Getnayi",
    description:
      "Explore trending hashtags on Getnayi and discover videos tagged with popular themes.",
    type: "website",
    siteName: "Getnayi",
  },
};

export default async function HashtagsPage() {
  return (
    <Suspense fallback={<LoadingState variant="grid" compact />}>
      <HashtagExploreNext />
    </Suspense>
  );
}
