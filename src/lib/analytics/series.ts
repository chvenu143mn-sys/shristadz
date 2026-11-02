import type { RpcDaily } from "./derive";

export type DayCell = Omit<RpcDaily, "day">;

export const EMPTY_DAY: DayCell = {
  views: 0,
  watchSec: 0,
  engagements: 0,
  saves: 0,
  shares: 0,
  productOpens: 0,
  storeClicks: 0,
  couponCopies: 0,
  follows: 0,
  profileVisits: 0,
};

export const IST_DAY_MS = 24 * 60 * 60 * 1000;
export const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export function istDayKey(ms: number): string {
  return new Date(ms + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/**
 * Reconstruct every IST day of the window as a dense series.
 *
 * The loop anchors at the range END rather than "now", which is what makes
 * `this-month` / `last-month` ranges line up with their daily rows: `range.to`
 * is the exclusive end boundary (midnight IST, expressed in UTC), so `to - 1`
 * falls inside the last day of the window and each step walks one IST day back.
 * Days the RPC never reported come back as `EMPTY_DAY`.
 */
export function fillIstDaySeries(
  daily: readonly RpcDaily[],
  days: number,
  rangeTo: string
): RpcDaily[] {
  const map = new Map(daily.map((d) => [d.day, d]));
  const to = Date.parse(rangeTo);
  if (!Number.isFinite(to)) return [];
  const out: RpcDaily[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const key = istDayKey(to - 1 - i * IST_DAY_MS);
    out.push({ ...EMPTY_DAY, day: key, ...(map.get(key) ?? {}) });
  }
  return out;
}
