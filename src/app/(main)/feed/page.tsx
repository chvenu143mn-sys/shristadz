import { loadFeed } from "@/features/feed/loadFeed";
import { FeedClient } from "./FeedClient";

export default async function FeedPage() {
  // Skip getCurrentUser for public "for-you" feed tab - only needed for "following"
  const { videos, viewerId } = await loadFeed(new URLSearchParams(), true);
  return <FeedClient initialVideos={videos} viewerId={viewerId} />;
}