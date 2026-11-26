import { NextResponse } from "next/server";

/**
 * Shared preamble for the panel's bulk mutation routes
 * (videos / deals / comments `PATCH .../bulk`).
 *
 * All three are the same skeleton  -  parse body → validate `ids` → validate the
 * enum → clean ids → update → notify → audit  -  and all three used to carry their
 * own copy of that skeleton. The copies had drifted: one had a type guard the
 * others lacked, and none of them stripped the PostgREST filter metacharacters
 * the admin `.or()` escapers strip elsewhere in this app.
 */
const FILTER_METACHARACTERS = /[,"()\\]/g;

/**
 * Ceiling on one bulk request. The panel's checkboxes are page-scoped (≤50), so
 * this is only reachable from a script, but the ids travel in a PostgREST
 * `in.(...)` URL: without a bound an oversized selection fails as an opaque
 * gateway 414 instead of telling the caller what is wrong.
 */
export const MAX_BULK_IDS = 200;

/** Trimmed, metacharacter-free, non-empty ids. Order-preserving. */
export function cleanBulkIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((value): value is string => typeof value === "string")
    .map((value) => value.replace(FILTER_METACHARACTERS, "").trim())
    .filter(Boolean);
}

export type BulkParse =
  | { ok: true; ids: string[]; value: string }
  | { ok: false; error: NextResponse };

/**
 * Validate a bulk request body. `value` comes back upper-cased, which is the
 * casing every enum set in `@/lib/validate` uses.
 *
 * Validation order is load-bearing and shared with the per-row routes: reject a
 * missing `ids` array before looking at the enum, so a malformed body never
 * reports "valid status" first.
 */
export function parseBulkRequest(
  body: Record<string, unknown>,
  field: string,
  allowed: ReadonlySet<string>,
  errorMessage: string
): BulkParse {
  const rawIds = body.ids;
  if (!Array.isArray(rawIds) || rawIds.length === 0) {
    return { ok: false, error: NextResponse.json({ error: "ids array is required" }, { status: 400 }) };
  }
  if (rawIds.length > MAX_BULK_IDS) {
    return {
      ok: false,
      error: NextResponse.json(
        { error: `Select at most ${MAX_BULK_IDS} items at a time` },
        { status: 400 }
      ),
    };
  }

  const raw = body[field];
  if (typeof raw !== "string" || !allowed.has(raw.toUpperCase())) {
    return { ok: false, error: NextResponse.json({ error: errorMessage }, { status: 400 }) };
  }

  const ids = cleanBulkIds(rawIds);
  if (ids.length === 0) {
    return { ok: false, error: NextResponse.json({ error: "No valid ids provided" }, { status: 400 }) };
  }

  return { ok: true, ids, value: raw.toUpperCase() };
}