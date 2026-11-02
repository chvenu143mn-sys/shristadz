import { describe, it, expect } from "vitest";
import type { RpcDaily } from "./derive";
import { EMPTY_DAY, fillIstDaySeries, istDayKey } from "./series";

function row(over: Partial<RpcDaily> & { day: string }): RpcDaily {
  return { ...EMPTY_DAY, ...over };
}

describe("istDayKey", () => {
  it("shifts the instant into IST before taking the calendar date", () => {
    expect(istDayKey(Date.parse("2026-01-01T18:30:00Z"))).toBe("2026-01-02");
    expect(istDayKey(Date.parse("2026-01-01T18:29:59.999Z"))).toBe("2026-01-01");
  });
});

describe("fillIstDaySeries", () => {
  it("returns an empty series when the range end is unparsable", () => {
    expect(fillIstDaySeries([], 7, "not-a-date")).toEqual([]);
  });

  it("returns an empty series for a zero-day window", () => {
    expect(fillIstDaySeries([], 0, "2026-09-30T18:30:00Z")).toEqual([]);
  });

  it("reconstructs every day of the window anchored at the range end", () => {
    const series = fillIstDaySeries([], 3, "2026-09-30T18:30:00Z");
    expect(series.map((d) => d.day)).toEqual(["2026-09-28", "2026-09-29", "2026-09-30"]);
    expect(series[1]).toEqual({ ...EMPTY_DAY, day: "2026-09-29" });
  });

  it("merges reported rows over the zero-filled day and drops rows outside the window", () => {
    const series = fillIstDaySeries(
      [
        row({ day: "2026-09-29", views: 5, watchSec: 120 }),
        row({ day: "2026-01-01", views: 99 }),
      ],
      3,
      "2026-09-30T18:30:00Z"
    );
    expect(series.map((d) => d.day)).toEqual(["2026-09-28", "2026-09-29", "2026-09-30"]);
    expect(series[0].views).toBe(0);
    expect(series[1].views).toBe(5);
    expect(series[1].watchSec).toBe(120);
    expect(series[2].views).toBe(0);
  });

  it("zero-fills every metric the payload declares", () => {
    const filled = fillIstDaySeries([], 1, "2026-09-30T18:30:00Z")[0];
    expect(Object.keys(filled).sort()).toEqual(
      [...Object.keys(EMPTY_DAY), "day"].sort()
    );
  });
});
