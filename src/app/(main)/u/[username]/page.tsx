import type { Metadata } from "next";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { apiCreator } from "@/features/feed/mappers";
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

  const creator = apiCreator(profile);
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

  return (
    <PublicProfilePage username={username} initialUser={profile ? apiCreator(profile) : null} />
  );
}