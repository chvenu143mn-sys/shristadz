import { createHash, createHmac } from "node:crypto";

const STREAM_BASE = "https://video.bunnycdn.com/library";
const STORAGE_BASE = "https://storage.bunnycdn.com";

const PLAYBACK_TOKEN_TTL_SECONDS = 2 * 60 * 60;
const IMAGE_TOKEN_TTL_SECONDS = 24 * 60 * 60;

function streamConfig() {
  const libraryId = process.env.BUNNY_STREAM_LIBRARY_ID;
  const apiKey = process.env.BUNNY_STREAM_API_KEY;
  const cdnHost = process.env.BUNNY_STREAM_CDN_HOSTNAME;
  if (!libraryId || !apiKey || !cdnHost) {
    throw new Error("Bunny Stream is not configured");
  }
  return { libraryId, apiKey, cdnHost };
}

function storageConfig() {
  const zone = process.env.BUNNY_STORAGE_ZONE;
  const apiKey = process.env.BUNNY_STORAGE_API_KEY;
  const cdnHost = process.env.BUNNY_STORAGE_CDN_HOSTNAME;
  if (!zone || !apiKey || !cdnHost) {
    throw new Error("Bunny Storage is not configured");
  }
  return { zone, apiKey, cdnHost };
}

export function isStreamConfigured() {
  return Boolean(
    process.env.BUNNY_STREAM_LIBRARY_ID &&
      process.env.BUNNY_STREAM_API_KEY &&
      process.env.BUNNY_STREAM_CDN_HOSTNAME
  );
}

export function isStorageConfigured() {
  return Boolean(
    process.env.BUNNY_STORAGE_ZONE &&
      process.env.BUNNY_STORAGE_API_KEY &&
      process.env.BUNNY_STORAGE_CDN_HOSTNAME
  );
}

