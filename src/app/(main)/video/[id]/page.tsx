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
  const signed = signDetailUrls(raw) as Record<string, unknown> & {
    isLiked?: boolean;
    isSaved?: boolean;
  };
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (user) {
      const [{ data: likeRow }, { data: saveRow }] = await Promise.all([
        supabase.from("Like").select("id").eq("userId", user.id).eq("videoId", id).maybeSingle(),
        supabase.from("Save").select("id").eq("userId", user.id).eq("videoId", id).maybeSingle(),
      ]);
      signed.isLiked = !!likeRow;
      signed.isSaved = !!saveRow;
    }
  } catch {}
  return apiVideo(signed);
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
  const creatorName = video.creator.displayName || video.creator.username || "Getnayi creator";
  const product = video.product && video.product.title ? video.product : null;
  const priceLabel = product && product.price ? ` — ₹${Number(product.price).toLocaleString("en-IN")}` : "";
  const title = (video.caption ?? product?.title ?? "").slice(0, 80) || `${creatorName} on Getnayi`;
  const descParts: string[] = [];
  if (video.caption) descParts.push(video.caption.slice(0, 110));
  if (product?.title) descParts.push(product.title.slice(0, 80));
  if (priceLabel) descParts.push(priceLabel.trim());
  descParts.push(`by ${creatorName} on Getnayi`);
  let description = descParts.join(" · ").slice(0, 160);
  if (!description) description = `Watch ${creatorName}'s video on Getnayi — short-form video product discovery.`;
  const images = video.posterUrl ? [{ url: video.posterUrl, width: 720, height: 1280, alt: title }] : [{ url: "/social/og-image.png", width: 1200, height: 630, alt: "Getnayi" }];
  const canonical = videoShareUrl(id);
  return {
    title,
    description,
    alternates: { canonical },
    openGraph: {
      title,
      description,
      type: "video.other",
      url: canonical,
      images,
      siteName: "Getnayi",
      locale: "en_IN",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: images.map((i) => (typeof i === "string" ? i : i.url)),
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
