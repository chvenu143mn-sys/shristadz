export const RANGE_IDS = ["today", "d7", "d28", "d30", "d90", "this-month", "last-month"] as const;
export type RangeId = (typeof RANGE_IDS)[number];

export type RangeSpec = { id: string; days: number; from: number; to: number };

const DAY_MS = 86_400_000;
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/**
 * Server owns range math: clients send an id, never timestamps. Month ranges
 * are IST calendar months (last-month can never bleed into this one);
 * day-count ranges are rolling windows matching the previous-period logic.
 */
export function resolveRange(id: string, now: number = Date.now()): RangeSpec | null {
  const ist = new Date(now + IST_OFFSET_MS);
  const y = ist.getUTCFullYear();
  const m = ist.getUTCMonth();
  const dayOfMonth = ist.getUTCDate();
  const firstThisMonth = Date.UTC(y, m, 1) - IST_OFFSET_MS;
  const firstPrevMonth = Date.UTC(m === 0 ? y - 1 : y, m === 0 ? 11 : m - 1, 1) - IST_OFFSET_MS;

  switch (id) {
    case "today":
      return { id, days: 1, from: Date.UTC(y, m, dayOfMonth) - IST_OFFSET_MS, to: now };
    case "this-month":
      return { id, days: dayOfMonth, from: firstThisMonth, to: now };
    case "last-month":
      return {
        id,
        days: Math.round((firstThisMonth - firstPrevMonth) / DAY_MS),
        from: firstPrevMonth,
        to: firstThisMonth,
      };
    default: {
      const m2 = /^d([0-9]{1,2})$/.exec(id);
      const n = m2 ? Number.parseInt(m2[1], 10) : NaN;
      if (!Number.isFinite(n) || n < 1 || n > 90) return null;
      return { id, days: n, from: now - n * DAY_MS, to: now };
    }
  }
}

export function rangeLabel(id: string): string {
  switch (id) {
    case "today":
      return "Today";
    case "d7":
      return "Last 7 days";
    case "d28":
      return "Last 28 days";
    case "d30":
      return "Last 30 days";
    case "d90":
      return "Last 90 days";
    case "this-month":
      return "This month";
    case "last-month":
      return "Last month";
    default:
      return id;
  }
}
