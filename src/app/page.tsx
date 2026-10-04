import type { Metadata } from "next";
import { enforceFlow } from "@/lib/flow/server";
import FeedPage from "./feed/page";

export const dynamic = "force-dynamic";

// The domain root IS the feed, so "/" is the primary indexable URL and /feed
// canonicalises here (src/app/feed/page.tsx). Declared explicitly rather than
// inheriting a root-layout default.
export const metadata: Metadata = {
  alternates: { canonical: "/" },
  robots: { index: true, follow: true },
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