export async function createStreamVideo(title: string) {
  const { libraryId, apiKey } = streamConfig();
  const res = await fetch(`${STREAM_BASE}/${libraryId}/videos`, {
    method: "POST",
    headers: { AccessKey: apiKey, "Content-Type": "application/json" },
    body: JSON.stringify({ title }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Bunny create video failed: ${res.status}`);
  const data = (await res.json()) as { guid: string };
  return data.guid;
}

export async function uploadStreamVideo(guid: string, file: Blob | ArrayBuffer) {
  const { libraryId, apiKey } = streamConfig();
  if (!/^[a-zA-Z0-9-]{8,64}$/.test(guid)) {
    throw new Error("Invalid video guid");
  }
  const body = file instanceof Blob ? Buffer.from(await file.arrayBuffer()) : Buffer.from(file);
  const res = await fetch(`${STREAM_BASE}/${libraryId}/videos/${guid}`, {
    method: "PUT",
    headers: { AccessKey: apiKey, "Content-Type": "application/octet-stream" },
    body,
    signal: AbortSignal.timeout(120_000),
  });
  if (!res.ok) throw new Error(`Bunny upload failed: ${res.status}`);
  return true;
}

export async function getStreamVideo(guid: string) {
  const { libraryId, apiKey } = streamConfig();
  if (!/^[a-zA-Z0-9-]{8,64}$/.test(guid)) {
    throw new Error("Invalid video guid");
  }
  const res = await fetch(`${STREAM_BASE}/${libraryId}/videos/${guid}`, {
    headers: { AccessKey: apiKey },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Bunny get video failed: ${res.status}`);
  return res.json() as Promise<{
    guid: string;
    title: string;
    status: number;
    length: number;
    thumbnailFileName?: string;
  }>;
}

export function streamUrls(guid: string) {
  const { cdnHost, libraryId } = streamConfig();
  if (!/^[a-zA-Z0-9-]{8,64}$/.test(guid)) {
    throw new Error("Invalid video guid");
  }
  return {
    hls: `https://${cdnHost}/${guid}/playlist.m3u8`,
    thumbnail: `https://${cdnHost}/${guid}/thumbnail.jpg`,
    preview: `https://${cdnHost}/${guid}/preview.webp`,
    iframe: `https://iframe.mediadelivery.net/embed/${libraryId}/${guid}`,
  };
}

// Bunny CDN Advanced token auth (docs.bunny.net/cdn/security/token-authentication/advanced):
// token = "HS256-" + Base64URL(HMAC-SHA256(security_key, signature_path + expires + signing_data))
// HLS needs path-based (directory) tokens so .ts segment requests inherit auth.
function base64UrlDigest(data: string, key: string): string {
  return createHmac("sha256", key)
    .update(data)
    .digest("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function signedQueryUrl(path: string, ttlSeconds: number): string {
  const { cdnHost, apiKey } = streamConfig();
  const expires = Math.floor(Date.now() / 1000) + ttlSeconds;
  const token = `HS256-${base64UrlDigest(`${path}${expires}`, apiKey)}`;
  return `https://${cdnHost}${path}?token=${token}&expires=${expires}`;
}

function signedDirectoryUrl(guid: string, ttlSeconds: number): string {
  const { cdnHost, apiKey } = streamConfig();
  const expires = Math.floor(Date.now() / 1000) + ttlSeconds;
  const tokenPath = `/${guid}/`;
  const token = `HS256-${base64UrlDigest(`${tokenPath}${expires}token_path=${tokenPath}`, apiKey)}`;
  return `https://${cdnHost}/bcdn_token=${token}&expires=${expires}&token_path=${encodeURIComponent(tokenPath)}${tokenPath}playlist.m3u8`;
}

export function signedPlaybackUrl(guid: string, opts?: { ttlSeconds?: number }): string {
  if (!/^[a-zA-Z0-9-]{8,64}$/.test(guid)) {
    throw new Error("Invalid video guid");
  }
  return signedDirectoryUrl(guid, opts?.ttlSeconds ?? PLAYBACK_TOKEN_TTL_SECONDS);
}

// Bunny Stream embed view token auth (bunny.net/docs/stream/token-authentication):
// HEX SHA256(token_security_key + video_id + expiration). Optional — only needed
// if "Embed View Token Authentication" is enabled on the stream library.
export function signedEmbedUrl(guid: string, opts?: { ttlSeconds?: number }): string {
  const { libraryId, apiKey } = streamConfig();
  if (!/^[a-zA-Z0-9-]{8,64}$/.test(guid)) {
    throw new Error("Invalid video guid");
  }
  const expires = Math.floor(Date.now() / 1000) + (opts?.ttlSeconds ?? PLAYBACK_TOKEN_TTL_SECONDS);
  const token = createHash("sha256").update(`${apiKey}${guid}${expires}`).digest("hex");
  return `https://iframe.mediadelivery.net/embed/${libraryId}/${guid}?token=${token}&expires=${expires}`;
}

export function signedThumbnailUrl(guid: string): string {
  if (!/^[a-zA-Z0-9-]{8,64}$/.test(guid)) {
    throw new Error("Invalid video guid");
  }
  return signedQueryUrl(`/${guid}/thumbnail.jpg`, IMAGE_TOKEN_TTL_SECONDS);
}

export function signedPreviewUrl(guid: string): string {
  if (!/^[a-zA-Z0-9-]{8,64}$/.test(guid)) {
    throw new Error("Invalid video guid");
  }
  return signedQueryUrl(`/${guid}/preview.webp`, IMAGE_TOKEN_TTL_SECONDS);
}

export function signedStreamUrl(url: string, ttlSeconds?: number): string {
  if (!isStreamConfigured()) return url;
  const { cdnHost } = streamConfig();
  const base = `https://${cdnHost}`;
  if (!url.startsWith(`${base}/`)) return url;
  const path = url.slice(base.length).split("?")[0];
  const ttl = ttlSeconds ?? PLAYBACK_TOKEN_TTL_SECONDS;
  // This project's Stream pull zone uses referer protection, not token auth —
  // tokens are inert and ignored. Keep the uniform query-token format for every
  // asset (playlists, segments inherit the referer gate; no token needed per-segment).
  // signedPlaybackUrl() remains available for a zone with token auth enabled.
  return signedQueryUrl(path, ttl);
}

export async function deleteStreamVideo(guid: string) {
  const { libraryId, apiKey } = streamConfig();
  if (!/^[a-zA-Z0-9-]{8,64}$/.test(guid)) {
    throw new Error("Invalid video guid");
  }
  const res = await fetch(`${STREAM_BASE}/${libraryId}/videos/${guid}`, {
    method: "DELETE",
    headers: { AccessKey: apiKey },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Bunny delete failed: ${res.status}`);
  return true;
}

export async function uploadStorageFile(
  path: string,
  file: Blob | ArrayBuffer | Uint8Array,
  contentType = "application/octet-stream"
) {
  const { zone, apiKey, cdnHost } = storageConfig();
  const body = file instanceof Blob
    ? Buffer.from(await file.arrayBuffer())
    : file instanceof ArrayBuffer
      ? Buffer.from(file)
      : Buffer.from(file);
  const cleanPath = path.replace(/^\/+/, "");
  if (!/^[a-zA-Z0-9._/-]+$/.test(cleanPath) || cleanPath.includes("..")) {
    throw new Error("Unsafe storage path");
  }
  const res = await fetch(`${STORAGE_BASE}/${zone}/${cleanPath}`, {
    method: "PUT",
    headers: { AccessKey: apiKey, "Content-Type": contentType },
    body,
    signal: AbortSignal.timeout(60_000),
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    throw new Error(`Bunny storage upload failed: ${res.status} ${txt.slice(0, 200)}`);
  }
  return `https://${cdnHost.toLowerCase()}/${cleanPath}`;
}

export async function deleteStorageFile(path: string) {
  const { zone, apiKey } = storageConfig();
  const cleanPath = path.replace(/^\/+/, "");
  if (!/^[a-zA-Z0-9._/-]+$/.test(cleanPath) || cleanPath.includes("..")) {
    throw new Error("Unsafe storage path");
  }
  const res = await fetch(`${STORAGE_BASE}/${zone}/${cleanPath}`, {
    method: "DELETE",
    headers: { AccessKey: apiKey },
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Bunny storage delete failed: ${res.status}`);
  return true;
}
