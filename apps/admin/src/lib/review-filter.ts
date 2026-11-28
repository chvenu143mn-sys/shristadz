/**
 * Narrowing for the review queue.
 *
 * The queue is ordered by risk, but ordering alone does not scale: an operator
 * with thousands of uploads still has to walk every row to find the ones that
 * matter. These filters narrow the set server-side so keyset paging stays
 * exact -- filtering in the browser would page over rows it then discards,
 * reintroducing the very skips the cursor exists to prevent.
 *
 * The filter never touches the cursor tuple. A cursor is a position in
 * `(riskScore desc, createdAt asc, id asc)`; every predicate here is applied in
 * addition to it, so a page boundary stays valid for the whole session even if
 * a row is judged mid-walk.
 *
 * Parsing is strict on purpose: these values are interpolated into PostgREST
 * predicates, so anything that is not an exact integer or a known token is
 * rejected rather than coerced (`Number("")` is 0, `Number("1e3")` is 1000).
 */

export const VIDEO_STATUS_FILTERS = [
  "all",
  "pending",
  "flagged",
  "auto-published",
  "reupload",
] as const;

export type VideoStatusFilter = (typeof VIDEO_STATUS_FILTERS)[number];

/** Risk thresholds offered in the console. Parsing accepts any 0..100. */
export const RISK_BANDS = [0, 30, 60, 80] as const;

export type VideoFilter = {
  status: VideoStatusFilter;
  /** Inclusive lower bound on `riskScore`; 0 means "no bound". */
  minRisk: number;
  /** Only rows the scorer hard-blocked as exact duplicates. */
  duplicatesOnly: boolean;
  /** Only the sampled share of auto-published rows. */
  sampledOnly: boolean;
};

export const DEFAULT_VIDEO_FILTER: VideoFilter = {
  status: "all",
  minRisk: 0,
  duplicatesOnly: false,
  sampledOnly: false,
};

export type VideoFilterParse =
  | { ok: true; value: VideoFilter }
  | { ok: false; error: string };

/**
 * The statuses the review queue is made of, narrowed by the status filter.
 *
 * `null` means "this filter replaces the status predicate". Two tokens do that:
 * `auto-published`, because auto-published rows are `PUBLISHED` and this list
 * deliberately excludes `PUBLISHED` (so adding a condition would return an
 * empty list forever); and `reupload`, because a re-upload match is reviewable
 * in whatever status it currently holds. Returning `null` rather than `[]`
 * makes the caller's branch explicit instead of relying on PostgREST's
 * treatment of an empty `in()`.
 */
export function videoStatusList(filter: VideoFilter): string[] | null {
  if (filter.status === "auto-published") return null;
  if (filter.status === "reupload") return null;
  if (filter.status === "pending") return ["PENDING"];
  if (filter.status === "flagged") return ["FLAGGED"];
  return ["PENDING", "FLAGGED"];
}

export function isVideoFilterActive(filter: VideoFilter): boolean {
  return (
    filter.status !== "all" ||
    filter.minRisk > 0 ||
    filter.duplicatesOnly ||
    filter.sampledOnly
  );
}

/**
 * Read a filter off a query string. Missing values are the defaults; present
 * values must be exact, because a lenient parse silently widens the set an
 * operator believes they narrowed.
 */
export function parseVideoFilter(params: URLSearchParams): VideoFilterParse {
  const rawStatus = (params.get("status") ?? "all").toLowerCase();
  if (!(VIDEO_STATUS_FILTERS as readonly string[]).includes(rawStatus)) {
    return { ok: false, error: "Invalid status filter" };
  }

  let minRisk = 0;
  const rawRisk = params.get("minRisk");
  if (rawRisk !== null) {
    if (!/^\d{1,3}$/.test(rawRisk)) return { ok: false, error: "Invalid minRisk filter" };
    minRisk = Number(rawRisk);
    if (minRisk > 100) return { ok: false, error: "Invalid minRisk filter" };
  }

  const rawDuplicates = params.get("duplicates");
  if (rawDuplicates !== null && rawDuplicates !== "0" && rawDuplicates !== "1") {
    return { ok: false, error: "Invalid duplicates filter" };
  }

  // One-way rule: `sampled=0` is the default and is accepted with any status,
  // but `sampled=1` is only meaningful while the auto-published filter is on.
  // A sampled-only pending queue is a mistake, not an empty result.
  const rawSampled = params.get("sampled");
  if (rawSampled !== null && rawSampled !== "0" && rawSampled !== "1") {
    return { ok: false, error: "Invalid sampled filter" };
  }
  const sampledOnly = rawSampled === "1";
  if (sampledOnly && rawStatus !== "auto-published") {
    return { ok: false, error: "Invalid sampled filter" };
  }

  return {
    ok: true,
    value: {
      status: rawStatus as VideoStatusFilter,
      minRisk,
      duplicatesOnly: rawDuplicates === "1",
      sampledOnly,
    },
  };
}

/** Query params for the request. Defaults are omitted so the URL stays short. */
export function videoFilterParams(filter: VideoFilter): Record<string, string> {
  const params: Record<string, string> = {};
  if (filter.status !== "all") params.status = filter.status;
  if (filter.minRisk > 0) params.minRisk = String(filter.minRisk);
  if (filter.duplicatesOnly) params.duplicates = "1";
  if (filter.sampledOnly) params.sampled = "1";
  return params;
}
