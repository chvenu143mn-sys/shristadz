import "server-only";
import { getStreamVideo, isStreamConfigured } from "@/lib/bunny";

const GUID_RE = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i;
const MAX_CACHE_MS = 90 * 60 * 1000;
const CACHE_SKEW_MS = 60 * 1000;

export type SignedAssets = { videoUrl: string; thumbnailUrl: string };

const cache = new Map<string, { value: SignedAssets; expiresAt: number }>();

export function bunnyGuidFromUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  return url.match(GUID_RE)?.[0] ?? null;
}

/**
 * Bunny's Stream pull zone uses CDN directory tokens: Bunny itself returns a
 * signed `playlistUrl` whose token path is `/<guid>/`, which authorises every
 * asset under that directory (playlist, segments, thumbnail). The app's older
 * query-style `?token=` signing is rejected by that pull zone, so reuse the
 * token Bunny issued instead of generating one locally. One API lookup per guid
 * is cached until shortly before the token expires.
 */
export async function getBunnySignedAssetUrls(
  url: string | null | undefined
): Promise<SignedAssets | null> {
  const guid = bunnyGuidFromUrl(url);
  if (!guid || !isStreamConfigured()) return null;

  const hit = cache.get(guid);
  if (hit && hit.expiresAt > Date.now()) return hit.value;

  try {
    const info = (await getStreamVideo(guid)) as { playlistUrl?: string } | null;
    const playlistUrl = info?.playlistUrl;
    if (!playlistUrl || !playlistUrl.includes("bcdn_token=")) return null;

    const marker = `/${guid}/`;
    const markerIndex = playlistUrl.lastIndexOf(marker);
    if (markerIndex < 0) return null;
    const prefix = playlistUrl.slice(0, markerIndex);

    const expires = Number(playlistUrl.match(/[?&]expires=(\d+)/)?.[1] ?? 0) * 1000;
    const cacheUntil = expires > Date.now()
      ? Math.min(expires - CACHE_SKEW_MS, Date.now() + MAX_CACHE_MS)
      : Date.now() + MAX_CACHE_MS;

    const value: SignedAssets = {
      videoUrl: playlistUrl,
      thumbnailUrl: `${prefix}${marker}thumbnail.jpg`,
    };
    cache.set(guid, { value, expiresAt: Math.max(cacheUntil, Date.now() + 60_000) });
    return value;
  } catch {
    return null;
  }
}
