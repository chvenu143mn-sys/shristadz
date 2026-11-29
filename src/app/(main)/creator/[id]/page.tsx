import { cache } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/session";
import { isValidGuid } from "@/lib/validate";
import { apiCreator, apiVideo, type RawCreator, type RawVideo } from "@/features/feed/mappers";
import { LoadError } from "@/components/states/LoadError";
import CreatorClient from "./CreatorClient";
import { colors as C } from "@/design-system";

export const dynamic = "force-dynamic";

// Request-cached: generateMetadata and the page both need the profile, and
// without this wrapper every profile view paid for the same RPC twice.
const loadProfile = cache(async (id: string) => {
  const supabase = await createClient();
  return supabase.rpc("get_user_profile", { p_user_id: id });
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  if (!isValidGuid(id)) return { title: "Creator not found" };

  const { data, error } = await loadProfile(id);
  if (error || !data) return { title: "Creator not found" };

  const raw = data as unknown as RawCreator & { bio?: string | null };
  const creator = apiCreator(raw);
  const title = creator.username
    ? `${creator.displayName} (@${creator.username})`
    : creator.displayName;
  const description =
    raw.bio?.trim().slice(0, 160) ||
    creator.bio?.slice(0, 160) ||
    `Watch product reviews, tutorials, and demos from ${creator.displayName} on Getnayi.`;
  // /u/<handle> is the canonical public profile (sitemap, shared links); this
  // id-based route is the same person and must not compete with it in search.
  const url = creator.username ? `/u/${creator.username}` : `/creator/${id}`;
  const images = creator.avatarUrl.startsWith("http") ? [{ url: creator.avatarUrl }] : undefined;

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

export default async function CreatorProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isValidGuid(id)) notFound();

  const supabase = await createClient();
  const viewer = await getCurrentUser(supabase);

  const [{ data: creator, error: creatorError }, { data: feed, error: videosError }] = await Promise.all([
    loadProfile(id),
    supabase.rpc("get_feed_videos", { p_limit: 50, p_creator_id: id }),
  ]);

  // A failed request is not a missing creator: keep the page and offer retry
  // instead of telling every visitor the account is gone.
  if (creatorError) {
    console.error("[creator/[id]] get_user_profile failed:", creatorError.message);
    return (
      <div style={{ maxWidth: 720, margin: "0 auto", padding: "0 16px 48px", color: C.ink }}>
        <LoadError title="We couldn't load this creator" description="Something went wrong while fetching this profile. Check your connection and try again." />
      </div>
    );
  }

  // Confirmed empty result: the creator does not exist.
  if (!creator) notFound();

  if (videosError) {
    console.error("[creator/[id]] get_feed_videos failed:", videosError.message);
  }

  const initialFollowing = Boolean((creator as { isFollowing?: unknown } | null)?.isFollowing);

  return (
    <div style={{ maxWidth: 720, margin: "0 auto", padding: "0 16px 48px", color: C.ink }}>
      <CreatorClient
        creator={apiCreator(creator as unknown as RawCreator)}
        videos={((feed as { videos?: RawVideo[] } | null)?.videos ?? []).map(apiVideo)}
        viewerId={viewer?.id ?? null}
        initialFollowing={initialFollowing}
      />
    </div>
  );
}
