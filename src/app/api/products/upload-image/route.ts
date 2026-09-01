import { NextResponse } from "next/server";
import sharp from "sharp";
import { requireAuth } from "@/lib/session";
import { uploadStorageFile } from "@/lib/bunny";
import { detectImageType } from "@/lib/validate";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";

const MAX_BYTES = 5 * 1024 * 1024;
const SIZE = 512;
const EXTS = new Set(["jpg", "png", "webp"]);
const QUALITY_AVIF = 50;

export async function POST(request: Request) {
  const ip = ipKey(request);
  const rl = await rateLimit({ key: `product-image:${ip}`, limit: 10, windowMs: 60_000 });
  if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);

  try {
    const user = await requireAuth();
    const form = await request.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: "No image provided" }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json({ error: "Image must be smaller than 5 MB" }, { status: 400 });
    }
    let ext = detectImageType(await file.arrayBuffer());
    if (!ext || !EXTS.has(ext)) {
      const fallback = file.type === "image/jpeg" ? "jpg" : file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : null;
      if (fallback && EXTS.has(fallback)) ext = fallback;
      else {
        const nameExt = file.name.split(".").pop()?.toLowerCase() ?? "";
        if (nameExt === "jpg" || nameExt === "jpeg") ext = "jpg";
        else if (nameExt === "png") ext = "png";
        else if (nameExt === "webp") ext = "webp";
      }
    }
    if (!ext || !EXTS.has(ext)) {
      return NextResponse.json({ error: "Image must be JPG, PNG or WebP" }, { status: 400 });
    }

    let outputExt = "avif";
    let output: Buffer;
    try {
      const pipeline = sharp(await file.arrayBuffer(), { limitInputPixels: 60_000_000 })
        .rotate()
        .resize(SIZE, SIZE, { fit: "cover", position: "centre" })
        .sharpen({ sigma: 1 });
      try {
        output = await pipeline.clone().avif({ quality: QUALITY_AVIF }).toBuffer();
      } catch {
        try {
          outputExt = "webp";
          output = await pipeline.clone().webp({ quality: 80 }).toBuffer();
        } catch {
          outputExt = "jpg";
          output = await pipeline.clone().jpeg({ quality: 82 }).toBuffer();
        }
      }
    } catch {
      return NextResponse.json({ error: "Could not process image" }, { status: 400 });
    }

    const path = `products/${user.id}/${Date.now()}.${outputExt}`;
    const url = await uploadStorageFile(path, output, outputExt === "webp" ? "image/webp" : "image/jpeg");
    return NextResponse.json({ url });
  } catch (err) {
    if (err instanceof Error && err.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    console.error("[/api/products/upload-image] error:", err);
    return NextResponse.json({ error: "Failed to upload image" }, { status: 500 });
  }
}