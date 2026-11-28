import { createHash } from "node:crypto";
import { signedStreamUrl, streamUrls } from "@/lib/bunny";
import { siteUrl } from "@/lib/site";

const PLAYLIST_MAX_BYTES = 256 * 1024;
const SEGMENT_MAX_BYTES = 2 * 1024 * 1024;
const FETCH_TIMEOUT_MS = 10_000;

/**
 * Read at most `max` bytes from a body. Exceeding the bound cancels the stream
 * and returns null, so a hostile or misconfigured origin cannot make this read
 * an unbounded amount of data.
 */
async function readLimited(res: Response, max: number): Promise<Buffer | null> {
  const body = res.body;
  if (!body) return null;

  const reader = body.getReader();
  const chunks: Buffer[] = [];
  let total = 0;

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > max) {
        await reader.cancel().catch(() => {});
        return null;
      }
      chunks.push(Buffer.from(value));
    }
  } catch {
    return null;
  }

  return Buffer.concat(chunks);
}

function isPlaylistType(contentType: string | null): boolean {
  if (!contentType) return false;
  return /mpegurl|m3u8|vnd\.apple/i.test(contentType);
}

function isSegmentType(contentType: string | null): boolean {
  if (!contentType) return false;
  return /^video\//i.test(contentType) || /octet-stream|binary/i.test(contentType);
}

function firstSegmentUri(playlist: string): string | null {
  for (const rawLine of playlist.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith("#")) continue;
    return line;
  }
  return null;
}

/**
 * Content identity for an encoded asset: sha256 of the first media segment
 * plus the reported storage size and duration.
 *
 * The first segment is deterministic per encode, so a byte-identical re-upload
 * produces a byte-identical digest, while a re-encode changes it either way.
 * `storageSize` and `lengthSeconds` are folded in so a segment collision alone
 * cannot match.
 *
 * Returns null on every failure path and never throws, so the webhook's control
 * flow is unchanged when the CDN is unreachable.
 */
export async function assetFingerprintFor(
  guid: string,
  meta: { storageSize: number; lengthSeconds: number },
): Promise<string | null> {
  try {
    const playlistUrl = signedStreamUrl(streamUrls(guid).hls, 300);

    const playlistRes = await fetch(playlistUrl, {
      headers: { Referer: siteUrl() + "/" },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });

    if (!playlistRes.ok || !isPlaylistType(playlistRes.headers.get("content-type"))) {
      return null;
    }

    const playlistBytes = await readLimited(playlistRes, PLAYLIST_MAX_BYTES);
    if (!playlistBytes) return null;

    const uri = firstSegmentUri(playlistBytes.toString("utf8"));
    if (!uri) return null;

    let segmentUrl: string;
    try {
      segmentUrl = new URL(uri, playlistUrl).toString();
    } catch {
      return null;
    }

    const segmentRes = await fetch(segmentUrl, {
      headers: { Referer: siteUrl() + "/" },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });

    if (!segmentRes.ok || !isSegmentType(segmentRes.headers.get("content-type"))) {
      return null;
    }

    const segmentBytes = await readLimited(segmentRes, SEGMENT_MAX_BYTES);
    if (!segmentBytes) return null;

    return createHash("sha256")
      .update(segmentBytes)
      .update(String(meta.storageSize))
      .update(String(meta.lengthSeconds))
      .digest("hex");
  } catch {
    return null;
  }
}
