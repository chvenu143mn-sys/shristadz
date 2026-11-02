// Bunny Optimizer helpers (client-safe). OPT-IN: rewriting only happens
// when a pull zone is configured via NEXT_PUBLIC_BUNNY_{STORAGE,STREAM}_IMAGE_CDN.
// Until those are set, all URLs pass through unchanged.
//
// Setup: create two pull zones in the Bunny dashboard (pull.bunny.net), enable
// the Image Optimizer on each, and set their hostnames here:
//   1. origin = Bunny Storage zone hostname (BUNNY_STORAGE_CDN_HOSTNAME) -> NEXT_PUBLIC_BUNNY_STORAGE_IMAGE_CDN
//   2. origin = Bunny Stream delivery hostname (BUNNY_STREAM_CDN_HOSTNAME) -> NEXT_PUBLIC_BUNNY_STREAM_IMAGE_CDN
// Transforms use Bunny's Dynamic Images API (query params, e.g. ?width=100&aspect_ratio=1:1).

const STORAGE_ORIGIN = (process.env.NEXT_PUBLIC_BUNNY_STORAGE_CDN_HOSTNAME ?? "").toLowerCase();
const STREAM_ORIGIN = (process.env.NEXT_PUBLIC_BUNNY_STREAM_CDN_HOSTNAME ?? "").toLowerCase();
const STORAGE_IMAGE_CDN = process.env.NEXT_PUBLIC_BUNNY_STORAGE_IMAGE_CDN ?? "";
const STREAM_IMAGE_CDN = process.env.NEXT_PUBLIC_BUNNY_STREAM_IMAGE_CDN ?? "";

export type ImageFit = "cover" | "contain" | "crop" | "stretch" | "pad";

export type ImageOpts = {
  width?: number;
  height?: number;
  fit?: ImageFit;
  quality?: number;
  format?: string;
};

export function isImageCdnConfigured(): boolean {
  return Boolean(STORAGE_IMAGE_CDN || STREAM_IMAGE_CDN);
}

function cdnFor(src: string): string | null {
  try {
    const { hostname } = new URL(src);
    if (STORAGE_IMAGE_CDN && hostname === STORAGE_ORIGIN) return STORAGE_IMAGE_CDN;
    if (STREAM_IMAGE_CDN && hostname === STREAM_ORIGIN) return STREAM_IMAGE_CDN;
    return null;
  } catch {
    return null;
  }
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

function buildQuery(opts: ImageOpts): string {
  const parts: string[] = [];
  if (opts.width) parts.push(`width=${opts.width}`);
  if (opts.height) parts.push(`height=${opts.height}`);
  if (opts.fit === "cover" && opts.width && opts.height) {
    const g = gcd(opts.width, opts.height);
    parts.push(`aspect_ratio=${opts.width / g}:${opts.height / g}`);
  }
  if (opts.quality) parts.push(`quality=${opts.quality}`);
  parts.push(`format=${opts.format ?? "webp"}`);
  return parts.join("&");
}

export function optimizedImageUrl(src: string, opts: ImageOpts = {}): string {
  if (!src) return src;
  const cdn = cdnFor(src);
  if (!cdn) return src;
  const u = new URL(src);
  const path = u.pathname.replace(/^\/+/, "");
  const transform = buildQuery(opts);
  const scheme = /^https?:\/\//i.test(cdn) ? "" : "https://";
  const base = `${scheme}${cdn.replace(/\/+$/, "")}/${path}`;
  if (!transform) return base + u.search;
  return `${base}${u.search ? u.search + "&" : "?"}${transform}`;
}

export function responsiveSrcSet(
  src: string,
  opts: { widths: number[]; height?: number; fit?: ImageFit; quality?: number }
): string {
  if (!src || !cdnFor(src)) return "";
  return opts.widths
    .map((w) => `${optimizedImageUrl(src, { width: w, height: opts.height, fit: opts.fit, quality: opts.quality })} ${w}w`)
    .join(", ");
}

/** Center-crop a local image to a square and downscale it (client-safe, canvas-based). */
export function resizeAvatarFile(file: File, size = 512, quality = 0.85): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const side = Math.min(img.naturalWidth, img.naturalHeight);
        const sx = (img.naturalWidth - side) / 2;
        const sy = (img.naturalHeight - side) / 2;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Canvas unsupported");
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(url);
            if (blob) resolve(blob);
            else reject(new Error("Encoding failed"));
          },
          "image/webp",
          quality
        );
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read image"));
    };
    img.src = url;
  });
}
