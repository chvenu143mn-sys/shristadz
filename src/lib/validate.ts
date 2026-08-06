export function clampInt(value: string | null | undefined, fallback: number, min = 1, max = 50): number {
  const n = Number.parseInt(value ?? "", 10);
  if (Number.isNaN(n)) return fallback;
  return Math.min(Math.max(n, min), max);
}

export function clampLimit(value: string | null | undefined, max = 50, fallback = Math.min(20, max)): number {
  return clampInt(value, fallback, 1, max);
}

/** Sanitize a free-text search `q` for safe interpolation into a PostgREST `.or()` filter string. */
export function sanitizeFilter(value: string): string {
  return value
    .replace(/[(),"\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 100);
}

export function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}