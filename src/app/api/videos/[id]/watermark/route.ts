import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { signedStreamUrl } from "@/lib/bunny";
import { getBunnySignedAssetUrls } from "@/lib/bunny-signed-assets";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { isValidGuid } from "@/lib/validate";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const [limit, supabase, { id }] = await Promise.all([
    rateLimit({
      key: `watermark:${ipKey(request)}`,
      limit: 30,
      windowMs: 60_000,
    }),
    createClient(),
    params,
  ]);
  if (!limit.ok) return rateLimitedResponse(limit.retryAfterMs ?? 60_000);
  if (!isValidGuid(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { data, error } = await supabase.rpc("get_video_detail", { p_video_id: id });
  if (error || !data) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }
  const video = data as Record<string, unknown>;
  const rawUrl = (video.videoUrl as string | null) ?? null;
  const username = ((video.creator as Record<string, unknown> | undefined)?.username as string | undefined) ?? (video.username as string | undefined) ?? "creator";
  const assets = await getBunnySignedAssetUrls(rawUrl);
  const playbackUrl = assets?.videoUrl ?? (rawUrl ? signedStreamUrl(rawUrl, 2 * 60 * 60) : null);

  if (!playbackUrl) return NextResponse.json({ error: "No video" }, { status: 404 });

  const watermarkText = `getnayi.com \u00B7 @${username}`;
  const url = new URL(playbackUrl);
  url.searchParams.set("watermark", "1");
  url.searchParams.set("handle", username.replace(/^@/, ""));

  return NextResponse.json({
    watermarkedUrl: url.toString(),
    watermarkText,
    originalUrl: playbackUrl,
    handle: username,
  });
}
