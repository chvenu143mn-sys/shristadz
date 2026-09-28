import { describe, it, expect } from "vitest";
import { resolveRange, rangeLabel, RANGE_IDS } from "./range";

// Fixed instant: 2026-09-28 12:00 UTC = 17:30 IST (same IST day).
const NOW = Date.parse("2026-09-28T12:00:00Z");
const DAY = 86_400_000;

describe("resolveRange", () => {
  it("maps id ranges to rolling windows of the right length", () => {
    const r7 = resolveRange("d7", NOW);
    expect(r7).not.toBeNull();
    expect(r7!.days).toBe(7);
    expect(r7!.to).toBe(NOW);
    expect(r7!.from).toBe(NOW - 7 * DAY);
    expect(resolveRange("d90", NOW)!.days).toBe(90);
  });

  it("today starts at IST midnight of the current IST day", () => {
    const r = resolveRange("today", NOW)!;
    // 2026-09-28 00:00 IST = 2026-09-27 18:30 UTC
    expect(new Date(r.from).toISOString()).toBe("2026-09-27T18:30:00.000Z");
    expect(r.to).toBe(NOW);
    expect(r.days).toBe(1);
  });

  it("this-month spans IST month start → now", () => {
    const r = resolveRange("this-month", NOW)!;
    expect(new Date(r.from).toISOString()).toBe("2026-08-31T18:30:00.000Z"); // 2026-09-01 00:00 IST
    expect(r.days).toBe(28); // 1st..28th inclusive-ish
  });

  it("last-month is exactly the previous calendar month, never bleeding forward", () => {
    const r = resolveRange("last-month", NOW)!;
    expect(r.to).toBe(Date.parse("2026-08-31T18:30:00.000Z")); // 2026-09-01 00:00 IST
    expect(r.from).toBe(Date.parse("2026-07-31T18:30:00.000Z")); // 2026-08-01 00:00 IST
    expect(r.days).toBe(31);
  });

  it("crosses a year edge for last-month in January", () => {
    const jan = Date.parse("2026-01-15T12:00:00Z");
    const r = resolveRange("last-month", jan)!;
    expect(r.from).toBe(Date.parse("2025-11-30T18:30:00.000Z")); // 2025-12-01 00:00 IST
    expect(r.to).toBe(Date.parse("2025-12-31T18:30:00.000Z")); // 2026-01-01 00:00 IST
    expect(r.days).toBe(31);
  });

  it("rejects unknown or out-of-range ids", () => {
    expect(resolveRange("nope", NOW)).toBeNull();
    expect(resolveRange("d0", NOW)).toBeNull();
    expect(resolveRange("d91", NOW)).toBeNull();
    expect(resolveRange("d7x", NOW)).toBeNull();
  });

  it("only offers ids it can resolve", () => {
    for (const id of RANGE_IDS) {
      expect(resolveRange(id, NOW), id).not.toBeNull();
    }
  });
});

describe("rangeLabel", () => {
  it("labels every id", () => {
    expect(rangeLabel("today")).toBe("Today");
    expect(rangeLabel("d7")).toBe("Last 7 days");
    expect(rangeLabel("last-month")).toBe("Last month");
    expect(rangeLabel("this-month")).toBe("This month");
    expect(rangeLabel("d90")).toBe("Last 90 days");
  });
});
