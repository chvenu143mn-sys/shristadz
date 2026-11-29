import { loadFeed } from "@/features/feed/loadFeed";
import { FeedNextClient } from "@/features/feednext/FeedNextClient";
import type { FeedVideo } from "@/features/feed/FeedDataSource";
import type { Metadata } from "next";
import { transformApiVideo, type RawVideo } from "@/features/feed/mappers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getFlowState } from "@/lib/flow/server";
import { resolveFeedTab } from "@/lib/navigation";
import "@/features/feednext/feednext.css";

export const dynamic = "force-dynamic";

// "/" renders this same feed and is the primary indexable URL, so /feed
// declares the root as canonical instead of competing with it as a duplicate
// of identical content.
export const metadata: Metadata = {
  title: "Feed - Product Discovery Videos & Reviews",
  description:
    "Getnayi feed: discover authentic product reviews, tutorials, and demos from real Indian creators. Short-form videos showing real products in use. Find what others are watching and buying.",
  keywords: [
    "Getnayi",
    "product discovery",
    "review videos",
    "tutorial videos",
    "Indian products",
  ],
  alternates: { canonical: "/" },
  openGraph: {
    title: "Feed - Product Discovery Videos & Reviews | Getnayi",
    description:
      "Discover products through authentic short-form reviews, tutorials, and demos from real creators on Getnayi.",
    type: "website",
    siteName: "Getnayi",
    locale: "en_IN",
  },
};

export default async function FeedPage({
  searchParams,
}: {
  searchParams: Promise<{ v?: string; tab?: string; product?: string; src?: string }>;
}) {
  const params = await searchParams;
  const targetVideoId = params.v;
  const tab = resolveFeedTab(params.tab);

  const shareSource = typeof params.src === "string" ? params.src.slice(0, 20) : undefined;
  if (shareSource) {
    const sessionSupabase = await createClient();
    const adminSupabase = createAdminClient();
    let viewerId: string | null = null;
    try {
      const { data: { user } } = await sessionSupabase.auth.getUser();
      if (user) viewerId = user.id;
    } catch {
      // Anonymous referral visit  -  viewerId stays null.
    }
    Promise.resolve(
      adminSupabase.rpc("record_events_batch_trusted", {
        p_events: [
          {
            type: "referral_visit",
            refCode: shareSource,
            videoId: targetVideoId ?? null,
            meta: { channel: shareSource },
          },
        ],
        p_viewer_id: viewerId as unknown as string,
      })
    ).then(
      (res) => {
        const err = (res as { error?: unknown })?.error;
        if (err) {
          console.error(
            "[feed/page] referral_visit RPC failed:",
            err instanceof Error ? err.message : String((err as { message?: unknown })?.message ?? err)
          );
        }
      },
      (err) => {
        console.error("[feed/page] referral_visit RPC failed:", err instanceof Error ? err.message : String(err));
      }
    );
  }

  const flow = await getFlowState();

  // The flow gate already verified the session (verifyAuthUser) and resolved
  // the user id. Re-reading it here with a second createClient()+getUser()
  // cost an extra GoTrue round trip on every feed render for zero new
  // information - the flow state IS the authoritative answer.
  const hasSession = flow.status !== "UNAUTHENTICATED";
  const flowUserId = flow.userId;

  const feedParams = new URLSearchParams();
  if (tab === "following") feedParams.set("tab", "following");

  // Resolve the viewer once and hand it to loadFeed so the RPC user lookup is
  // not performed twice per cold request (session + feed).
  let viewerForFeed: { id: string } | null = null;
  if (tab === "following" || hasSession) {
    if (tab === "following" && !flowUserId) {
      redirect(`/login?redirect=${encodeURIComponent("/feed?tab=following")}`);
    }
    viewerForFeed = flowUserId ? { id: flowUserId } : null;
  }

  const fallback = { videos: [], viewerId: null, nextCursor: undefined };
  const { videos, viewerId, nextCursor } = (await loadFeed(feedParams, !hasSession, viewerForFeed).catch((err) => {
    console.error("[feed/page] loadFeed failed, rendering empty:", err instanceof Error ? err.message : String(err));
    return fallback;
  })) ?? fallback;

  const firstVideo = videos[0] as RawVideo | undefined;

  return (
    <>
      {/* LCP preload: the first video's thumbnail is the largest visible
          element on the feed. React 19 hoists <link rel="preload"> into
          <head>, so the browser starts fetching it at high priority while the
          JS bundles are still downloading - it no longer waits for the feed
          to hydrate and paint. */}
      {firstVideo?.thumbnailUrl && (
        <link rel="preload" as="image" href={firstVideo.thumbnailUrl} fetchPriority="high" />
      )}
      {firstVideo?.fastStartUrl && (
        <link
          rel="preload"
          as="fetch"
          href={firstVideo.fastStartUrl}
          crossOrigin="anonymous"
          fetchPriority="high"
        />
      )}
      <section className="fn-sr" aria-labelledby="feed-heading">
        <h1 id="feed-heading">Getnayi - Video Product Discovery</h1>
        <p className="sr-only">
          Welcome to Getnayi - India&apos;s video-first social commerce platform. Watch authentic product reviews,
          tutorials, and demos from real creators. Find products through short-form videos and shop with
          confidence. Every product carries an honest disclosure label.
        </p>
      </section>
      <FeedNextClient
        initialVideos={(videos as RawVideo[]).map(transformApiVideo) as FeedVideo[]}
        initialCursor={nextCursor}
        viewerId={viewerId}
        targetVideoId={targetVideoId}
        initialTab={tab}
        productIntent={params.product}
        canUpload={flow.canUpload}
      />
    </>
  );
}