import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { isValidGuid } from "@/lib/validate";
import { apiCreator, apiVideo } from "@/features/feed/mappers";
import CreatorClient, { type EarningsSummary } from "./CreatorClient";

export const dynamic = "force-dynamic";

function mapEarnings(raw: any): EarningsSummary | null {
  if (!raw) return null;
  return {
    totalClicks: Number(raw?.totalClicks ?? 0),
    totalProductOpens: Number(raw?.totalProductOpens ?? 0),
    totalViews: Number(raw?.totalViews ?? 0),
    earningsPaise: Number(raw?.earningsPaise ?? 0),
    paidPaise: Number(raw?.paidPaise ?? 0),
    isCreator100: !!raw?.isCreator100,
  };
}

export default async function CreatorProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isValidGuid(id)) {
    return <CreatorClient creator={null} videos={[]} earnings={null} viewerId={null} initialFollowing={false} />;
  }

  const supabase = await createClient();
  const viewer = await getCurrentUser(supabase);

  const [{ data: creator, error: creatorError }, { data: feed, error: videosError }] = await Promise.all([
    supabase.rpc("get_user_profile", { p_user_id: id }),
    supabase.rpc("get_feed_videos", { p_limit: 50, p_creator_id: id }),
  ]);

  if (creatorError) {
    console.error("[creator/[id]] get_user_profile failed:", creatorError.message);
    return <CreatorClient creator={null} videos={[]} earnings={null} viewerId={viewer?.id ?? null} initialFollowing={false} />;
  }
  if (!creator) {
    return <CreatorClient creator={null} videos={[]} earnings={null} viewerId={viewer?.id ?? null} initialFollowing={false} />;
  }

  if (videosError) {
    console.error("[creator/[id]] get_feed_videos failed:", videosError.message);
    return <CreatorClient creator={null} videos={[]} earnings={null} viewerId={viewer?.id ?? null} initialFollowing={false} />;
  }

  const isSelf = viewer?.id === id;
  let earnings = null;
  if (isSelf) {
    const { data: earningsData } = await supabase.rpc("get_creator_earnings_summary", { p_creator_id: id });
    earnings = mapEarnings(earningsData);
  }

  const initialFollowing = Boolean((creator as any)?.isFollowing);

  return (
    <CreatorClient
      creator={apiCreator(creator)}
      videos={((feed as { videos?: unknown[] } | null)?.videos ?? []).map(apiVideo)}
      earnings={earnings}
      viewerId={viewer?.id ?? null}
      initialFollowing={initialFollowing}
    />
  );
}
