import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { formatFeedVideos } from "@/features/feed/loadFeed";
import { apiVideo, type RawVideo } from "@/features/feed/mappers";
import { ProfileNext } from "@/features/profile/ProfileNext";
import { getFlowState } from "@/lib/flow/server";
import "@/features/profile/profile.css";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

type Me = {
  id: string;
  username: string;
  name: string | null;
  image: string | null;
  bio: string | null;
  email: string;
  followerCount: number;
  referralCode?: string | null;
  referralCount?: number;
};

export default async function ProfilePage() {
  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const [meResult, postsResult, likedResult, savedResult] = await Promise.all([
    supabase.rpc("get_me_data", { p_user_id: user.id }),
    supabase.rpc("get_feed_videos", {
      p_limit: 50,
      p_cursor_ts: undefined,
      p_cursor_id: undefined,
      p_creator_id: user.id,
      p_category_slug: undefined,
      p_creator_ids: undefined,
      p_viewer_id: user.id,
    }),
    supabase.rpc("get_public_liked_videos", { p_user_id: user.id, p_limit: 50 }),
    supabase.rpc("get_saved_videos", { p_user_id: user.id, p_limit: 50 }),
  ]);
  if (meResult.error) console.error("[profile] get_me_data failed:", meResult.error.message);
  if (postsResult.error) console.error("[profile] posts failed:", postsResult.error.message);
  if (likedResult.error) console.error("[profile] liked failed:", likedResult.error.message);
  if (savedResult.error) console.error("[profile] saved failed:", savedResult.error.message);

  const me = (meResult.data as Me | null) ?? {
    id: user.id,
    username: user.username,
    name: user.name,
    image: user.image,
    bio: null,
    email: user.email,
    followerCount: 0,
  };
  if (!meResult.data) console.error("[profile] using session fallback for me");

  const postsRows = (postsResult.data as { videos?: unknown[] } | null)?.videos ?? [];
  const postVideos = formatFeedVideos(postsRows).map(apiVideo);

  function extractItems(raw: unknown): RawVideo[] {
    if (Array.isArray(raw)) return raw;
    if (raw && typeof raw === "object" && "items" in raw) {
      const items = (raw as { items?: RawVideo[] }).items;
      return Array.isArray(items) ? items : [];
    }
    return [];
  }
  const likedVideos = extractItems(likedResult.data).map(apiVideo);
  const savedVideos = extractItems(savedResult.data).map(apiVideo);

  // Request-cached: the (main) layout's enforceFlow() already resolved this,
  // including the creator-capability query. No second read.
  const flow = await getFlowState();

  return (
    <ProfileNext
      me={me}
      postVideos={postVideos}
      likedVideos={likedVideos}
      savedVideos={savedVideos}
      canUpload={flow.canUpload}
    />
  );
}
