const STORAGE_BASE = "https://storage.bunnycdn.com";

export function storageConfigured(): boolean {
  return !!(
    process.env.BUNNY_STORAGE_ZONE &&
    process.env.BUNNY_STORAGE_API_KEY &&
    process.env.BUNNY_STORAGE_CDN_HOSTNAME
  );
}

export function detectImageType(bytes: ArrayBuffer): "jpg" | "png" | "webp" | "gif" | null {
  const b = new Uint8Array(bytes.slice(0, 12));
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "png";
  if (
    b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
    b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50
  ) {
    return "webp";
  }
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x38) return "gif";
  return null;
}

const MIME: Record<"jpg" | "png" | "webp" | "gif", string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
};

export async function uploadCategoryImage(id: string, bytes: ArrayBuffer): Promise<string> {
  const ext = detectImageType(bytes);
  if (!ext) throw new Error("Unsupported image type");
  const zone = process.env.BUNNY_STORAGE_ZONE!;
  const apiKey = process.env.BUNNY_STORAGE_API_KEY!;
  const cdnHost = process.env.BUNNY_STORAGE_CDN_HOSTNAME!;
  const path = `categories/${id}/${Date.now()}.${ext}`;
  const res = await fetch(`${STORAGE_BASE}/${zone}/${path}`, {
    method: "PUT",
    headers: { AccessKey: apiKey, "Content-Type": MIME[ext] },
    body: Buffer.from(bytes),
  });
  if (!res.ok) throw new Error(`Bunny storage upload failed: ${res.status}`);
  return `https://${cdnHost}/${path}`;
}
