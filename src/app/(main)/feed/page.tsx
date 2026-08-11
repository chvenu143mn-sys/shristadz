import { loadFeed } from "@/features/feed/loadFeed";
import { FeedClient } from "./FeedClient";
import type { FeedVideo } from "@/features/feed/FeedDataSource";
import { transformApiVideo } from "@/features/feed/mappers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function FeedPage({
  searchParams,
}: {
  searchParams: Promise<{ v?: string; tab?: string; product?: string }>;
}) {
  const params = await searchParams;
  const targetVideoId = params.v;
  const tab = params.tab === "following" ? "following" : "for-you";

  // Following tab is auth-gated: anonymous users are sent to the login/signup gate.
  // Watching the feed itself never requires login.
  if (tab === "following") {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      redirect(`/login?redirect=${encodeURIComponent("/feed?tab=following")}`);
    }
  }

  const feedParams = new URLSearchParams();
  if (tab === "following") feedParams.set("tab", "following");
  const { videos, viewerId } = await loadFeed(feedParams, tab !== "following");

  return (
    <FeedClient
      initialVideos={videos.map(transformApiVideo) as FeedVideo[]}
      viewerId={viewerId}
      targetVideoId={targetVideoId}
      initialTab={tab}
      productIntent={params.product}
    />
  );
}
