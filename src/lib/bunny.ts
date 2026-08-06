const STREAM_BASE = "https://video.bunnycdn.com/library";
const STORAGE_BASE = "https://storage.bunnycdn.com";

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

export async function deleteStreamVideo(guid: string) {
  const { libraryId, apiKey } = streamConfig();
  if (!/^[a-zA-Z0-9-]{8,64}$/.test(guid)) {
    throw new Error("Invalid video guid");
  }
  const res = await fetch(`${STREAM_BASE}/${libraryId}/videos/${guid}`, {
    method: "DELETE",
    headers: { AccessKey: apiKey },
  });
  if (!res.ok) throw new Error(`Bunny delete failed: ${res.status}`);
  return true;
}

export async function uploadStorageFile(
  path: string,
  file: Blob | ArrayBuffer,
  contentType = "application/octet-stream"
) {
  const { zone, apiKey, cdnHost } = storageConfig();
  const body = file instanceof Blob ? Buffer.from(await file.arrayBuffer()) : Buffer.from(file);
  const cleanPath = path.replace(/^\/+/, "");
  if (!/^[a-zA-Z0-9._/-]+$/.test(cleanPath) || cleanPath.includes("..")) {
    throw new Error("Unsafe storage path");
  }
  const res = await fetch(`${STORAGE_BASE}/${zone}/${cleanPath}`, {
    method: "PUT",
    headers: { AccessKey: apiKey, "Content-Type": contentType },
    body,
  });
  if (!res.ok) throw new Error(`Bunny storage upload failed: ${res.status}`);
  return `https://${cdnHost}/${cleanPath}`;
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
  });
  if (!res.ok) throw new Error(`Bunny storage delete failed: ${res.status}`);
  return true;
}
