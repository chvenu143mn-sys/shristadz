import { loadFeed } from "@/features/feed/loadFeed";
import { FeedClient } from "./FeedClient";
import type { FeedVideo } from "@/features/feed/FeedDataSource";
import { transformApiVideo } from "@/features/feed/mappers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { cookies } from "next/headers";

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

  const cookieStore = await cookies();
  const hasSession = cookieStore
    .getAll()
    .some((c) => c.name.startsWith("sb-") && c.name.endsWith("-auth-token"));

  const feedParams = new URLSearchParams();
  if (tab === "following") feedParams.set("tab", "following");
  // skipAuth=true renders the feed without viewer personalization (isLiked/isSaved
  // stay false). Only safe for anonymous users; authenticated users get a
  // personalized server render so the client never needs a duplicate refetch.
  const { videos, viewerId, nextCursor } = await loadFeed(feedParams, !hasSession);

  return (
    <>
      <div className="sr-only">
        <h1>Getnayi — short-form video product discovery</h1>
        <p>
          Watch product reviews, tutorials, and demos from creators and brands. Find products through
          video and shop confidently. Every linked product carries an honest disclosure label —
          self-purchased, affiliate, or paid partnership.
        </p>
      </div>
      <FeedClient
        initialVideos={videos.map(transformApiVideo) as FeedVideo[]}
        initialCursor={nextCursor}
        viewerId={viewerId}
        targetVideoId={targetVideoId}
        initialTab={tab}
        productIntent={params.product}
      />
    </>
  );
}
