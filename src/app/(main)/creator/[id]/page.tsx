import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { isValidGuid } from "@/lib/validate";
import { apiCreator, apiVideo, type RawCreator, type RawVideo } from "@/features/feed/mappers";
import CreatorClient from "./CreatorClient";
import { colors as C } from "@/design-system";

export const dynamic = "force-dynamic";

export default async function CreatorProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isValidGuid(id)) {
    return <CreatorClient creator={null} videos={[]} viewerId={null} initialFollowing={false} />;
  }

  const supabase = await createClient();
  const viewer = await getCurrentUser(supabase);

  const [{ data: creator, error: creatorError }, { data: feed, error: videosError }] = await Promise.all([
    supabase.rpc("get_user_profile", { p_user_id: id }),
    supabase.rpc("get_feed_videos", { p_limit: 50, p_creator_id: id }),
  ]);

  if (creatorError) {
    console.error("[creator/[id]] get_user_profile failed:", creatorError.message);
    return <CreatorClient creator={null} videos={[]} viewerId={viewer?.id ?? null} initialFollowing={false} />;
  }
  if (!creator) {
    return <CreatorClient creator={null} videos={[]} viewerId={viewer?.id ?? null} initialFollowing={false} />;
  }

  if (videosError) {
    console.error("[creator/[id]] get_feed_videos failed:", videosError.message);
    return <CreatorClient creator={null} videos={[]} viewerId={viewer?.id ?? null} initialFollowing={false} />;
  }

  const initialFollowing = Boolean((creator as { isFollowing?: unknown } | null)?.isFollowing);

  return (
    <div style={{ maxWidth: 1080, margin: "0 auto", padding: "28px 20px 80px", color: C.ink }}>
      <CreatorClient
        creator={apiCreator(creator as unknown as RawCreator)}
        videos={((feed as { videos?: RawVideo[] } | null)?.videos ?? []).map(apiVideo)}
        viewerId={viewer?.id ?? null}
        initialFollowing={initialFollowing}
      />
    </div>
  );
}