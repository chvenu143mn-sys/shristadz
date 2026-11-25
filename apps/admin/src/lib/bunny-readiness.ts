import "server-only";

const STREAM_API = "https://video.bunnycdn.com";
const GUID_RE = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i;
const LOOKUP_TIMEOUT_MS = 8000;

export type PlaybackReadiness = { ready: boolean; reason?: string };

export function bunnyGuidFromUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  return url.match(GUID_RE)?.[0] ?? null;
}

/**
 * A video must not go live until Bunny has finished encoding it. The public
 * playlist URL is written to Video at publish time, when the Stream asset is
 * still status 0 (queued): approving before encoding finishes publishes a row
 * whose HLS playlist does not exist, so the feed player spins forever.
 *
 * Fails closed: missing credentials, an unknown guid, an API error, or a
 * status/length that is not playable all block the transition. `fetchImpl` is
 * injectable so the gate is testable without network access.
 */
export async function bunnyPlaybackReady(
  videoUrl: string | null | undefined,
  fetchImpl: typeof fetch = fetch
): Promise<PlaybackReadiness> {
  const guid = bunnyGuidFromUrl(videoUrl);
  if (!guid) return { ready: false, reason: "Video has no Bunny asset" };

  const apiKey = process.env.BUNNY_STREAM_API_KEY;
  const libraryId = process.env.BUNNY_STREAM_LIBRARY_ID;
  if (!apiKey || !libraryId) {
    return { ready: false, reason: "Bunny API credentials are not configured" };
  }

  try {
    const res = await fetchImpl(
      `${STREAM_API}/library/${encodeURIComponent(libraryId)}/videos/${guid}`,
      {
        headers: { AccessKey: apiKey },
        cache: "no-store",
        signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
      }
    );
    if (!res.ok) {
      return { ready: false, reason: `Bunny asset lookup failed (${res.status})` };
    }
    const info = (await res.json()) as { status?: number; length?: number };
    if (Number(info.status) !== 4) {
      return { ready: false, reason: `Bunny encoding not finished (status ${info.status ?? "unknown"})` };
    }
    if (!(Number(info.length) > 0)) {
      return { ready: false, reason: "Bunny stream has no playable duration" };
    }
    return { ready: true };
  } catch {
    return { ready: false, reason: "Bunny asset lookup timed out or failed" };
  }
}
