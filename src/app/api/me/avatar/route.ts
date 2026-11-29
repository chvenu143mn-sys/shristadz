import { NextResponse } from "next/server";
import { jsonError } from "@/lib/http";
import sharp from "sharp";
import { requireAuth } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { deleteStorageFile, uploadStorageFile } from "@/lib/bunny";
import { detectImageType } from "@/lib/validate";
import { ipKey, rateLimit, rateLimitedResponse } from "@/lib/rate-limit";

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const AVATAR_SIZE = 512;
const AVATAR_QUALITY = 50;
const MAX_INPUT_PIXELS = 60_000_000;
const AVATAR_EXTS = new Set(["jpg", "png", "webp"]);

function avatarMime(ext: string): string {
  return ext === "webp" ? "image/webp" : "image/avif";
}

export async function POST(request: Request) {
  try {
    const ip = ipKey(request);
    const rl = await rateLimit({ key: `me-avatar:${ip}`, limit: 5, windowMs: 60_000 });
    if (!rl.ok) return rateLimitedResponse(rl.retryAfterMs ?? 60_000);

    const user = await requireAuth();
    const supabase = await createClient();

    const form = await request.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File) || file.size === 0) {
      return jsonError("No image provided", 400);
    }
    if (file.size > MAX_AVATAR_BYTES) {
      return jsonError("Image must be smaller than 5 MB", 400);
    }
    const ext = detectImageType(await file.arrayBuffer());
    if (!ext || !AVATAR_EXTS.has(ext)) {
      return jsonError("Image must be JPG, PNG or WebP", 400);
    }

    let outputExt = "avif";
    let output: Buffer;
    try {
      const pipeline = sharp(await file.arrayBuffer(), { limitInputPixels: MAX_INPUT_PIXELS })
        .rotate()
        .resize(AVATAR_SIZE, AVATAR_SIZE, { fit: "cover", position: "centre" })
        .sharpen({ sigma: 1 });
      try {
        output = await pipeline.clone().avif({ quality: AVATAR_QUALITY }).toBuffer();
      } catch {
        outputExt = "webp";
        output = await pipeline.clone().webp({ quality: 80 }).toBuffer();
      }
    } catch {
      return jsonError("Could not process image", 400);
    }

    const { data: prev } = await supabase
      .from("User")
      .select("image")
      .eq("id", user.id)
      .maybeSingle();
    const prevUrl = prev?.image ?? null;

    const path = `avatars/${user.id}/${Date.now()}.${outputExt}`;
    const url = await uploadStorageFile(path, output, avatarMime(outputExt));

    const { data, error } = await supabase
      .from("User")
      .update({ image: url })
      .eq("id", user.id)
      .select("id, username, name, image, isVerified")
      .maybeSingle();
    if (error || !data) {
      await deleteStorageFile(path).catch(() => undefined);
      throw error ?? new Error("User not found");
    }

    if (prevUrl) {
      const cdnHost = (process.env.BUNNY_STORAGE_CDN_HOSTNAME ?? "").toLowerCase();
      const ownPrefix = `/avatars/${user.id}/`;
      try {
        const prev = new URL(prevUrl);
        if (cdnHost && prev.hostname === cdnHost && prev.pathname.startsWith(ownPrefix) && prev.pathname !== `/${path}`) {
          await deleteStorageFile(prev.pathname);
        }
      } catch {
        await Promise.resolve();
      }
    }

    return NextResponse.json({ user: data });
  } catch (err) {
    if (err instanceof Error && err.message === "Unauthorized") {
      return jsonError("Unauthorized", 401);
    }
    console.error("[/api/me/avatar] error:", err);
    return jsonError("Failed to update photo", 500);
  }
}