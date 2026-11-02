import { describe, expect, it } from "vitest";
import { toPaise, toRupees } from "./money";

describe("admin paise <-> rupee conversion", () => {
  it("renders the canonical plan prices exactly as the billing surface does", () => {
    // Same paise figures as STANDARD_PRICE_PAISE in src/lib/plan-presentation.ts.
    expect(toRupees(0)).toBe("0");
    expect(toRupees(39900)).toBe("399");
    expect(toRupees(79900)).toBe("799");
    expect(toRupees(399000)).toBe("3990");
    expect(toRupees(958800)).toBe("9588");
  });

  it("rounds to the nearest rupee, matching rupees() on the main app", () => {
    expect(toRupees(39950)).toBe("400");
    expect(toRupees(39949)).toBe("399");
    expect(toRupees(999)).toBe("10");
    expect(toRupees(1)).toBe("0");
    expect(toRupees(-39900)).toBe("-399");
  });

  it("treats an absent price as an empty field, not zero", () => {
    expect(toRupees(null)).toBe("");
    expect(toRupees(undefined)).toBe("");
  });

  it("parses what an admin types back into paise", () => {
    expect(toPaise("399")).toBe(39900);
    expect(toPaise("0")).toBe(0);
    expect(toPaise("399.5")).toBe(39950);
    expect(toPaise(" 399 ")).toBe(39900);
    expect(toPaise("₹399")).toBe(39900);
    expect(toPaise("1,990")).toBe(199000);
    expect(toPaise("399.499")).toBe(39950);
  });

  it("keeps an emptied field at zero rather than rejecting the save", () => {
    expect(toPaise("")).toBe(0);
  });

  it("round-trips every canonical price without drifting a rupee", () => {
    for (const paise of [0, 9900, 39900, 79900, 399000, 478800, 799000, 958800]) {
      expect(toPaise(toRupees(paise))).toBe(paise);
      expect(toRupees(toPaise(toRupees(paise))!)).toBe(toRupees(paise));
    }
  });
});