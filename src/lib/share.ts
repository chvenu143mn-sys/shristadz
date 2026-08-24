export function getSiteUrl(): string {
  if (typeof window !== "undefined" && window.location.origin) {
    return window.location.origin;
  }
  return (process.env.NEXT_PUBLIC_SITE_URL || "https://getnayi.com").replace(/\/+$/, "");
}

export function shareLink(path: string): string {
  const normalized = path.startsWith("/") ? path : `/${path}`;
  return `${getSiteUrl()}${normalized}`;
}

export function userShareUrl(username: string): string {
  return shareLink(`/u/${encodeURIComponent(username)}`);
}

export function videoShareUrl(id: string): string {
  return shareLink(`/video/${encodeURIComponent(id)}`);
}

export function brandShareUrl(id: string): string {
  return shareLink(`/brand/${encodeURIComponent(id)}`);
}

export function feedVideoShareUrl(id: string): string {
  return shareLink(`/feed?v=${encodeURIComponent(id)}`);
}

export function referralShareUrl(code: string): string {
  return shareLink(`/?ref=${encodeURIComponent(code)}`);
}

export function withAttribution(url: string, source: string, creatorHandle?: string | null): string {
  try {
    const u = new URL(url);
    u.searchParams.set("src", source);
    if (creatorHandle) u.searchParams.set("via", creatorHandle.replace(/^@/, ""));
    return u.toString();
  } catch {
    return url;
  }
}