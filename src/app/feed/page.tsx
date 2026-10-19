import { loadFeed } from "@/features/feed/loadFeed";
import { FeedNextClient } from "@/features/feednext/FeedNextClient";
import type { FeedVideo } from "@/features/feed/FeedDataSource";
import type { Metadata } from "next";
import { transformApiVideo, type RawVideo } from "@/features/feed/mappers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requestHasSession } from "@/lib/cookies";
import { getFlowState } from "@/lib/flow/server";
import "@/features/feednext/feednext.css";

export const dynamic = "force-dynamic";

// "/" renders this same feed and is the primary indexable URL, so /feed
// declares the root as canonical instead of competing with it as a duplicate
// of identical content. Declared explicitly rather than inheriting a
// root-layout default.
export const metadata: Metadata = {
  alternates: { canonical: "/" },
};

export default async function FeedPage({
  searchParams,
}: {
  searchParams: Promise<{ v?: string; tab?: string; product?: string; src?: string }>;
}) {
  const params = await searchParams;
  const targetVideoId = params.v;
  const tab = params.tab === "following" ? "following" : "for-you";

  const shareSource = typeof params.src === "string" ? params.src.slice(0, 20) : undefined;
  if (shareSource) {
    // Phase 1 security fix: record_events_batch is no longer directly callable
    // by anon/authenticated. Use the trusted RPC with a server-validated viewer ID.
    const sessionSupabase = await createClient();
    const adminSupabase = createAdminClient();
    let viewerId: string | null = null;
    try {
      const { data: { user } } = await sessionSupabase.auth.getUser();
      if (user) viewerId = user.id;
    } catch {
      // Anonymous referral visit — viewerId stays null. Preserves existing behavior.
    }
    // Fire-and-forget analytics: never block the feed render on this write.
    // Log RPC failures so a missing function can never silently drop events again.
    // p_viewer_id is null for anonymous visits: the function declares no default
    // (so the arg is required) but explicitly tolerates null via
    // coalesce(p_viewer_id, '') — verified against the live function body.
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

  const hasSession = await requestHasSession();

  // The flow gate already ran in feed/layout.tsx (and in app/page.tsx for "/"),
  // and getFlowState() is request-cached — so this is the same read, not a new
  // one. canUpload is the canonical capability predicate, which is what the
  // /upload route and the upload API enforce.
  const flow = await getFlowState();

  const feedParams = new URLSearchParams();
  if (tab === "following") feedParams.set("tab", "following");
  // skipAuth=true renders the feed without viewer personalization (isLiked/isSaved
  // stay false). Only safe for anonymous users; authenticated users get a
  // personalized server render so the client never needs a duplicate refetch.
  //
  // RPC failure must not 500 the feed — degrade to an empty list so the page
  // renders (with a retry affordance on the client) instead of crashing.
  const fallback = { videos: [], viewerId: null, nextCursor: undefined };
  const { videos, viewerId, nextCursor } = (await loadFeed(feedParams, !hasSession).catch((err) => {
    console.error("[feed/page] loadFeed failed, rendering empty:", err instanceof Error ? err.message : String(err));
    return fallback;
  })) ?? fallback;

  return (
    <>
      <div className="fn-sr">
        <h1>Getnayi — short-form video product discovery</h1>
        <p>
          Watch product reviews, tutorials, and demos from creators and brands. Find products through
          video and shop confidently. Every linked product carries an honest disclosure label —
          self-purchased, affiliate, or paid partnership.
        </p>
      </div>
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
