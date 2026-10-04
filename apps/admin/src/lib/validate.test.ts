import { describe, it, expect } from "vitest";
import { DEAL_STATUSES, dealTransitionOk, isInSet, USER_ROLES } from "./validate";

describe("deal statuses", () => {
  it("accepts the five statuses case-insensitively via isInSet", () => {
    expect(isInSet("pending_review", DEAL_STATUSES)).toBe(true);
    expect(isInSet("ACTIVE", DEAL_STATUSES)).toBe(true);
    expect(isInSet("LIVE", DEAL_STATUSES)).toBe(false);
  });

  it("enforces the spec state machine", () => {
    expect(dealTransitionOk("DRAFT", "ACTIVE")).toBe(false);
    expect(dealTransitionOk("PENDING_REVIEW", "ACTIVE")).toBe(true);
    expect(dealTransitionOk("ACTIVE", "EXPIRED")).toBe(true);
    expect(dealTransitionOk("EXPIRED", "ACTIVE")).toBe(true);
    expect(dealTransitionOk("ARCHIVED", "ACTIVE")).toBe(false);
    expect(dealTransitionOk("UNKNOWN", "ACTIVE")).toBe(false);
  });

  it("keeps role vocabulary intact", () => {
    expect(isInSet("brand", USER_ROLES)).toBe(true);
  });
});
