import type { Metadata } from "next";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { apiCreator, type RawCreator } from "@/features/feed/mappers";
import { loadFeed } from "@/features/feed/loadFeed";
import { getFlowState } from "@/lib/flow/server";
import { PublicProfilePage } from "./ProfileClient";

const fetchProfileByUsername = cache(async (username: string) => {
  if (!/^[a-z0-9_]{1,30}$/i.test(username)) return null;
  const supabase = await createClient();
  const { data } = await supabase.rpc("get_user_profile_by_username", {
    p_username: username,
  });
  return data ?? null;
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ username: string }>;
}): Promise<Metadata> {
  const { username } = await params;
  const profile = await fetchProfileByUsername(username);

  if (!profile) {
    return { title: "User not found" };
  }

  const creator = apiCreator(profile as unknown as RawCreator);
  const title = `${creator.displayName} (@${username})`;
  const description =
    creator.bio?.slice(0, 160) ||
    "Short-form product reviews, tutorials, and demos from creators on Getnayi.";
  const images = creator.avatarUrl.startsWith("http") ? [{ url: creator.avatarUrl }] : undefined;
  const url = `/u/${username}`;

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title: `${title} on Getnayi`,
      description,
      type: "profile",
      url,
      images,
    },
    twitter: {
      card: "summary_large_image",
      title: `${title} on Getnayi`,
      description,
      images,
    },
  };
}

export default async function UserProfilePage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  const profile = await fetchProfileByUsername(username);
  const creator = profile ? apiCreator(profile as unknown as RawCreator) : null;

  // The grid is the page's only real content, and /api/feed runs the exact same
  // helper  -  resolving it here paints it in the SSR HTML instead of one round
  // trip after hydration. null (RPC failure) falls back to the client fetch.
  const initialVideos = creator
    ? await loadFeed(new URLSearchParams({ creatorId: creator.id }))
        .then((result) => result.videos)
        .catch((err) => {
          console.error(
            "[u/username] loadFeed failed, deferring to the client fetch:",
            err instanceof Error ? err.message : String(err)
          );
          return null;
        })
    : null;

  // Request-cached: the (main) layout's enforceFlow() already resolved this.
  const flow = await getFlowState();

  return (
    <PublicProfilePage
      username={username}
      initialUser={creator}
      initialVideos={initialVideos}
      canUpload={flow.canUpload}
    />
  );
}