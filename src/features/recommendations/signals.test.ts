import { describe, expect, it } from "vitest";
import { normalizeSignals, type EngagementSignals } from "./signals";

const base = (over: Partial<EngagementSignals> = {}): EngagementSignals => ({
  watchSeconds: 0,
  durationSeconds: 100,
  completionRate: 0,
  likes: 0,
  shares: 0,
  saves: 0,
  productClicks: 0,
  repeatWatches: 0,
  categoryMatch: 0,
  skippedEarly: false,
  notInterested: false,
  ...over,
});

describe("normalizeSignals", () => {
  it("caps watch time at 1 when watchSeconds exceeds duration", () => {
    expect(normalizeSignals(base({ watchSeconds: 120, durationSeconds: 100 })).watchTime).toBe(1);
  });

  it("computes watch time as the watch/duration ratio", () => {
    expect(normalizeSignals(base({ watchSeconds: 50, durationSeconds: 100 })).watchTime).toBe(0.5);
  });

  it("returns 0 watch time when duration is 0", () => {
    expect(normalizeSignals(base({ watchSeconds: 30, durationSeconds: 0 })).watchTime).toBe(0);
  });

  it("clamps completion rate into 0..1", () => {
    expect(normalizeSignals(base({ completionRate: 0.75 })).completion).toBe(0.75);
    expect(normalizeSignals(base({ completionRate: 1.5 })).completion).toBe(1);
    expect(normalizeSignals(base({ completionRate: -0.5 })).completion).toBe(0);
  });

  it("soft-caps counts via x/(x+10)", () => {
    const normalized = normalizeSignals(
      base({ likes: 10, shares: 0, saves: 100, productClicks: 5, repeatWatches: 1 })
    );
    expect(normalized.likes).toBeCloseTo(10 / 20, 6);
    expect(normalized.shares).toBe(0);
    expect(normalized.saves).toBeCloseTo(100 / 110, 6);
    expect(normalized.productClicks).toBeCloseTo(5 / 15, 6);
    expect(normalized.repeatWatches).toBeCloseTo(1 / 11, 6);
  });

  it("clamps negative counts to 0", () => {
    expect(normalizeSignals(base({ saves: -5 })).saves).toBe(0);
  });

  it("clamps category match into 0..1", () => {
    expect(normalizeSignals(base({ categoryMatch: 0.4 })).categoryInterest).toBe(0.4);
    expect(normalizeSignals(base({ categoryMatch: 2 })).categoryInterest).toBe(1);
    expect(normalizeSignals(base({ categoryMatch: -1 })).categoryInterest).toBe(0);
  });

  it("passes penalty flags through", () => {
    const normalized = normalizeSignals(base({ skippedEarly: true, notInterested: true }));
    expect(normalized.skippedEarly).toBe(true);
    expect(normalized.notInterested).toBe(true);
  });
});
