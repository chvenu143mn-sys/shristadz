import { describe, expect, it } from "vitest";
import { PAID_PLAN_IDS, PLAN_IDS, PLAN_ORDER, isPlanId, planRank } from "./types";
// The admin app has its own tsconfig root and its own node_modules, so it cannot
// import this module. It mirrors the ladder in apps/admin/src/lib/plans.ts, and
// this is the only thing that notices when the two copies drift  -  which is how
// the panel ends up offering a plan /api/users would reject.
import { PLAN_ORDER as ADMIN_PLAN_ORDER } from "../../../apps/admin/src/lib/plans";

describe("plan ladder", () => {
  it("is the same ladder in the admin app", () => {
    expect([...ADMIN_PLAN_ORDER]).toEqual([...PLAN_ORDER]);
  });

  it("orders the ladder cheapest first, with FREE excluded from the paid tier", () => {
    expect(PLAN_ORDER[0]).toBe("FREE");
    expect([...PAID_PLAN_IDS]).toEqual(["PRO", "GOLD", "ELITE"]);
  });

  it("ranks every plan, so a new plan cannot be left out of the upgrade gate", () => {
    for (const id of PLAN_ORDER) {
      expect(planRank(id)).toBeGreaterThanOrEqual(0);
    }
  });

  it("validates ids case-sensitively and rejects unknown plans", () => {
    expect(isPlanId("PRO")).toBe(true);
    expect(isPlanId("pro")).toBe(false);
    expect(isPlanId("DIAMOND")).toBe(false);
    expect(isPlanId(null)).toBe(false);
    expect(planRank("DIAMOND")).toBe(-1);
    expect(PLAN_IDS.size).toBe(PLAN_ORDER.length);
  });
});