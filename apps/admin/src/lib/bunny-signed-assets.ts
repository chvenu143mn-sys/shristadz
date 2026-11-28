import "server-only";
import { getStreamVideo, isStreamConfigured } from "@/lib/bunny";

const GUID_RE = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i;
const MAX_CACHE_MS = 90 * 60 * 1000;
const CACHE_SKEW_MS = 60 * 1000;

// A guid Bunny no longer holds (deleted video, purged library) answers with a
// null lookup. Remembering that answer is the difference between one upstream
// call per dead row per page load and one per five minutes per instance - and a
// deleted video never becomes signable again. Five minutes bounds the wait for a
// pull-zone fix that was the real cause.
const ABSENT_TTL_MS = 5 * 60 * 1000;
// A thrown lookup (timeout, upstream 5xx, an open circuit) says nothing about
// the guid, so it is remembered only long enough to stop a burst of page loads
// repeating the same call.
const TRANSIENT_TTL_MS = 30 * 1000;
// Positives live for their token lifetime; negatives for the TTLs above. Without
// a ceiling a warm instance keeps one entry for every video it has ever served.
const MAX_ENTRIES = 1000;

export type SignedAssets = {
  videoUrl: string;
  thumbnailUrl: string;
  fastStartUrl: string;
  fastStartFallbackUrl: string;
};

type CacheEntry = { value: SignedAssets | null; expiresAt: number };

const cache = new Map<string, CacheEntry>();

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

  let info: { playlistUrl?: string } | null = null;
  try {
    info = (await getStreamVideo(guid)) as { playlistUrl?: string } | null;
  } catch {
    remember(guid, null, TRANSIENT_TTL_MS);
    return null;
  }

  const playlistUrl = info?.playlistUrl;
  if (!playlistUrl || !playlistUrl.includes("bcdn_token=")) {
    remember(guid, null, ABSENT_TTL_MS);
    return null;
  }

  const marker = `/${guid}/`;
  const markerIndex = playlistUrl.lastIndexOf(marker);
  if (markerIndex < 0) {
    remember(guid, null, ABSENT_TTL_MS);
    return null;
  }

  const prefix = playlistUrl.slice(0, markerIndex);
  const expires = Number(playlistUrl.match(/[?&]expires=(\d+)/)?.[1] ?? 0) * 1000;
  const cacheUntil = expires > Date.now()
    ? Math.min(expires - CACHE_SKEW_MS, Date.now() + MAX_CACHE_MS)
    : Date.now() + MAX_CACHE_MS;

  const value: SignedAssets = {
    videoUrl: playlistUrl,
    thumbnailUrl: `${prefix}${marker}thumbnail.jpg`,
    fastStartUrl: `${prefix}${marker}play_480p.mp4`,
    fastStartFallbackUrl: `${prefix}${marker}play_240p.mp4`,
  };
  remember(guid, value, Math.max(cacheUntil - Date.now(), 60_000));
  return value;
}

function remember(guid: string, value: SignedAssets | null, ttlMs: number) {
  cache.set(guid, { value, expiresAt: Date.now() + ttlMs });
  if (cache.size > MAX_ENTRIES) prune();
}

function prune() {
  const now = Date.now();
  for (const [guid, entry] of cache) {
    if (entry.expiresAt <= now) cache.delete(guid);
  }
  // Map iterates in insertion order, so this drops the entries nearest eviction
  // first and leaves the most recent work cached.
  const target = Math.floor(MAX_ENTRIES * 0.8);
  for (const guid of cache.keys()) {
    if (cache.size <= target) break;
    cache.delete(guid);
  }
}

export function __resetSignedAssetCacheForTests() {
  cache.clear();
}
