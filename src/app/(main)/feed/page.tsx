import { loadFeed } from "@/features/feed/loadFeed";
import { FeedClient } from "./FeedClient";

export default async function FeedPage() {
  const { videos, viewerId } = await loadFeed(new URLSearchParams());
  return <FeedClient initialVideos={videos} viewerId={viewerId} />;
}