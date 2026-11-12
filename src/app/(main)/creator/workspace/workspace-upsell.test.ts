import { describe, it, expect } from "vitest";
import { showFreeUpsell } from "./workspace-upsell";

describe("showFreeUpsell", () => {
  it("renders the upsell only on the Free plan", () => {
    expect(showFreeUpsell("FREE")).toBe(true);
    expect(showFreeUpsell("PRO")).toBe(false);
    expect(showFreeUpsell("GOLD")).toBe(false);
    expect(showFreeUpsell("ELITE")).toBe(false);
  });
});
