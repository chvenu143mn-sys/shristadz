const MUTATING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * Admin API origin check. A missing Origin on a state-changing request must be
 * backed by a same-origin fetch metadata header — accepting it silently was
 * the gap this closes. Safe methods and opted-in CORS origins still pass.
 */
export function sameOriginAllowed({
  origin,
  host,
  method,
  secFetchSite,
  allowlist = [],
}: {
  origin: string | null;
  host: string | null;
  method: string;
  secFetchSite: string | null;
  allowlist?: string[];
}): boolean {
  if (origin && host) {
    return origin === `https://${host}` || origin === `http://${host}` || allowlist.includes(origin);
  }
  if (!origin && MUTATING.has(method.toUpperCase())) {
    return secFetchSite === "same-origin";
  }
  return true;
}
