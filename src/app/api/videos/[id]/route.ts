import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { deleteStreamVideo, isStreamConfigured, signedStreamUrl } from "@/lib/bunny";
import { getBunnySignedAssetUrls } from "@/lib/bunny-signed-assets";
import { applyHeaders, sharedCacheHeaders, noStoreHeaders } from "@/lib/http";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";
import { requireAuth } from "@/lib/session";
import { isValidGuid } from "@/lib/validate";
import { cachedJson } from "@/lib/redis";

// Anonymous views of published videos are viewer-independent  -  safe to share.
const ANON_CACHE = sharedCacheHeaders({ ttlSeconds: 60, swrSeconds: 300 });
// Logged-in views reflect per-viewer visibility  -  never shared.
const USER_CACHE = noStoreHeaders();

function guidFromStreamUrl(url: string | null | undefined): string | null {
  if (!url || !isStreamConfigured()) return null;
  const host = process.env.BUNNY_STREAM_CDN_HOSTNAME;
  if (!host || !url.startsWith(`https://${host}/`)) return null;
  const guid = url.slice(`https://${host}/`.length).split("/")[0];
  return guid && /^[a-zA-Z0-9-]{8,64}$/.test(guid) ? guid : null;
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const limitPromise = rateLimit({
    key: `video:ip:${ipKey(request)}:${request.nextUrl.pathname}`,
    limit: 120,
    windowMs: 60_000,
  });
  const [supabase, { id }] = await Promise.all([createClient(), params]);
  const viewerPromise = supabase.auth.getUser();

  const limit = await limitPromise;
  if (!limit.ok) return rateLimitedResponse(limit.retryAfterMs ?? 60_000);

  if (!isValidGuid(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });

  // get_video_detail gates visibility via auth.uid() (drafts, private accounts,
  // followers-only videos)  -  its result is viewer-dependent, so the Redis cache
  // must be keyed per viewer, never shared.
  const {
    data: { user },
  } = await viewerPromise;
  const viewerKey = user?.id ?? "anon";

  const fetchDetail = async () => {
    const { data, error } = await supabase.rpc("get_video_detail", {
      p_video_id: id,
    });
    if (error) {
      console.error("Video detail error:", error);
      return null;
    }
    return data as Record<string, unknown> | null;
  };

  const video = await cachedJson(`video:detail:v1:${viewerKey}:${id}`, 60, fetchDetail);
  // Visibility gate applies to everyone (owner has access to their own settings, not drafts)
  if (!video) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const assets = await getBunnySignedAssetUrls(video.videoUrl as string | null);
  return applyHeaders(
    NextResponse.json({
      video: {
        ...video,
        videoUrl: assets?.videoUrl ?? (video.videoUrl ? signedStreamUrl(video.videoUrl as string, 2 * 60 * 60) : video.videoUrl),
        thumbnailUrl: assets?.thumbnailUrl ?? (video.thumbnailUrl
          ? signedStreamUrl(video.thumbnailUrl as string, 24 * 60 * 60)
          : video.thumbnailUrl),
      },
    }),
    viewerKey === "anon" ? ANON_CACHE : USER_CACHE
  );
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const limitPromise = rateLimit({
    key: `video:delete:${ipKey(request)}`,
    limit: 10,
    windowMs: 60_000,
  });
  const authPromise = requireAuth().then(
    (user) => ({ ok: true as const, user }),
    () => ({ ok: false as const })
  );

  const limit = await limitPromise;
  if (!limit.ok) return rateLimitedResponse(limit.retryAfterMs ?? 60_000);

  const auth = await authPromise;
  if (!auth.ok) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const me = auth.user;

  const { id } = await params;
  if (!isValidGuid(id)) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const supabase = await createClient();

  const { data: meta, error: metaError } = await supabase.rpc("get_my_video_meta", {
    p_video_id: id,
  });
  if (metaError) {
    console.error("Video meta error:", metaError);
    return NextResponse.json({ error: "Failed to delete video" }, { status: 500 });
  }
  const videoMeta = meta as Record<string, unknown> | null;
  if (!videoMeta) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (videoMeta.status === "DELETED") return NextResponse.json({ error: "Not found" }, { status: 404 });

  const { data, error } = await supabase.rpc("delete_my_video", { p_video_id: id });
  if (error) {
    console.error("Video delete error:", error);
    return NextResponse.json({ error: "Failed to delete video" }, { status: 500 });
  }
  const result = data as { deleted?: boolean } | null;
  if (!result?.deleted) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const guid = guidFromStreamUrl(videoMeta.videoUrl as string | null);
  let bunnyDeleted: boolean | null = null;
  if (guid) {
    try {
      await deleteStreamVideo(guid);
      bunnyDeleted = true;
    } catch (err) {
      bunnyDeleted = false;
      console.error(`Bunny cleanup failed for video ${id} (user ${me.id}):`, err instanceof Error ? err.message : String(err));
    }
  }

  return NextResponse.json({ ok: true, bunnyDeleted });
}
