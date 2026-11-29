export function clampInt(value: string | null | undefined, fallback: number, min = 1, max = 50): number {
  const n = Number.parseInt(value ?? "", 10);
  if (Number.isNaN(n)) return fallback;
  return Math.min(Math.max(n, min), max);
}

export function clampLimit(value: string | null | undefined, max = 50, fallback = Math.min(20, max)): number {
  return clampInt(value, fallback, 1, max);
}

export function clampOffset(value: string | null | undefined, fallback = 0, max = 1000): number {
  const n = Number.parseInt(value ?? "", 10);
  if (Number.isNaN(n)) return fallback;
  return Math.min(Math.max(n, 0), max);
}

/**
 * Bound an untrusted string that is stored or matched as-is. Control
 * characters come out (a DB row, a header value or a CSV cell is not a place
 * for them) and the clip happens here so an oversized body cannot be used to
 * probe a limit further down. Non-strings become `""` - callers test for the
 * empty result rather than the type.
 */
export function clampText(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);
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

/**
 * JSON body guard. `request.json()` returns `unknown` and can resolve to a
 * string, a number, an array or `null`; reading a field off any of those is a
 * TypeError at runtime (a plain `null` body turned POST /api/billing/cancel
 * into a 500). A body is a plain object or it is absent.
 */
export function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

export const GUID_PATTERN = /^[a-zA-Z0-9-]{8,64}$/;

export function isValidGuid(value: string): boolean {
  return GUID_PATTERN.test(value);
}

/**
 * RFC 4122 shape check for ids that Postgres types as `uuid`. Handing a
 * non-uuid to such a parameter fails inside PostgREST (22P02) and surfaces as
 * an opaque 500, so routes reject it as caller input instead.
 */
export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

/**
 * Charset + length bound for route params that reach a `text` primary key
 * (`Deal`, `Product`, `Category` ids are opaque strings, not uuids). This is a
 * "keep a multi-kilobyte param out of a DB comparison" guard, not an existence
 * check - the query still decides whether the row is real.
 */
export const ID_PATTERN = /^[A-Za-z0-9._:-]{1,128}$/;

export function isIdString(value: unknown, max = 128): value is string {
  return typeof value === "string" && value.length <= max && ID_PATTERN.test(value);
}

export const IMAGE_EXTENSIONS = new Set(["jpg", "jpeg", "png", "webp", "gif"]);

export function safeImageExt(filename: string): string | null {
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  return IMAGE_EXTENSIONS.has(ext) ? ext : null;
}

export function mimeForImageExt(ext: string): string | null {
  switch (ext) {
    case "jpg":
    case "jpeg":
      return "image/jpeg";
    case "png":
      return "image/png";
    case "webp":
      return "image/webp";
    case "gif":
      return "image/gif";
    default:
      return null;
  }
}

const JPEG_SIG = [0xff, 0xd8, 0xff];
const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const GIF_SIG = [0x47, 0x49, 0x46, 0x38];

function hasSignature(bytes: Uint8Array, sig: number[]): boolean {
  if (bytes.length < sig.length) return false;
  return sig.every((b, i) => bytes[i] === b);
}

/** Validate image magic bytes; returns matching ext or null. */
export function detectImageType(buffer: ArrayBuffer): string | null {
  const bytes = new Uint8Array(buffer);
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xd8) return "jpg";
  if (hasSignature(bytes, PNG_SIG)) return "png";
  if (hasSignature(bytes, GIF_SIG)) return "gif";
  if (bytes.length >= 12 && hasSignature(bytes, [0x52, 0x49, 0x46, 0x46]) && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) {
    return "webp";
  }
  return null;
}

const RESERVED_USERNAMES = new Set([
  "admin", "administrator", "support", "help", "moderator", "mod",
  "getnayi", "shristy", "official", "team", "staff", "system",
  "root", "superuser", "api", "feed", "upload", "search", "settings",
  "profile", "settings", "discover", "trending", "login", "register",
  "signup", "signin", "logout", "about", "terms", "privacy", "contact",
  "creator", "brand", "video", "videos", "user", "users", "report",
  "notifications", "saved", "messages", "shop", "store", "cart",
]);

export function isReservedUsername(username: string): boolean {
  return RESERVED_USERNAMES.has(username.toLowerCase());
}

/**
 * The one username bound. Every site that checks a handle  -  the availability
 * probe, the profile save, the onboarding field and the profile lookup  -  must
 * read these, or they drift apart: a handle that passes one check and is
 * rejected by the next is a user who typed a valid name and lost it.
 *
 * 3–30 is set by live data, not taste: 4 of 18 real users already hold 21–30
 * character handles, so a tighter save bound would strand them.
 */
export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 30;
export const USERNAME_PATTERN = new RegExp(
  `^[a-z0-9_]{${USERNAME_MIN_LENGTH},${USERNAME_MAX_LENGTH}}$`,
);

export function normalizeText(value: string): string {
  return value.normalize("NFC").replace(/\s+/g, " ").trim();
}

const SEARCH_TYPES = new Set(["all", "videos", "creators", "brands", "products", "categories", "hashtags"]);

export function normalizeSearchType(value: unknown): string {
  return typeof value === "string" && SEARCH_TYPES.has(value) ? value : "all";
}
