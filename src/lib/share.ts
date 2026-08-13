export function getSiteUrl(): string {
  if (typeof window !== "undefined" && window.location.origin) {
    return window.location.origin;
  }
  return "https://www.getnayi.com";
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