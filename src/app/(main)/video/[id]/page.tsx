import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { isValidGuid } from "@/lib/validate";
import { isStreamConfigured, signedStreamUrl, signedThumbnailUrl } from "@/lib/bunny";
import { videoShareUrl } from "@/lib/share";
import { apiVideo } from "@/features/feed/mappers";
import { VideoPlayerPageClient } from "./VideoPlayerPageClient";
import { cache } from "react";

function signDetailUrls(raw: Record<string, unknown>): Record<string, unknown> {
  if (!isStreamConfigured()) return raw;
  const videoUrl = typeof raw.videoUrl === "string" ? raw.videoUrl : "";
  let guid: string | null = null;
  try {
    guid = new URL(videoUrl).pathname.split("/").filter(Boolean)[0] ?? null;
  } catch {
    guid = null;
  }
  if (!guid || !isValidGuid(guid)) return raw;
  return {
    ...raw,
    videoUrl: signedStreamUrl(videoUrl, 2 * 60 * 60),
    thumbnailUrl: signedThumbnailUrl(guid),
  };
}

// React cache() dedupes multiple loadVideo calls within a single render pass.
// get_video_detail returns the video object directly as `data`.
const loadVideo = cache(async function loadVideo(id: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_video_detail", { p_video_id: id });
  if (error) throw error;
  const raw = data as Record<string, unknown> | null | undefined;
  if (!raw) return null;
  return apiVideo(signDetailUrls(raw));
});

const loadSocialProof = cache(async function loadSocialProof(id: string) {
  const supabase = await createClient();
  const { data } = await supabase.rpc("get_video_social_proof", { p_video_id: id });
  const raw = data as Record<string, unknown> | null | undefined;
  if (!raw) return null;
  return {
    weeklyViewers: Number(raw.weeklyViewers ?? 0),
    weeklyShares: Number(raw.weeklyShares ?? 0),
    weeklyStoreClicks: Number(raw.weeklyStoreClicks ?? 0),
  };
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const video = await loadVideo(id).catch(() => null);
  if (!video) return { title: "Video not found" };

  const title = (video.caption ?? "").slice(0, 80) || "Video - Getnayi";
  const description = (video.caption ?? "").slice(0, 160) || `Watch ${video.creator.displayName}'s video on Getnayi`;
  const images = video.posterUrl ? [{ url: video.posterUrl }] : undefined;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "video.other",
      url: videoShareUrl(id),
      images,
      siteName: "Getnayi",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images,
    },
  };
}

export default async function VideoPlayerPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [initialVideo, socialProof] = await Promise.all([
    loadVideo(id).catch(() => null),
    loadSocialProof(id).catch(() => null),
  ]);
  return <VideoPlayerPageClient key={id} id={id} initialVideo={initialVideo} socialProof={socialProof} />;
}
