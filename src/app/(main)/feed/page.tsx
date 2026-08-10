import { loadFeed } from "@/features/feed/loadFeed";
import { FeedClient } from "./FeedClient";

export const dynamic = "force-dynamic";

export default async function FeedPage() {
  const { videos, viewerId } = await loadFeed(new URLSearchParams(), true);
  return <FeedClient initialVideos={videos} viewerId={viewerId} />;
}