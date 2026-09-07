// Single source of truth for the canonical site origin.
// Normalizes NEXT_PUBLIC_SITE_URL (trailing slashes, stray paths) so URL-join
// call sites can never emit `//` bugs or point at preview deployments that
// leaked into the env. Falls back to the canonical production host.
export const CANONICAL_SITE_URL = "https://www.getnayi.com";

export function siteUrl(): string {
  // Production deployments always emit the canonical origin. A mis-pointed
  // NEXT_PUBLIC_SITE_URL (e.g. a preview hostname) can never leak into
  // canonical/OG/sitemap/CSP output in prod. Previews still get their own URL.
  if (process.env.VERCEL_ENV === "production") return CANONICAL_SITE_URL;
  const raw = (process.env.NEXT_PUBLIC_SITE_URL ?? "").trim().replace(/\/+$/, "");
  if (!raw) return CANONICAL_SITE_URL;
  try {
    const u = new URL(raw);
    if (u.hostname !== "localhost" && u.protocol !== "https:") return CANONICAL_SITE_URL;
    return u.origin;
  } catch {
    return CANONICAL_SITE_URL;
  }
}
