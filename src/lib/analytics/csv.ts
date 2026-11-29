import type { AnalyticsPayload } from "./derive";

export function csvEscape(v: string | number): string {
  let s = String(v);
  // Spreadsheet formula injection: a cell starting with = + - @ is executed by
  // Excel/Sheets. Prefix with an apostrophe so it stays literal text.
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Three sections: totals (with previous period), daily series, top videos. */
export function analyticsToCsv(p: AnalyticsPayload): string {
  const rows: Array<Array<string | number>> = [];

  rows.push(["Getnayi analytics", `${p.range.from} to ${p.range.to}`]);
  rows.push([]);
  rows.push(["metric", "value", "previous period"]);
  for (const [k, v] of Object.entries(p.totals)) {
    if (typeof v !== "number" || k.startsWith("prev")) continue;
    const prevKey = `prev${k[0].toUpperCase()}${k.slice(1)}`;
    const prev = p.totals[prevKey];
    rows.push([k, v, typeof prev === "number" ? prev : ""]);
  }
  rows.push(["completionPct", p.completionPct, p.prevCompletionPct]);

  rows.push([]);
  rows.push([
    "day",
    "views",
    "watchSec",
    "engagements",
    "saves",
    "shares",
    "follows",
    "profileVisits",
    "productOpens",
    "storeClicks",
    "couponCopies",
  ]);
  for (const d of p.daily) {
    rows.push([
      d.day,
      d.views,
      d.watchSec,
      d.engagements,
      d.saves,
      d.shares,
      d.follows,
      d.profileVisits,
      d.productOpens,
      d.storeClicks,
      d.couponCopies,
    ]);
  }

  rows.push([]);
  rows.push([
    "video",
    "views",
    "likes",
    "saves",
    "shares",
    "comments",
    "watchSec",
    "completionPct",
    "productOpens",
    "storeClicks",
  ]);
  for (const t of p.top) {
    rows.push([
      t.title,
      t.views,
      t.likes,
      t.saves,
      t.shares,
      t.comments,
      t.watchSec,
      t.completionPct,
      t.productOpens,
      t.storeClicks,
    ]);
  }

  return rows.map((r) => r.map(csvEscape).join(",")).join("\n");
}
