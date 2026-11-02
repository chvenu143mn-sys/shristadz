// Sitemap `lastmod` must be a W3C datetime, and Google rejects anything else
// with "Invalid date". Two rules bite here:
//   1. The timestamp columns behind get_sitemap_data (Video/User/Category) are
//      `timestamp without time zone` with the database TimeZone set to UTC, so
//      the wall-clock value is already UTC but serializes with no zone
//      designator at all.
//   2. Google only accepts whole seconds with an explicit offset  -  sitemaps.org
//      FAQ documents `2004-09-22T14:12:14+00:00` and Google's own lastmod post
//      documents `2005-02-21T18:00:15+00:00`. `Date#toISOString()` emits
//      milliseconds, and that fractional-second form is what Search Console
//      reports as "Invalid date".
//
// Returns undefined for anything unparseable so callers can drop the tag
// entirely rather than emit a value Google will flag.

const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;
const HAS_ZONE_RE = /(Z|[+-]\d{2}:\d{2})$/i;

export function toW3cLastmod(value: string | undefined | null): string | undefined {
  if (!value) return undefined;
  const raw = value.trim();
  if (!raw) return undefined;
  if (DATE_ONLY_RE.test(raw)) return raw;
  const candidate = raw.includes("T") ? raw : raw.replace(" ", "T");
  const parsed = Date.parse(HAS_ZONE_RE.test(candidate) ? candidate : `${candidate}Z`);
  if (Number.isNaN(parsed)) return undefined;
  const d = new Date(parsed);
  const p = (n: number) => String(n).padStart(2, "0");
  return (
    `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}` +
    `T${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}+00:00`
  );
}
