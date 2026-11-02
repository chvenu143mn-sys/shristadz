import type { Metadata } from "next";
import { enforceFlow } from "@/lib/flow/server";
import FeedPage from "./feed/page";

export const dynamic = "force-dynamic";

// The domain root IS the feed, so "/" is the primary indexable URL and /feed
// canonicalises here (src/app/feed/page.tsx). Declared explicitly rather than
// inheriting a root-layout default.
export const metadata: Metadata = {
  title: "Getnayi - Video Product Discovery & Shopping Platform",
  description:
    "Getnayi is India's video-first social commerce platform. Discover products through authentic short-form video reviews, tutorials, and demos from real creators. Shop with confidence using honest disclosure labels.",
  keywords: [
    "Getnayi",
    "video product discovery",
    "product reviews India",
    "creator shopping",
    "Indian products",
    "social commerce",
  ],
  alternates: { canonical: "/" },
  robots: { index: true, follow: true },
  openGraph: {
    title: "Getnayi - Video Product Discovery & Shopping Platform",
    description:
      "Discover products through authentic short-form video reviews, tutorials, and demos from real creators on India's video-first shopping platform.",
    type: "website",
    siteName: "Getnayi",
    locale: "en_IN",
  },
  twitter: {
    card: "summary_large_image",
    title: "Getnayi - Video Product Discovery & Shopping Platform",
    description:
      "Discover products through authentic short-form video reviews, tutorials, and demos from real creators on India's video-first shopping platform.",
  },
};

// /feed sits outside the (main) route group and gets its gate from
// src/app/feed/layout.tsx; "/" has no such layout, so the same enforcement has
// to happen here or a half-onboarded user could reach the feed straight from
// the root.
export default async function RootPage({
  searchParams,
}: {
  searchParams: Promise<{ v?: string; tab?: string; product?: string; src?: string }>;
}) {
  await enforceFlow("/");
  return <FeedPage searchParams={searchParams} />;
}