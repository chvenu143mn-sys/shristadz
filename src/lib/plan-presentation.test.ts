import { describe, it, expect } from "vitest";
import {
  INTRO_OFFERS,
  LAUNCH_PRICE_PAISE,
  STANDARD_PRICE_PAISE,
  annualPerMonth,
  annualSavingPercent,
  planDisplayName,
  rupees,
} from "./plan-presentation";

describe("plan presentation (subscriptions v2)", () => {
  it("uses the Silver/Gold display names", () => {
    expect(planDisplayName("PRO")).toBe("Creator Silver");
    expect(planDisplayName("GOLD")).toBe("Creator Gold");
    expect(planDisplayName("ELITE")).toBe("Elite");
  });

  it("carries the standard monthly prices in paise", () => {
    expect(STANDARD_PRICE_PAISE.FREE).toBe(0);
    expect(STANDARD_PRICE_PAISE.PRO).toBe(39900);
    expect(STANDARD_PRICE_PAISE.GOLD).toBe(79900);
    expect(STANDARD_PRICE_PAISE.ELITE).toBeNull();
  });

  it("exposes honest first-cycle intro data", () => {
    expect(LAUNCH_PRICE_PAISE).toBe(9900);
    expect(INTRO_OFFERS.PRO).toEqual({ firstPaise: 9900, thenPaise: 39900 });
    expect(INTRO_OFFERS.GOLD).toEqual({ firstPaise: 39900, thenPaise: 79900 });
    expect(INTRO_OFFERS.ELITE).toBeUndefined();
  });

  it("derives the two-months-free annual math", () => {
    expect(annualSavingPercent(39900, 399000)).toBe(17);
    expect(annualSavingPercent(79900, 799000)).toBe(17);
    expect(annualSavingPercent(39900, 478800)).toBeNull(); // full price never claims a saving
    expect(annualPerMonth(399000)).toBe(33250);
    expect(rupees(39900)).toBe("₹399");
    expect(rupees(799000)).toBe("₹7,990");
  });
});
