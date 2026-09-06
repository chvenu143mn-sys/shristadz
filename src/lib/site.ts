// Single source of truth for the canonical site origin.
// Normalizes NEXT_PUBLIC_SITE_URL (trailing slashes, stray paths) so URL-join
// call sites can never emit `//` bugs or point at preview deployments that
// leaked into the env. Falls back to the canonical production host.
export const CANONICAL_SITE_URL = "https://www.getnayi.com";

export function siteUrl(): string {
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
