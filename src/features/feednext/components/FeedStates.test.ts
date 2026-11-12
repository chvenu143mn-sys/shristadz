import { describe, it, expect } from "vitest";
import { feedEmptyPlan } from "./FeedStates";

describe("feedEmptyPlan", () => {
  it("for-you as a creator routes to upload with the primary action", () => {
    const p = feedEmptyPlan("for-you", true);
    expect(p.href).toBe("/upload");
    expect(p.label).toBe("Upload a video");
    expect(p.primary).toBe(true);
  });

  it("for-you as a non-creator routes to trending", () => {
    const p = feedEmptyPlan("for-you", false);
    expect(p.href).toBe("/trending");
    expect(p.label).toBe("See trending videos");
    expect(p.primary).toBe(false);
  });

  it("following always routes to discover", () => {
    const p = feedEmptyPlan("following", false);
    expect(p.href).toBe("/discover");
    expect(p.label).toBe("Find creators");
    expect(p.primary).toBe(false);
    const creator = feedEmptyPlan("following", true);
    expect(creator.href).toBe("/discover");
  });
});
