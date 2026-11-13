/**
 * Mirrors `src/lib/validate.ts` so both apps parse a query param identically:
 * a non-numeric value yields the fallback instead of `NaN`, which serialises
 * into the PostgREST query string as `limit=NaN` and 400s the request.
 */
export function clampInt(
  value: string | null | undefined,
  fallback: number,
  min = 1,
  max = Number.MAX_SAFE_INTEGER
): number {
  const n = Number.parseInt(value ?? "", 10);
  if (Number.isNaN(n)) return fallback;
  return Math.min(Math.max(n, min), max);
}

export function clampLimit(value: string | null | undefined, max = 100, fallback = Math.min(20, max)): number {
  return clampInt(value, fallback, 1, max);
}

export const USER_ROLES = new Set(["USER", "CREATOR", "BRAND", "ADMIN", "SUSPENDED"]);
export const VIDEO_STATUSES = new Set(["DRAFT", "PENDING", "PUBLISHED", "REJECTED", "REMOVED", "FLAGGED"]);
export const REPORT_STATUSES = new Set(["OPEN", "IN_REVIEW", "RESOLVED", "DISMISSED", "ESCALATED"]);

/**
 * Video status transitions, mirroring the strict deal table. Before this
 * table the admin API allowed any --> any, so a video could be re-published
 * from REMOVED or jump DRAFT -> PUBLISHED without review. DELETED is
 * intentionally absent: it is written only by the purge/account-cleanup
 * path and must never be reachable from the review UI.
 */
export const VIDEO_TRANSITIONS: Record<string, readonly string[]> = {
  DRAFT: ["PENDING", "REJECTED", "REMOVED"],
  PENDING: ["PUBLISHED", "REJECTED", "REMOVED"],
  PUBLISHED: ["FLAGGED", "REMOVED", "REJECTED"],
  FLAGGED: ["PUBLISHED", "REJECTED", "REMOVED"],
  REJECTED: ["PENDING", "REMOVED"],
  REMOVED: ["PENDING"],
};

export function videoTransitionOk(from: string, to: string): boolean {
  return (VIDEO_TRANSITIONS[from] ?? []).includes(to);
}

export const DEAL_STATUSES = new Set(["DRAFT", "PENDING_REVIEW", "ACTIVE", "EXPIRED", "ARCHIVED"]);

export const DEAL_TRANSITIONS: Record<string, readonly string[]> = {
  DRAFT: ["PENDING_REVIEW", "ARCHIVED"],
  PENDING_REVIEW: ["ACTIVE", "DRAFT", "ARCHIVED"],
  ACTIVE: ["EXPIRED", "ARCHIVED"],
  EXPIRED: ["ACTIVE", "ARCHIVED"],
  ARCHIVED: [],
};

export function dealTransitionOk(from: string, to: string): boolean {
  return (DEAL_TRANSITIONS[from] ?? []).includes(to);
}

export function normalizeText(value: string): string {
  return value.normalize("NFC").replace(/\s+/g, " ").trim();
}

/**
 * Escape free-text search input for safe interpolation into a PostgREST
 * `.or()` ilike filter string. `%`/`_` are backslash-escaped (ilike
 * wildcards) and the grammar-breaking `,` `"` `(` `)` are stripped so a
 * search term can never break out of the filter into arbitrary column
 * filters.
 */
export function escapeIlike(value: string): string {
  return value.replace(/[%_\\]/g, "\\$&").replace(/[,"()]/g, "");
}

const MARKETPLACE_DOMAINS = new Set([
  "amazon.com",
  "amazon.in",
  "amazon.co.uk",
  "amazon.ca",
  "amazon.de",
  "amazon.fr",
  "amazon.it",
  "amazon.es",
  "amazon.nl",
  "amazon.com.au",
  "amazon.com.br",
  "amazon.com.mx",
  "amazon.com.tr",
  "amazon.sg",
  "amazon.ae",
  "amazon.pl",
  "amazon.se",
  "amazon.co.jp",
  "amzn.in",
  "amzn.to",
  "amzn.com",
  "amzn.eu",
  "amzn.co.uk",
  "amzn.de",
  "amzn.fr",
  "amzn.it",
  "amzn.es",
  "amzn.ca",
  "amzn.com.au",
  "amzn.co.jp",
  "a.co",
  "flipkart.com",
  "myntra.com",
  "ajio.com",
  "meesho.com",
  "nykaa.com",
  "nykaafashion.com",
  "tatascliq.in",
  "snapdeal.com",
  "shopclues.com",
  "1mg.com",
  "bigbasket.com",
  "ebay.com",
  "ebay.in",
  "etsy.com",
  "walmart.com",
  "target.com",
  "bestbuy.com",
  "aliexpress.com",
  "alibaba.com",
  "shopify.com",
  "myshopify.com",
]);

export function isAllowedProductUrl(value: string): boolean {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return false;
    const host = url.hostname.toLowerCase();
    for (const domain of MARKETPLACE_DOMAINS) {
      if (host === domain || host.endsWith("." + domain)) return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function isInSet(value: unknown, set: ReadonlySet<string>): value is string {
  return typeof value === "string" && set.has(value.toUpperCase());
}