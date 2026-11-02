import { describe, expect, it } from "vitest";
import { PLAN_IDS, PLAN_ORDER, isPlanId } from "./plans";
import { isInSet } from "./validate";

describe("admin plan ladder", () => {
  it("offers exactly the plans the main app defines, in ladder order", () => {
    expect([...PLAN_ORDER]).toEqual(["FREE", "PRO", "GOLD", "ELITE"]);
    expect(PLAN_IDS.size).toBe(PLAN_ORDER.length);
  });

  it("accepts the same ids the /api/users validation set accepts", () => {
    for (const id of PLAN_ORDER) {
      expect(isInSet(id, PLAN_IDS)).toBe(true);
      expect(isInSet(id.toLowerCase(), PLAN_IDS)).toBe(true);
    }
    expect(isInSet("DIAMOND", PLAN_IDS)).toBe(false);
    expect(isInSet(null, PLAN_IDS)).toBe(false);
  });

  it("narrows to the union the panel's dropdowns are typed with", () => {
    const id: Parameters<typeof isPlanId>[0] = "GOLD";
    if (isPlanId(id)) {
      const plan = id;
      expect(["FREE", "PRO", "GOLD", "ELITE"]).toContain(plan);
    } else {
      throw new Error("GOLD must be a PlanId");
    }
  });
});