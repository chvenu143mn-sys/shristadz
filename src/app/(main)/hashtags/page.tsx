import type { Metadata } from "next";
import { Suspense } from "react";
import { HashtagExploreNext } from "@/features/hashtags/HashtagExploreNext";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Hashtags",
  description: "Explore trending hashtags on Getnayi and watch the videos tagged with them.",
  alternates: { canonical: "/hashtags" },
};

export default async function HashtagsPage() {
  return (
    <Suspense fallback={null}>
      <HashtagExploreNext />
    </Suspense>
  );
}
